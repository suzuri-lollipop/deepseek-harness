// @vitest-environment jsdom
/**
 * Language-pack registration over the real locale runtime: the `ja` catalog
 * entry, one dictionary per shipped namespace, template interpolation, settled
 * wording for representative controls, and fiber teardown proving removal
 * (HMR safety).
 */

import { Context } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { describe, expect, it } from 'vitest'
import { apply, inject } from '../src/client/index.ts'

/** One key per shipped namespace; the list is the pack's roster. */
const DICTIONARIES: readonly [namespace: string, key: string][] = [
  ['common', 'ok'],
  ['settings.locale', 'language.title'],
  ['settings', 'trigger'],
  ['settings.theme', 'appearance.title'],
  ['settings.models', 'nav'],
  ['settings.plugins', 'nav'],
  ['settings.pluginInventory', 'tab'],
  ['settings.agentPreset', 'error'],
  ['settings.permission', 'title'],
  ['permission.access', 'mode'],
  ['settings.archivedSessions', 'nav'],
  ['settings.webSearchBrave', 'title'],
  ['pluginManager', 'panel'],
  ['session-log-download', 'header.more'],
  ['model', 'command.label'],
  ['cordis', 'row.defineTitle'],
  ['conversation', 'hint.plan'],
  ['slash.menu', 'command'],
  ['chat', 'view.chat'],
  ['question', 'error.incomplete'],
  ['feedback', 'action.like'],
  ['approval', 'waiting'],
  ['command', 'section.add'],
  ['open-in-app', 'open.title'],
  ['trajectory', 'view.trajectory'],
  ['job', 'count.live.one'],
  ['subagent', 'diagnostic.corrupt'],
  ['workflowRun', 'run.title'],
  ['plan', 'chip.label'],
  ['goal', 'phase.active'],
  ['schedule.catalog', 'trigger.one'],
  ['deliverables', 'presented.nativeUnavailable'],
  ['skill', 'row.title'],
  ['agent-team', 'trigger'],
  ['sidebar', 'session.new'],
  ['sidebarRight', 'chrome.expand'],
  ['sidebarFiles', 'type.label'],
  ['sidebarBrowser', 'type.label'],
  ['sidebarTerminal', 'recoveryFailed'],
  ['workspace', 'group.ungrouped'],
  ['reference', 'section.files'],
  ['directory-browser', 'browser.title'],
  ['sidebarDocumentPreview', 'loading'],
  ['sidebarCodePreview', 'title'],
  ['sidebarImage', 'title'],
  ['sidebarOffice', 'title'],
  ['sidebarPdf', 'title'],
  ['documentHtml', 'title'],
  ['documentMarkdown', 'viewer.label'],
]

/** A runtime that carries only the built-in locales, before the pack applies. */
function bareLocale(): { ctx: Context; locale: LocaleRuntime } {
  const ctx = new Context()
  const locale = new LocaleRuntime(ctx)
  ctx.provide('locale', locale)
  return { ctx, locale }
}

/** Boot the browser half over a locale runtime owning just the built-in locales. */
async function bench(): Promise<{ ctx: Context; locale: LocaleRuntime; fiber: ReturnType<Context['plugin']> }> {
  const { ctx, locale } = bareLocale()
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return { ctx, locale, fiber }
}

describe('Japanese language pack', () => {
  it('declares the locale service as its only injection', () => {
    expect(inject).toEqual(['locale'])
  })

  it('adds Japanese to the catalog with English as its fallback', async () => {
    const { locale, fiber } = await bench()
    const registered = locale.getSnapshot().locales.find(entry => entry.id === 'ja')
    expect(registered).toMatchObject({ id: 'ja', label: '日本語', fallback: 'en' })
    locale.setLocale('ja')
    expect(locale.getSnapshot().active).toBe('ja')
    await fiber.dispose()
    expect(locale.getSnapshot().locales.map(entry => entry.id)).not.toContain('ja')
    expect(locale.getSnapshot().active).not.toBe('ja')
  })

  it('registers one dictionary per shipped namespace', async () => {
    const { ctx, locale, fiber } = await bench()
    locale.setLocale('ja')
    for (const [namespace, key] of DICTIONARIES) {
      expect(ctx.locale.bind(namespace)(key), namespace).not.toBe(key)
    }
    await fiber.dispose()
  })

  it('interpolates parameters into a Japanese template', async () => {
    const { ctx, locale, fiber } = await bench()
    locale.setLocale('ja')
    expect(ctx.locale.bind('pluginManager')('installLocation', { dir: '/opt/dsh' })).toBe('インストール先：/opt/dsh')
    await fiber.dispose()
  })

  it('carries the settled Japanese wording for the controls each area leads with', async () => {
    const { ctx, locale, fiber } = await bench()
    locale.setLocale('ja')
    expect(ctx.locale.bind('common')('cancel')).toBe('キャンセル')
    expect(ctx.locale.bind('approval')('waiting')).toBe('承認待ち')
    expect(ctx.locale.bind('sidebar')('session.new')).toBe('新規 Session')
    expect(ctx.locale.bind('settings.theme')('appearance.title')).toBe('外観')
    await fiber.dispose()
  })
})
