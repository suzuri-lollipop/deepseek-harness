/** The seam's `web` settings section, its Remote inventory, and the env fallback. */

import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Fiber } from '@deepseek-ai/cordis'
import { SettingsProvider } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import WebRuntime, { WEB_SETTINGS_NAMESPACE } from '@deepseek-ai/dsh-web'
import type { WebSearchProvider, WebSearchResult } from '@deepseek-ai/dsh-web'

/** The smallest real provider: one in-memory document, always writable. */
class MemorySettings extends SettingsProvider {
  doc: Record<string, unknown> = {}

  get writable(): boolean {
    return true
  }

  protected load(): Promise<Record<string, unknown>> {
    return Promise.resolve(structuredClone(this.doc))
  }

  protected persist(ns: SettingsNamespace, section: Record<string, unknown>): Promise<void> {
    this.doc = { ...this.doc, [ns]: structuredClone(section) }
    return Promise.resolve()
  }
}

/** A scripted search provider that records which search it served. */
function markerProvider(id: string, available: boolean, served: string[]): WebSearchProvider {
  return {
    id,
    available: () => available,
    search: (request) => {
      served.push(`${id}:${request.query}`)
      const result: WebSearchResult = { content: id, sources: [], truncated: false }
      return Promise.resolve(result)
    },
  }
}

interface Bench {
  ctx: Context
  web: WebRuntime
  settingsFiber: Fiber
  providersFiber: Fiber
  /** Marker sink each fake provider writes to when it serves a search. */
  served: string[]
}

/**
 * Mount the seam, a memory settings provider, and the named fake search providers.
 * @param config - the seam's composition entry.
 * @param search - search provider specs as [id, available] pairs.
 * @returns the mounted bench parts and the shared marker sink.
 */
async function boot(config: { searchProvider?: string } = {}, search: readonly (readonly [string, boolean])[] = []): Promise<Bench> {
  const ctx = new Context()
  await ctx.plugin(WebRuntime, config)
  const settingsFiber = ctx.plugin(MemorySettings)
  await settingsFiber.await()
  const served: string[] = []
  const providersFiber = ctx.plugin({
    name: 'fake-search-providers',
    inject: ['web'],
    apply: (fiber: Context) => {
      for (const [id, available] of search) fiber.web.registerSearchProvider(markerProvider(id, available, served))
    },
  })
  await providersFiber.await()
  return { ctx, web: ctx.web, settingsFiber, providersFiber, served }
}

describe('web settings section', () => {
  it('serves a stored selection to the next search without re-registering providers', async () => {
    const bench = await boot({ searchProvider: 'first' }, [['first', true], ['second', true]])

    await bench.web.search({ query: 'q' })
    expect(bench.served.at(-1)).toBe('first:q')

    await bench.ctx.settings.update(WEB_SETTINGS_NAMESPACE, { searchProvider: 'second' })
    await bench.web.search({ query: 'q' })
    expect(bench.served.at(-1)).toBe('second:q')
    await bench.ctx.fiber.dispose()
  })

  it('re-inherits the composition layer when the stored selection is cleared', async () => {
    const bench = await boot({ searchProvider: 'first' }, [['first', true], ['second', true]])
    await bench.ctx.settings.update(WEB_SETTINGS_NAMESPACE, { searchProvider: 'second' })
    await bench.web.search({ query: 'q' })
    expect(bench.served.at(-1)).toBe('second:q')

    await bench.ctx.settings.replace(WEB_SETTINGS_NAMESPACE, {})
    await bench.web.search({ query: 'q' })
    expect(bench.served.at(-1)).toBe('first:q')
    await bench.ctx.fiber.dispose()
  })

  it('falls back to the composition entry when the settings provider detaches', async () => {
    const bench = await boot({ searchProvider: 'first' }, [['first', true], ['second', true]])
    await bench.ctx.settings.update(WEB_SETTINGS_NAMESPACE, { searchProvider: 'second' })

    await bench.settingsFiber.dispose()

    await bench.web.search({ query: 'q' })
    expect(bench.served.at(-1)).toBe('first:q')
    await bench.ctx.fiber.dispose()
  })

  it('releases the namespace when the seam unloads', async () => {
    const ctx = new Context()
    const webFiber = ctx.plugin(WebRuntime, {})
    await webFiber.await()
    const settingsFiber = ctx.plugin(MemorySettings)
    await settingsFiber.await()
    expect(ctx.settings.describe().map(row => String(row.ns))).toContain(WEB_SETTINGS_NAMESPACE)

    await webFiber.dispose()

    expect(ctx.settings.describe().map(row => String(row.ns))).not.toContain(WEB_SETTINGS_NAMESPACE)
    await ctx.fiber.dispose()
  })

  it('feeds the selection from DSH_WEB_SEARCH_PROVIDER when no layer names one', async () => {
    process.env.DSH_WEB_SEARCH_PROVIDER = 'second'
    try {
      const bench = await boot({}, [['first', true], ['second', true]])
      await bench.web.search({ query: 'q' })
      expect(bench.served.at(-1)).toBe('second:q')
      await bench.ctx.fiber.dispose()
    } finally {
      delete process.env.DSH_WEB_SEARCH_PROVIDER
    }
  })
})

describe('web provider inventory', () => {
  it('lists registered providers with availability evaluated per read', async () => {
    const bench = await boot({}, [['usable', true], ['stale', false]])
    let staleAvailable = false
    bench.web.registerSearchProvider({
      id: 'flipping',
      available: () => staleAvailable,
      search: () => Promise.resolve({ content: '', sources: [], truncated: false }),
    })

    expect(bench.web.providers().search).toEqual([
      { id: 'usable', available: true },
      { id: 'stale', available: false },
      { id: 'flipping', available: false },
    ])

    staleAvailable = true
    expect(bench.web.providers().search.at(-1)).toEqual({ id: 'flipping', available: true })
    expect(bench.web.providers().fetch).toEqual([])
    await bench.ctx.fiber.dispose()
  })
})
