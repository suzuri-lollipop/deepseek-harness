/**
 * Wire types for the Brave Search API Data for Search endpoint
 * (`GET https://api.search.brave.com/res/v1/web/search`). Types only — no runtime
 * code. Brave answers with a `web` envelope holding a flat `results[]`; each entry
 * carries a URL, title, description, and optional age or page-age signal. Brave also
 * returns location, video, and news envelopes that the seam has no portable field for,
 * so they stay unread here.
 *
 * @module @deepseek-ai/dsh-web-search-brave/types
 */

/** Query parameters this provider sends to Brave's web search operation. */
export interface BraveSearchQuery {
  /** The user's query, URL-encoded by the request builder. */
  q: string
  /** Number of results Brave should return; capped at 20 by the API. */
  count?: number
  /** ISO 3166-1 alpha-2 country code sent as Brave's `country`. */
  country?: string
  /** Two-letter language code sent as Brave's `search_lang`. */
  searchLang?: string
}

/** One entry of Brave's `web.results[]`. */
export interface BraveResult {
  url: string
  title?: string | null
  /** Plain-text snippet Brave derives from the page. */
  description?: string | null
  /** Publication timestamp Brave exposes as `age_string` (free text such as `2 days ago`). */
  ageString?: string | null
  /** Page age in seconds Brave exposes as `page_age` when it knows the crawl date. */
  pageAge?: string | null
}

/** Brave's `web` envelope. */
export interface BraveWebEnvelope {
  results?: BraveResult[]
}

/** Brave's search response envelope. */
export interface BraveSearchResponse {
  web?: BraveWebEnvelope
}

/**
 * Brave's error envelope. A validation failure reports the rejected parameter list
 * under `meta.errors`, while quota and authentication failures carry only `detail`.
 */
export interface BraveError {
  type?: string
  data?: {
    detail?: string
    code?: string
  }
  meta?: {
    errors?: unknown
  }
}
