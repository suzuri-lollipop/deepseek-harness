import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import LocalCredentialProvider from '@deepseek-ai/dsh-credentials-local'
import WebRuntime from '@deepseek-ai/dsh-web'
import { BraveSearchProvider, BRAVE_PROVIDER_ID } from '@deepseek-ai/dsh-web-search-brave'
import * as bravePlugin from '@deepseek-ai/dsh-web-search-brave'
import { mapBraveResponse, mapBraveResult } from '../src/provider.ts'
import { braveConfig } from './config-fixture.ts'

/** Construct the provider over a fixed options value; production passes a live thunk. */
import type { BraveSearchProviderOptions } from '@deepseek-ai/dsh-web-search-brave'

const searchProvider = (options: BraveSearchProviderOptions): BraveSearchProvider =>
  new BraveSearchProvider(() => options)

const options: BraveSearchProviderOptions = {
  apiKey: 'brave-key',
  resolveApiKey: async () => 'brave-key',
  baseURL: 'https://api.brave.test',
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init })
}

/**
 * A fetch stand-in typed with fetch's request arguments, so its call records carry them.
 * @param respond - builds the response returned for every call.
 * @returns a mock whose `mock.calls` entries are `[url, init]`.
 */
function fetchStub(respond: () => Response) {
  return vi.fn(async (_url: string, _init: RequestInit) => respond())
}

/**
 * A response whose body parse rejects, which a constructed Response cannot do on its own.
 * @param status - HTTP status the provider observes.
 * @returns a response whose `json()` rejects with an `AbortError`.
 */
function unparseableResponse(status: number): Response {
  const response = new Response('', { status })
  response.json = () => Promise.reject(new DOMException('aborted', 'AbortError'))
  return response
}

/** One Brave `web.results[]` entry with the fields a real answer carries. */
import type { BraveResult } from '../src/types.ts'

function result(overrides: Partial<BraveResult> = {}): BraveResult {
  return {
    url: 'https://a.test',
    title: 'A',
    description: 'excerpt for A',
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Brave result mapping', () => {
  it('maps a full result entry', () => {
    expect(mapBraveResult({
      url: 'https://a.test',
      title: 'A',
      description: 'excerpt for A',
      pageAge: '1767225600',
    })).toEqual({ url: 'https://a.test', title: 'A', snippet: 'excerpt for A', publishedAt: '2026-01-01T00:00:00.000Z' })
  })

  it('falls back to age_string when page_age is absent or not a number', () => {
    expect(mapBraveResult({ url: 'https://a.test', ageString: '2 days ago' }))
      .toEqual({ url: 'https://a.test', publishedAt: '2 days ago' })
    expect(mapBraveResult({ url: 'https://a.test', pageAge: 'not a time', ageString: 'yesterday' }))
      .toEqual({ url: 'https://a.test', publishedAt: 'yesterday' })
  })

  it('omits null/empty optional fields rather than emitting them', () => {
    expect(mapBraveResult({ url: 'https://a.test', title: null, description: null, pageAge: '', ageString: null }))
      .toEqual({ url: 'https://a.test' })
    expect(mapBraveResult({ url: 'https://a.test', title: '', description: '' }))
      .toEqual({ url: 'https://a.test' })
  })

  it('keeps a result that has no description — Brave URLs are citeable without a snippet', () => {
    expect(mapBraveResult({ url: 'https://a.test', title: 'A' })).toEqual({ url: 'https://a.test', title: 'A' })
  })

  it('maps a response to a result with no content', () => {
    const mapped = mapBraveResponse({
      web: { results: [result({ pageAge: null }), result({ url: 'https://b.test', title: null, description: null })] },
    })
    expect(mapped).toEqual({
      sources: [
        { url: 'https://a.test', title: 'A', snippet: 'excerpt for A' },
        { url: 'https://b.test' },
      ],
      truncated: false,
    })
    expect(mapped.content).toBeUndefined()
  })

  it('tolerates a missing web envelope or results array', () => {
    expect(mapBraveResponse({}).sources).toEqual([])
    expect(mapBraveResponse({ web: {} }).sources).toEqual([])
  })
})

