/**
 * Register the Brave search provider's card in the Web Settings Plugins
 * section. The card edits the `web-search-brave` settings namespace owned by
 * the Host-side `dsh-web-search-brave` provider package; it appears only when
 * a deployment composes that provider, because the tab dispatches cards by
 * served namespace.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
// Type-only: pulls the ctx.remote merge and the forwarded-event key face into
// this program.
import type {} from '@deepseek-ai/dsh-api-remotes/client'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only: pulls the slots/locale/settingsScope Context merges the plugin
// body reads, plus the Plugins page's `plugins.item` slot declaration.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import { BraveSearchCard } from './BraveSearchCard.tsx'
import { BraveSearchCardController, WEB_SEARCH_BRAVE_NS } from './brave-search-card-controller.ts'
import { en, zh, type BraveSearchLocaleKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Brave search provider card copy. */
    'settings.webSearchBrave': BraveSearchLocaleKey
  }
}

/** Dictionary namespace owned by this plugin. */
export const NS = 'settings.webSearchBrave'

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'locale', 'remote', 'remote.credentials', 'settingsScope']

/**
 * Mount the Brave search card over its settings namespace and the credentials
 * domain.
 * @param ctx - the browser plugin context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-settings-web-search-brave: dictionaries')

  const t = ctx.locale.bind(NS)
  const controller = new BraveSearchCardController(
    ctx.settingsScope.bind({ namespace: WEB_SEARCH_BRAVE_NS }), ctx)
  // The credential a card reports is not part of any settings section, so its
  // scope publishes nothing when one is written. This is the only signal that
  // a key written on another surface reached the Host.
  ctx.effect(
    () => ctx.remote.$on('credentials/reference-updated', (ref) => { controller.refreshCredential(ref) }),
    'ui-settings-web-search-brave: credential invalidations',
  )

  // The shared SettingsScope mirror updates after document commits and
  // reconnects; the card's page registers only while the Host serves the
  // provider's namespace, so a deployment without the provider shows no trace.
  const describeFace = ctx.settingsScope.describe()
  ctx.effect(() => {
    let off: (() => void) | undefined
    const sync = (): void => {
      const served = new Set(describeFace.getSnapshot().view?.namespaces.map(view => view.ns) ?? [])
      const available = served.has(WEB_SEARCH_BRAVE_NS)
      if (available && off === undefined) {
        off = ctx.slots.inject('plugins.item', () => ctx.slots.register({
          name: 'plugins.item',
          id: WEB_SEARCH_BRAVE_NS,
          order: 50,
          label: () => t('title'),
          locale: NS,
          inject: () => controller.inject(),
        }, BraveSearchCard))
      } else if (!available && off !== undefined) {
        off()
        off = undefined
      }
    }
    const unsubscribe = describeFace.subscribe(sync)
    void describeFace.ensure()
    sync()
    return () => {
      unsubscribe()
      off?.()
    }
  }, 'ui-settings-web-search-brave: configuration page')
}
