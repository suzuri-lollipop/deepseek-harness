/**
 * Register a Brave-backed provider in `ctx.web`. It calls the Brave Search API's Data for
 * Search operation with an `X-Subscription-Token` credential. The endpoint, model of use, and
 * credential reference are volatile plugin config, so a change saved on the configuration page
 * reaches the next search without a restart.
 * @module @deepseek-ai/dsh-web-search-brave
 */

import type { Context, Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { launchEnvironmentOf } from '@deepseek-ai/dsh-launch-environment'
import type {} from '@deepseek-ai/dsh-web'
import {
  BraveSearchProvider,
  BRAVE_COUNTRY_PATTERN,
  BRAVE_DEFAULT_BASE_URL,
  BRAVE_MAX_COUNT,
} from './provider.ts'
import type { BraveSearchProviderOptions } from './provider.ts'

export {
  BRAVE_COUNTRY_PATTERN,
  BRAVE_DEFAULT_BASE_URL,
  BRAVE_MAX_COUNT,
  BRAVE_PROVIDER_ID,
  BRAVE_SEARCH_PATH,
  BraveSearchProvider,
} from './provider.ts'
export type { BraveSearchProviderOptions } from './provider.ts'
export type {
  BraveError,
  BraveResult,
  BraveSearchQuery,
  BraveSearchResponse,
  BraveWebEnvelope,
} from './types.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'web-search-brave'

/** The web seam this provider registers into. */
export const inject = ['web']

const DEFAULT_API_KEY_ENV = 'BRAVE_API_KEY'

/** Plugin config (all optional — `apply` fills env-var and constant defaults). */
export interface Config {
  /** Literal Brave subscription token; prefer {@link apiKeyEnv} so no secret enters configuration files. */
  apiKey: Volatile<string | undefined>
  /** Credential reference resolved for each search; defaults to `BRAVE_API_KEY`. */
  apiKeyEnv: Volatile<string>
  /** Endpoint base; `/res/v1/web/search` is appended. Defaults to the public API. */
  baseURL: Volatile<string | undefined>
  /** Result count requested when a search carries no `maxResults`; must be 1 to 20. */
  count: Volatile<number | undefined>
  /** ISO 3166-1 alpha-2 country code sent as Brave's `country`. Omitted = Brave's default. */
  country: Volatile<string | undefined>
  /** Two-letter language code sent as Brave's `search_lang`. Omitted = Brave's default. */
  searchLang: Volatile<string | undefined>
}

export const Config = z.object({
  apiKey: z.string().role('secret').volatile(),
  apiKeyEnv: z.string().role('credential-ref').default(DEFAULT_API_KEY_ENV).volatile(),
  // Declared here rather than only at the use site: a configuration surface
  // renders the resolved section, so a default the schema does not carry reads
  // there as no value at all.
  baseURL: z.string().volatile(),
  count: z.number().step(1).min(1).max(BRAVE_MAX_COUNT).volatile(),
  country: z.string().pattern(BRAVE_COUNTRY_PATTERN).volatile(),
  searchLang: z.string().pattern(/^[a-z]{2}$/).volatile(),
})

/**
 * Auxiliary-search endpoint, independent of the conversation adapter's
 * `$DEEPSEEK_BASE_URL` and selected protocol.
 */
const SEARCH_BASE_URL_ENV = 'BRAVE_SEARCH_BASE_URL'

/**
 * Project one resolved section into the options the provider serves its next
 * search with. Environment fallbacks stay here rather than in the provider:
 * every value it reads is already fully defaulted.
 * @param ctx - plugin context supplying the credential and environment planes.
 * @param config - the currently authoritative section.
 * @returns options for one search.
 */
// The credential-resolution prologue mirrors `web-search-deepseek`: each provider
// owns its own reference default and endpoint env name, and hoisting the shared
// lines would move them out of the package that declares those values.
/* jscpd:ignore-start */
function resolveOptions(
  ctx: Context, config: { [K in keyof Config]: ReturnType<Config[K]['get']> },
): BraveSearchProviderOptions {
  const apiKeyEnv = credentialRef(config.apiKeyEnv)
  const literalApiKey = config.apiKey !== undefined && config.apiKey.length > 0
    ? config.apiKey
    : undefined
  return {
    ...literalApiKey === undefined ? {} : { apiKey: literalApiKey },
    resolveApiKey: async () => {
      const credentials = ctx.get('credentials')
      if (credentials !== undefined) return (await credentials.resolve(apiKeyEnv))?.value
      // Without the seam the environment is the whole credential plane.
      const ambient = launchEnvironmentOf(ctx).get(apiKeyEnv)
      return ambient !== undefined && ambient.value.length > 0 ? ambient.value : undefined
    },
    apiKeyEnv,
    baseURL: config.baseURL
      ?? launchEnvironmentOf(ctx).get(SEARCH_BASE_URL_ENV)?.value
      ?? BRAVE_DEFAULT_BASE_URL,
    ...config.count !== undefined ? { count: config.count } : {},
    ...config.country !== undefined ? { country: config.country } : {},
    ...config.searchLang !== undefined ? { searchLang: config.searchLang } : {},
  }
}
/* jscpd:ignore-end */

/** Register the Brave search provider with `ctx.web`. */
export function apply(ctx: Context, config: Config): void {
  // The provider projects the live config per search, so a committed change
  // needs no re-registration.
  ctx.web.registerSearchProvider(new BraveSearchProvider(() => resolveOptions(ctx, {
    apiKey: config.apiKey.get(),
    apiKeyEnv: config.apiKeyEnv.get(),
    baseURL: config.baseURL.get(),
    count: config.count.get(),
    country: config.country.get(),
    searchLang: config.searchLang.get(),
  })))
}