describe('BraveSearchProvider availability', () => {
  it('is unavailable when the section declares neither a literal key nor a resolver', () => {
    expect(searchProvider({ baseURL: 'https://api.brave.test' }).available()).toBe(false)
  })

  it('is available with a key', () => {
    expect(searchProvider(options).available()).toBe(true)
  })

  it('is available when a credential resolver stands in for an empty literal key', () => {
    expect(searchProvider({ ...options, apiKey: '' }).available()).toBe(true)
  })

  it('is misconfigured when the base URL is unparseable', () => {
    expect(searchProvider({ ...options, baseURL: 'not a url' }).available()).toBe(false)
  })

  it('is misconfigured when count is not a positive integer within Brave cap', () => {
    expect(searchProvider({ ...options, count: 0 }).available()).toBe(false)
    expect(searchProvider({ ...options, count: 1.5 }).available()).toBe(false)
    expect(searchProvider({ ...options, count: 21 }).available()).toBe(false)
  })

  it('is misconfigured when country is not an ISO alpha-2 code', () => {
    expect(searchProvider({ ...options, country: 'usa' }).available()).toBe(false)
    expect(searchProvider({ ...options, country: 'U' }).available()).toBe(false)
  })
})

describe('BraveSearchProvider request mapping', () => {
  it('sends query, token header, and GET with redirects refused', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)

    await searchProvider(options).search({ query: 'hello world' })

    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.brave.test/res/v1/web/search?q=hello+world')
    expect(init).toMatchObject({ method: 'GET', redirect: 'error' })
    expect((init.headers as Record<string, string>)['x-subscription-token']).toBe('brave-key')
    expect(init.body).toBeUndefined()
  })

  it('sends count from the request bound', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider(options).search({ query: 'q', maxResults: 5 })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).searchParams.get('count')).toBe('5')
  })

  it('caps a request bound above what Brave accepts', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider(options).search({ query: 'q', maxResults: 40 })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).searchParams.get('count')).toBe('20')
  })

  it('falls back to the configured count when a request omits maxResults', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider({ ...options, count: 7 }).search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).searchParams.get('count')).toBe('7')
  })

  it('lets a request maxResults win over the configured count', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider({ ...options, count: 7 }).search({ query: 'q', maxResults: 2 })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).searchParams.get('count')).toBe('2')
  })

  it('omits count when neither maxResults nor a configured default is set', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider(options).search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).searchParams.has('count')).toBe(false)
  })

  it('sends country and search_lang when configured', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider({ ...options, country: 'JP', searchLang: 'ja' }).search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    const params = new URL(url).searchParams
    expect(params.get('country')).toBe('JP')
    expect(params.get('search_lang')).toBe('ja')
  })

  it('keeps a gateway path prefix on the base URL', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider({ ...options, baseURL: 'https://gateway.test/brave' }).search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    expect(new URL(url).pathname).toBe('/brave/res/v1/web/search')
  })

  it('accepts a trailing slash on the endpoint base without doubling it', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    await searchProvider({ ...options, baseURL: 'https://api.brave.test/' }).search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://api.brave.test/res/v1/web/search?q=q')
  })

  it('forwards the abort signal', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    await searchProvider(options).search({ query: 'q' }, controller.signal)
    const [, init] = fetchMock.mock.calls[0]!
    expect(init.signal).toBe(controller.signal)
  })
})

