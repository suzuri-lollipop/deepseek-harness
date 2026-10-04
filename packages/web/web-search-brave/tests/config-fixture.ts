/** Entry values in the shape the Cordis loader hands `apply`, every field a live reference. */

import { createVolatile, updateVolatile } from '@deepseek-ai/cosmokit'
import type { Volatile } from '@deepseek-ai/cosmokit'
import type { Config } from '@deepseek-ai/dsh-web-search-brave'

/** The entry a composition would declare for the plugin, with unset fields left unstored. */
export function braveConfig(entry: {
  apiKey?: string
  apiKeyEnv?: string
  baseURL?: string
  count?: number
  country?: string
  searchLang?: string
} = {}): Config {
  return {
    apiKey: createVolatile<string | undefined>(entry.apiKey),
    apiKeyEnv: createVolatile(entry.apiKeyEnv ?? 'BRAVE_API_KEY'),
    baseURL: createVolatile<string | undefined>(entry.baseURL),
    count: createVolatile<number | undefined>(entry.count),
    country: createVolatile<string | undefined>(entry.country),
    searchLang: createVolatile<string | undefined>(entry.searchLang),
  }
}

/** Commit one field of a live config, as saving the configuration page does. */
export function commitField<T>(field: Volatile<T>, value: T): void {
  updateVolatile(field, createVolatile(value))
}
