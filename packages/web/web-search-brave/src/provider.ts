/**
 * `BraveSearchProvider`: a `WebSearchProvider` backed by the Brave Search API's Data for
 * Search operation (`GET /res/v1/web/search`). The subscription token travels in the
 * `X-Subscription-Token` header, results arrive as query parameters rather than a JSON body,
 * and each result carries its own `description`, so every returned source has a snippet.
 * @module @deepseek-ai/dsh-web-search-brave/provider
 */

import { WebError } from '@deepseek-ai/dsh-web'
import type {
  WebSearchProvider,
  WebSearchRequest,
  WebSearchResult,
  WebSearchSource,
} from '@deepseek-ai/dsh-web'
import type { CredentialRef } from '@deepseek-ai/dsh-credentials'
import type { BraveError, BraveResult, BraveSearchResponse } from './types.ts'

/** Stable id this provider registers under. */
export const BRAVE_PROVIDER_ID = 'brave'

/** Default Brave Search API endpoint; `/res/v1/web/search` is the operation. */
export const BRAVE_DEFAULT_BASE_URL = 'https://api.search.brave.com'

/** Operation path appended to the endpoint base. */
export const BRAVE_SEARCH_PATH = '/res/v1/web/search'

/** Result count Brave accepts at most on one request. */
export const BRAVE_MAX_COUNT = 20

/** ISO 3166-1 alpha-2 country code Brave accepts for `country`. */
export const BRAVE_COUNTRY_PATTERN = /^[A-Z]{2}$/

/** Credential reference this provider resolves when the section names none. */
const DEFAULT_API_KEY_ENV = 'BRAVE_API_KEY'

/** Attribution header sent on every request. Bump with the package version. */
const USER_AGENT = 'deepseek-harness/0.0.1'

/** Resolved provider options (the plugin's `apply` supplies env-var and constant defaults). */
export interface BraveSearchProviderOptions {
  /** Literal Brave subscription token; wins over {@link resolveApiKey} when non-empty. */
  apiKey?: string
  /** Resolve the current Brave subscription token for one search operation. */
  resolveApiKey?: () => Promise<string | undefined>
  /** Credential reference named by missing-credential diagnostics. */
  apiKeyEnv?: CredentialRef
  /** Endpoint base; `/res/v1/web/search` is appended. */
  baseURL: string
  /** Result count requested when a request carries no `maxResults`. */
  count?: number
  /** ISO 3166-1 alpha-2 country code sent as `country`. Omitted = Brave's default. */
  country?: string
  /** Two-letter language code sent as `search_lang`. Omitted = Brave's default. */
  searchLang?: string
}

/**
 * Map one Brave result to a normalized source.
 *
 * @param result - one entry of Brave's `web.results[]`.
 * @returns the normalized source; blank optional fields are omitted rather than set empty.
 */
export function mapBraveResult(result: BraveResult): WebSearchSource {
  const title = nonBlank(result.title)
  const snippet = nonBlank(result.description)
  const publishedAt = bravePublishedAt(result)
  return {
    url: result.url,
    ...title !== undefined ? { title } : {},
    ...snippet !== undefined ? { snippet } : {},
    ...publishedAt !== undefined ? { publishedAt } : {},
  }
}

/**
 * Map a Brave response envelope to a normalized search result.
 *
 * @param response - the parsed `GET /res/v1/web/search` response body.
 * @returns the normalized result; Brave returns no generated answer, so `content` is
 *   omitted and the service owns the final `maxResults` truncation.
 */
export function mapBraveResponse(response: BraveSearchResponse): WebSearchResult {
  const sources = (response.web?.results ?? []).map(mapBraveResult)
  return { sources, truncated: false }
}

/** The Brave-backed search provider; HTTP redirects fail as `WEB_PROVIDER_ERROR`. */
export class BraveSearchProvider implements WebSearchProvider {
  readonly id = BRAVE_PROVIDER_ID