describe('BraveSearchProvider error handling', () => {
  it('maps an HTTP error to WEB_PROVIDER_ERROR with the provider detail', async () => {
    vi.stubGlobal('fetch', fetchStub(() => jsonResponse(
      { type: 'ErrorResponse', data: { code: 'INVALID_SUBSCRIPTION_TOKEN', detail: 'token rejected' }, meta: {} },
      { status: 422 },
    )))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_ERROR', message: 'Brave API error (HTTP 422): token rejected' }))
  })

  it('names rejected parameters when the body carries only validation metadata', async () => {
    vi.stubGlobal('fetch', fetchStub(() => jsonResponse(
      { type: 'ErrorResponse', meta: { errors: [{ loc: ['header', 'x-subscription-token'], type: 'missing' }] } },
      { status: 422 },
    )))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow('Brave API error (HTTP 422): rejected request parameter(s)')
  })

  it('keeps a status-line message when the error body is not JSON', async () => {
    vi.stubGlobal('fetch', fetchStub(() => new Response('gateway down', { status: 502 })))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_ERROR', message: 'Brave API error (HTTP 502)' }))
  })

  it('keeps the status-line message when the JSON error body carries no detail', async () => {
    vi.stubGlobal('fetch', fetchStub(() => jsonResponse({}, { status: 500 })))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ message: 'Brave API error (HTTP 500)' }))
  })

  it('maps a network failure to WEB_PROVIDER_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('connection refused'))))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_ERROR' }))
  })

  it('maps an abort to WEB_ABORTED', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new DOMException('aborted', 'AbortError'))))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_ABORTED' }))
  })

  it('maps an unparseable success body to WEB_PROVIDER_ERROR', async () => {
    vi.stubGlobal('fetch', fetchStub(() => new Response('not json', { status: 200 })))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_ERROR' }))
  })

  it('surfaces an abort during success-body parse as WEB_ABORTED, not provider error', async () => {
    vi.stubGlobal('fetch', fetchStub(() => unparseableResponse(200)))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_ABORTED' }))
  })

  it('surfaces an abort during error-body parse as WEB_ABORTED', async () => {
    vi.stubGlobal('fetch', fetchStub(() => unparseableResponse(500)))
    await expect(searchProvider(options).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_ABORTED' }))
  })
})

describe('BraveSearchProvider settings changes mid-search', () => {
  it('serves one search from one section even when settings land during credential resolution', async () => {
    const before: BraveSearchProviderOptions = { apiKey: '', baseURL: 'https://before.test' }
    const after: BraveSearchProviderOptions = { apiKey: '', baseURL: 'https://after.test' }
    let current = before
    let commitSettings = () => {}
    const resolveApiKey = () => new Promise<string>((resolve) => {
      commitSettings = () => { current = after; resolve('key-from-before') }
    })
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)

    const provider = new BraveSearchProvider(() => ({ ...current, resolveApiKey }))
    const search = provider.search({ query: 'q' })
    await vi.waitFor(() => { expect(typeof commitSettings).toBe('function') })
    commitSettings()
    await search

    const [endpoint, init] = fetchMock.mock.calls[0]!
    // The key resolved from `before` must never reach `after`'s origin.
    expect(endpoint).toBe('https://before.test/res/v1/web/search?q=q')
    expect((init.headers as Record<string, string>)['x-subscription-token']).toBe('key-from-before')
  })
})

describe('BraveSearchProvider credentials', () => {
  it('resolves the credential for each search so a stored or rotated key needs no restart', async () => {
    const previous = process.env.BRAVE_API_KEY
    delete process.env.BRAVE_API_KEY
    const dir = await mkdtemp(join(tmpdir(), 'dsh-web-search-brave-'))
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = new Context()
    try {
      await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
      await ctx.plugin(LocalCredentialProvider, { path: join(dir, '.credentials.yaml'), watch: false })
      bravePlugin.apply(ctx, braveConfig({ baseURL: 'https://api.brave.test' }))

      await expect(ctx.web.search({ query: 'missing' }))
        .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CREDENTIAL_MISSING' }))

      const ref = credentialRef('BRAVE_API_KEY')
      await ctx.credentials.set(ref, 'stored-key')
      await ctx.web.search({ query: 'stored' })
      await ctx.credentials.set(ref, 'rotated-key')
      await ctx.web.search({ query: 'rotated' })

      const headers = fetchMock.mock.calls.map(call => call[1].headers as Record<string, string>)
      expect(headers.map(value => value['x-subscription-token'])).toEqual(['stored-key', 'rotated-key'])
    } finally {
      await ctx.fiber.dispose()
      await rm(dir, { recursive: true, force: true })
      if (previous === undefined) delete process.env.BRAVE_API_KEY
      else process.env.BRAVE_API_KEY = previous
    }
  })

  it('names the reference and the ways to supply it when no key resolves', async () => {
    const previous = process.env.BRAVE_API_KEY
    delete process.env.BRAVE_API_KEY
    const ctx = new Context()
    try {
      await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
      bravePlugin.apply(ctx, braveConfig())
      let caught: unknown
      try {
        await ctx.web.search({ query: 'q' })
      } catch (error: unknown) {
        caught = error
      }
      expect(caught).toMatchObject({ code: 'WEB_PROVIDER_CREDENTIAL_MISSING' })
      if (!(caught instanceof Error)) throw new Error('search did not throw an Error')
      expect(caught.message).toContain('"BRAVE_API_KEY"')
      expect(caught.message).toContain('web-search-brave config')
    } finally {
      if (previous !== undefined) process.env.BRAVE_API_KEY = previous
      await ctx.fiber.dispose()
    }
  })
})

