/** Live `web-search-brave` config changes reaching the next search without re-registration. */

import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import WebRuntime from '@deepseek-ai/dsh-web'
import * as bravePlugin from '@deepseek-ai/dsh-web-search-brave'
import { braveConfig, commitField } from './config-fixture.ts'

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
}

/** The smallest Brave-shaped answer the provider accepts — enough to observe the request. */
const EMPTY_RESULTS = { web: { results: [] } }

/** Boot the web seam and register the provider against one live config. */
async function boot(entry: { apiKey?: string; baseURL?: string; count?: number; country?: string } = {}) {
  const ctx = new Context()
  await ctx.plugin(WebRuntime, {})
  const config = braveConfig(entry)
  bravePlugin.apply(ctx, config)
  return { ctx, config }
}

afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * Run one search and answer the endpoint it reached. A fresh `Response` per
 * call because a body can only be read once, and the call history is cleared
 * because repeated `spyOn` returns the same spy.
 * @param ctx - context whose `ctx.web` serves the search.
 * @returns the URL the provider fetched.
 */
async function searchOnce(ctx: Context): Promise<string> {
  const fetchSpy = vi.spyOn(globalThis, 'fetch')
    .mockImplementation(() => Promise.resolve(jsonResponse(EMPTY_RESULTS)))
  fetchSpy.mockClear()
  await ctx.web.search({ query: 'anything' })
  return String((fetchSpy.mock.calls.at(-1)?.[0] as URL | string | undefined) ?? '')
}

describe('web-search-brave live config', () => {
  it('serves a committed endpoint to the next search without re-registering the provider', async () => {
    const bench = await boot({ apiKey: 'brave-key', baseURL: 'https://search.entry.test' })
    expect(await searchOnce(bench.ctx)).toContain('https://search.entry.test/res/v1/web/search')

    commitField(bench.config.baseURL, 'https://search.stored.test')

    expect(await searchOnce(bench.ctx)).toContain('https://search.stored.test/res/v1/web/search')
    await bench.ctx.fiber.dispose()
  })

  it('applies a committed count and country to the next search', async () => {
    const bench = await boot({ apiKey: 'brave-key', baseURL: 'https://search.entry.test' })

    commitField(bench.config.count, 3)
    commitField(bench.config.country, 'JP')

    const params = new URL(await searchOnce(bench.ctx)).searchParams
    expect(params.get('count')).toBe('3')
    expect(params.get('country')).toBe('JP')
    await bench.ctx.fiber.dispose()
  })

  it('clears an omitted value so the next search stops sending it', async () => {
    const bench = await boot({ apiKey: 'brave-key', baseURL: 'https://search.entry.test', count: 5 })
    expect(new URL(await searchOnce(bench.ctx)).searchParams.get('count')).toBe('5')

    commitField<number | undefined>(bench.config.count, undefined)

    expect(new URL(await searchOnce(bench.ctx)).searchParams.get('count')).toBe(null)
    await bench.ctx.fiber.dispose()
  })
})