  /**
   * @param resolveOptions - the options for the NEXT operation, snapshotted once at
   * each operation's entry so one search never mixes two sections. A thunk rather
   * than a value because the plugin's settings section can change between searches,
   * and re-registering the provider to carry a new endpoint would make the seam's
   * selection observable to the user as a flicker.
   */
  constructor(private readonly resolveOptions: () => BraveSearchProviderOptions) {}

  available(): boolean {
    const options = this.resolveOptions()
    // A resolver stands in for a literal key: whether it resolves is only knowable
    // at dispatch, and an unresolvable credential fails the call with
    // WEB_PROVIDER_CREDENTIAL_MISSING rather than hiding the provider here.
    return (options.apiKey !== undefined || options.resolveApiKey !== undefined)
      && URL.canParse(options.baseURL)
      && (options.count === undefined || isCount(options.count))
      && (options.country === undefined || BRAVE_COUNTRY_PATTERN.test(options.country))
  }

  async search(request: WebSearchRequest, signal?: AbortSignal): Promise<WebSearchResult> {
    // One snapshot for the whole operation: credential resolution awaits, and a
    // settings write landing inside that await must not send the key resolved
    // from the old section to the endpoint named by the new one.
    const options = this.resolveOptions()
    const apiKey = await this.apiKey(options, signal)
    // A per-request bound wins over the configured default, then caps to what Brave accepts.
    const count = clampCount(request.maxResults ?? options.count)
    let response: Response
    try {
      response = await fetch(braveSearchUrl(options, request.query, count), {
        method: 'GET',
        redirect: 'error',
        headers: {
          'x-subscription-token': apiKey,
          'accept': 'application/json',
          'user-agent': USER_AGENT,
        },
        ...signal !== undefined ? { signal } : {},
      })
    } catch (error: unknown) {
      if (signal?.aborted === true || isAbortError(error)) throw searchAborted(signal, error)
      throw new WebError(`Brave search request failed: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
    }

    if (!response.ok) {
      const status = response.status
      let message = `Brave API error (HTTP ${status})`
      try {
        const detail = braveErrorDetail(await response.json() as BraveError)
        if (detail !== undefined && detail.length > 0) message += `: ${detail}`
      } catch (error: unknown) {
        // An abort fired mid-body must surface as WEB_ABORTED, not be swallowed
        // into a generic HTTP-error message — cancellation is not a provider
        // error (the seam's cancellation contract).
        if (signal?.aborted === true || isAbortError(error)) throw searchAborted(signal, error)
        // Otherwise: the HTTP status is already captured in `message` above; a
        // malformed/non-JSON error body (normal for gateway 5xx/429s) can only
        // cost a richer provider message, never the real error.
      }
      throw new WebError(message, 'WEB_PROVIDER_ERROR')
    }

    try {
      return mapBraveResponse(await response.json() as BraveSearchResponse)
    } catch (error: unknown) {
      if (signal?.aborted === true || isAbortError(error)) throw searchAborted(signal, error)
      throw new WebError(`Brave returned an unprocessable response body: ${String(error)}`, 'WEB_PROVIDER_ERROR', { cause: error })
    }
  }

  /**
   * Resolve one operation's credential without retaining it on the provider.
   * @param options - the caller's snapshot, so the key and the endpoint it is sent to come from one section.
   * @param signal - abort signal for the surrounding search.
   * @returns the resolved token.
   */
  private async apiKey(options: BraveSearchProviderOptions, signal?: AbortSignal): Promise<string> {
    throwIfSearchAborted(signal)
    if (options.apiKey !== undefined && options.apiKey.length > 0) return options.apiKey
    if (options.resolveApiKey === undefined) throw missingCredential(options.apiKeyEnv)
    let resolved: string | undefined
    try {
      resolved = await abortable(options.resolveApiKey(), signal)
    } catch (error: unknown) {
      if (signal?.aborted === true || isAbortError(error)) throw searchAborted(signal, error)
      throw new WebError(
        `Brave search credential resolution failed: ${String(error)}`,
        'WEB_PROVIDER_ERROR',
        { cause: error },
      )
    }
    if (resolved !== undefined && resolved.length > 0) return resolved
    throw missingCredential(options.apiKeyEnv)
  }
}

/** The stable diagnostic naming the reference and every way to supply it. */
function missingCredential(ref: CredentialRef | undefined): WebError {
  return new WebError(
    `Brave search has no API key for "${String(ref ?? DEFAULT_API_KEY_ENV)}"; store it through the credentials service,`
    + ' export it in the launching environment, or set a literal "apiKey" in the web-search-brave config',
    'WEB_PROVIDER_CREDENTIAL_MISSING',
  )
}

/** Build the request URL: the operation path plus the query parameters Brave reads. */
function braveSearchUrl(options: BraveSearchProviderOptions, query: string, count: number | undefined): string {
  const base = options.baseURL.endsWith('/') ? options.baseURL.slice(0, -1) : options.baseURL
  const url = new URL(`${base}${BRAVE_SEARCH_PATH}`)
  url.searchParams.set('q', query)
  if (count !== undefined) url.searchParams.set('count', String(count))
  if (options.country !== undefined) url.searchParams.set('country', options.country)
  if (options.searchLang !== undefined) url.searchParams.set('search_lang', options.searchLang)
  return url.toString()
}

/**
 * The publication timestamp: Brave's `page_age` epoch seconds rendered as ISO-8601 when
 * present and numeric, otherwise its free-text `age_string`.
 */
function bravePublishedAt(result: BraveResult): string | undefined {
  const pageAgeSeconds = Number(result.pageAge)
  if (nonBlank(result.pageAge) !== undefined && Number.isFinite(pageAgeSeconds)) {
    return new Date(pageAgeSeconds * 1000).toISOString()
  }
  return nonBlank(result.ageString)
}

/** Cap a requested result count to what Brave accepts; absent stays absent. */
function clampCount(count: number | undefined): number | undefined {
  if (count === undefined) return undefined
  return Math.min(count, BRAVE_MAX_COUNT)
}

/** Extract Brave's validation or quota detail from its error envelope. */
function braveErrorDetail(error: BraveError): string | undefined {
  const detail = error.data?.detail ?? error.data?.code
  if (detail !== undefined && detail.length > 0) return detail
  const rejected = error.meta?.errors
  if (Array.isArray(rejected) && rejected.length > 0) return `rejected request parameter(s): ${JSON.stringify(rejected)}`
  return undefined
}

/** Trim nothing here: a provider field counts as absent only when it is empty. */
function nonBlank(value: string | null | undefined): string | undefined {
  return value !== undefined && value !== null && value.length > 0 ? value : undefined
}

/** True for a result count that can be sent to Brave (a positive whole number up to its cap). */
function isCount(value: number): boolean {
  return Number.isInteger(value) && value > 0 && value <= BRAVE_MAX_COUNT
}

/**
 * Race a same-process asynchronous preflight against caller cancellation. The
 * attached settlement handlers keep observing an uncooperative operation after
 * abort so a later rejection cannot become unhandled.
 */
/* jscpd:ignore-start -- cancellation plumbing is deliberately provider-local, matching the sibling providers */
async function abortable<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal === undefined) return operation
  /* v8 ignore next -- search() checks cancellation before starting the resolver, so a signal
   * already aborted at entry never reaches this guard; it stays as the helper's precondition. */
  if (signal.aborted) return Promise.reject(searchAborted(signal))
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => { reject(searchAborted(signal)) }
    signal.addEventListener('abort', onAbort, { once: true })
    void operation.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(new Error(String(error).replace(/^Error: /u, ''), { cause: error }))
      },
    )
  })
}

/** Throw the provider's stable cancellation error when the caller already aborted. */
function throwIfSearchAborted(signal?: AbortSignal): void {
  if (signal?.aborted === true) throw searchAborted(signal)
}

/** Build the provider's stable cancellation error while retaining the caller's reason. */
function searchAborted(signal?: AbortSignal, fallback?: unknown): WebError {
  return new WebError('Brave search aborted', 'WEB_ABORTED', {
    cause: signal?.aborted === true ? signal.reason : fallback,
  })
}

/** True for a fetch/`AbortSignal` abort, surfaced as `WEB_ABORTED`. */
function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
/* jscpd:ignore-end */
