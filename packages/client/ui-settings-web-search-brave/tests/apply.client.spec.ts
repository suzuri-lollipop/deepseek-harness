/** What the browser half registers, and that it leaves with the fiber. */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { resolveSlotLabel } from '@deepseek-ai/dsh-client-ui-slots'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { RemoteError, TestRemote } from '@deepseek-ai/dsh-client-test-runtime'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { apply as settingsApply, inject as settingsInject } from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only: pulls the `plugins.item` slot declaration into this program.
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { apply, inject, NS } from '../src/client/index.ts'
import { apply as hostApply } from '../src/index.ts'

/**
 * @param served - namespaces the Host describes; omitted answers a failed read.
 */
async function bench(served?: string[]) {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  const locale = new LocaleRuntime(ctx)
  locale.setLocale('zh')
  ctx.provide('locale', locale)
  const describeCredentials = vi.fn(() => Promise.resolve({
    ok: false, error: new RemoteError('gateway/internal', 'no provider', {}),
  }))
  const describeSettings = vi.fn(() => Promise.resolve(served === undefined
    ? { ok: false, error: new RemoteError('gateway/internal', 'no provider', {}) }
    : {
      ok: true,
      value: {
        writable: true,
        hasDocument: true,
        namespaces: served.map(ns => ({
          ns, schema: {}, value: {}, applies: 'live', secrets: [], revision: 0,
        })),
      },
    }))
  const remote = new TestRemote(ctx, {
    credentials: { describe: describeCredentials, set: vi.fn() },
    settings: { describe: describeSettings },
  })
  await ctx.plugin({ inject: [...settingsInject], apply: settingsApply }).await()
  return { ctx, slots: ctx.get('slots') as SlotRegistry, describeCredentials, describeSettings, remote }
}

/** Declare the Plugins page's item slot the way its owner does. */
function declareRoot(slots: SlotRegistry): () => void {
  return slots.register({
    name: 'root',
    children: { 'plugins.item': { kind: 'list', scope: 'root' } },
  } as never, () => null)
}

describe('ui-settings-web-search-brave apply', () => {
  it('keeps the host Loader entry inert', () => {
    expect(hostApply).not.toThrow()
  })

  it('declares the services it uses', () => {
    expect(inject).toEqual(['slots', 'locale', 'remote', 'remote.credentials', 'settingsScope'])
  })

  it('registers the card as a Plugins page item while the provider namespace is served', async () => {
    const { ctx, slots } = await bench(['web-search-brave'])
    const offRoot = declareRoot(slots)

    const fiber = await ctx.plugin({ inject: [...inject], apply }).await()

    await vi.waitFor(() => {
      expect(slots.entries('plugins.item').filter(entry => entry.options.id === 'web-search-brave'))
        .toHaveLength(1)
    })
    const card = slots.entries('plugins.item').find(entry => entry.options.id === 'web-search-brave')!
    expect(card.locale).toBe(NS)
    expect(resolveSlotLabel(card.options.label)).toBe('Brave 网页搜索')
    // The injected face carries the snapshot store and the four form actions.
    const face = (card.inject as unknown as () => Record<string, unknown>)()
    expect(Object.keys(face)).toEqual(
      expect.arrayContaining(['hooks', 'edit', 'resetField', 'save', 'discard']),
    )

    await fiber.dispose()
    expect(slots.entries('plugins.item').filter(entry => entry.options.id === 'web-search-brave'))
      .toHaveLength(0)
    offRoot()
  })

  it('contributes no page when the Host does not serve the provider namespace', async () => {
    const { ctx, slots } = await bench(['shell'])
    const offRoot = declareRoot(slots)
    await ctx.plugin({ inject: [...inject], apply }).await()
    await Promise.resolve()
    expect(slots.entries('plugins.item')).toHaveLength(0)
    offRoot()
  })

  it('re-reads the credential when the Host reports the watched reference changed', async () => {
    const { ctx, describeCredentials, remote } = await bench(['web-search-brave'])
    await ctx.plugin({ inject: [...inject], apply }).await()
    await vi.waitFor(() => { expect(describeCredentials).toHaveBeenCalled() })
    describeCredentials.mockClear()

    // A token written on another surface changes no settings section, so this
    // event is the only thing that reaches the card.
    remote.emit('credentials/reference-updated', ['BRAVE_API_KEY'])
    await vi.waitFor(() => { expect(describeCredentials).toHaveBeenCalledTimes(1) })

    describeCredentials.mockClear()
    remote.emit('credentials/reference-updated', ['SOME_OTHER_KEY'])
    await Promise.resolve()
    expect(describeCredentials).not.toHaveBeenCalled()
  })

})