describe('BraveSearchProvider credential handling', () => {
  it('does not start credential resolution or dispatch for a pre-aborted call', async () => {
    const resolveApiKey = vi.fn(async () => 'late-key')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    controller.abort(new Error('caller stopped'))
    await expect(searchProvider({ ...options, apiKey: '', resolveApiKey }).search({ query: 'q' }, controller.signal))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_ABORTED' }))
    expect(resolveApiKey).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reports the cancellation reason carried by an already-aborted signal', async () => {
    const controller = new AbortController()
    controller.abort(new Error('deadline'))
    let caught: unknown
    try {
      await searchProvider({ ...options, apiKey: '', resolveApiKey: async () => 'late-key' })
        .search({ query: 'q' }, controller.signal)
    } catch (error: unknown) {
      caught = error
    }
    expect(caught).toMatchObject({ code: 'WEB_ABORTED', cause: new Error('deadline') })
  })

  it('aborts while an uncooperative credential resolver remains pending', async () => {
    const resolveApiKey = vi.fn(() => new Promise<string>(() => {}))
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    const search = searchProvider({ ...options, apiKey: '', resolveApiKey }).search({ query: 'q' }, controller.signal)
    controller.abort(new Error('deadline'))
    await expect(search).rejects.toThrow(expect.objectContaining({ code: 'WEB_ABORTED' }))
    expect(resolveApiKey).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('resolves credentials under an active cancellation signal', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    const controller = new AbortController()
    await expect(searchProvider({ ...options, apiKey: '', resolveApiKey: async () => 'resolved-key' })
      .search({ query: 'q' }, controller.signal)).resolves.toMatchObject({ truncated: false })
    const [, init] = fetchMock.mock.calls[0]!
    expect((init.headers as Record<string, string>)['x-subscription-token']).toBe('resolved-key')
  })

  it('maps a rejecting credential resolver to WEB_PROVIDER_ERROR', async () => {
    const controller = new AbortController()
    await expect(searchProvider({
      ...options,
      apiKey: '',
      resolveApiKey: () => Promise.reject(new Error('credential backend failed')),
    }).search({ query: 'q' }, controller.signal))
      .rejects.toThrow(expect.objectContaining({
        code: 'WEB_PROVIDER_ERROR',
        message: 'Brave search credential resolution failed: Error: credential backend failed',
      }))
  })

  it('maps a non-Error credential rejection under an active signal', async () => {
    const controller = new AbortController()
    await expect(searchProvider({
      ...options,
      apiKey: '',
      resolveApiKey: () => Promise.reject(new Error('string failure')),
    }).search({ query: 'q' }, controller.signal))
      .rejects.toThrow(expect.objectContaining({
        code: 'WEB_PROVIDER_ERROR',
        message: 'Brave search credential resolution failed: Error: string failure',
      }))
  })

  it('uses the default credential reference when no resolver is configured', async () => {
    const { apiKey: _literal, resolveApiKey: _resolver, ...credentialless } = options
    await expect(searchProvider({ ...credentialless, apiKey: '' }).search({ query: 'q' }))
      .rejects.toThrow('Brave search has no API key for "BRAVE_API_KEY"')
  })

  it('reports a missing credential when the resolver answers empty', async () => {
    await expect(searchProvider({ ...options, apiKey: '', resolveApiKey: async () => undefined }).search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CREDENTIAL_MISSING' }))
  })
})

describe('web-search-brave plugin registration', () => {
  it('registers the provider into ctx.web (HMR-safe)', async () => {
    vi.stubGlobal('fetch', fetchStub(() => jsonResponse({ web: { results: [] } })))
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
    const fiber = await ctx.plugin(bravePlugin, { apiKey: 'brave-key' })
    await expect(ctx.web.search({ query: 'q' })).resolves.toMatchObject({ sources: [], truncated: false })
    await fiber.dispose()
    await expect(ctx.web.search({ query: 'q' }))
      .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CONFIGURED_MISSING' }))
  })

  it('has no default export (namespace plugin export shape)', () => {
    expect('default' in bravePlugin).toBe(false)
  })

  it('survives the real Loader unwrapExports path keeping name/inject/Config', () => {
    // A default export would make `unwrapExports` collapse the namespace and drop `inject: ['web']`.
    // Drive the real Loader path because hand-built namespace mounting cannot expose that failure.
    const loader = Object.create(Loader.prototype) as Loader
    const unwrapped = loader.unwrapExports(bravePlugin) as Record<string, unknown>
    expect(unwrapped).toBe(bravePlugin)
    expect(unwrapped.name).toBe('web-search-brave')
    expect(unwrapped.inject).toEqual(['web'])
    expect(typeof unwrapped.apply).toBe('function')
  })

  it('threads count, country and searchLang config into the request', async () => {
    const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
    const fiber = await ctx.plugin(bravePlugin, { apiKey: 'brave-key', count: 9, country: 'US', searchLang: 'en' })
    await ctx.web.search({ query: 'q' })
    const [url] = fetchMock.mock.calls[0]!
    const params = new URL(url).searchParams
    expect(params.get('count')).toBe('9')
    expect(params.get('country')).toBe('US')
    expect(params.get('search_lang')).toBe('en')
    await fiber.dispose()
  })

  it('rejects a count above Brave cap at plugin construction', async () => {
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
    await expect(ctx.plugin(bravePlugin, { apiKey: 'brave-key', count: 21 }))
      .rejects.toThrow(/count expected number <= 20/)
  })

  it('rejects a country code outside ISO alpha-2 at plugin construction', async () => {
    const ctx = new Context()
    await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
    await expect(ctx.plugin(bravePlugin, { apiKey: 'brave-key', country: 'usa' }))
      .rejects.toThrow('$.country expect string to match regexp /^[A-Z]{2}$/ (at country)')
  })

  it('falls back to $BRAVE_API_KEY and the default base URL when config omits them', async () => {
    const prev = process.env.BRAVE_API_KEY
    process.env.BRAVE_API_KEY = 'env-key'
    try {
      const fetchMock = fetchStub(() => jsonResponse({ web: { results: [] } }))
      vi.stubGlobal('fetch', fetchMock)
      const ctx = new Context()
      await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
      const fiber = await ctx.plugin(bravePlugin, {})
      await ctx.web.search({ query: 'q' })
      const [url] = fetchMock.mock.calls[0]!
      expect(url).toBe('https://api.search.brave.com/res/v1/web/search?q=q')
      await fiber.dispose()
    } finally {
      if (prev === undefined) delete process.env.BRAVE_API_KEY
      else process.env.BRAVE_API_KEY = prev
    }
  })

  it('fails with WEB_PROVIDER_CREDENTIAL_MISSING when neither config nor env supplies a key', async () => {
    const previous = process.env.BRAVE_API_KEY
    delete process.env.BRAVE_API_KEY
    try {
      const ctx = new Context()
      await ctx.plugin(WebRuntime, { searchProvider: BRAVE_PROVIDER_ID })
      const fiber = await ctx.plugin(bravePlugin, {})
      await expect(ctx.web.search({ query: 'q' }))
        .rejects.toThrow(expect.objectContaining({ code: 'WEB_PROVIDER_CREDENTIAL_MISSING' }))
      await fiber.dispose()
    } finally {
      if (previous !== undefined) process.env.BRAVE_API_KEY = previous
    }
  })
})
