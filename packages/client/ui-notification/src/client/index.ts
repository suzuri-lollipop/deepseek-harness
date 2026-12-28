/**
 * Browser notification plugin, browser half: a General Settings toggle for the
 * Notification API with its permission affordances, one app-wide outcome notice,
 * and one delivery path. While the toggle is on and the browser permission is
 * granted, every newly published pending interaction — an approval request or a
 * question awaiting an answer — raises a browser Notification when this document
 * does not have focus. The enable choice is persisted in this browser; the
 * permission itself stays browser-owned, so the row asks for it and explains
 * where the browser blocked it.
 * Export discipline: packages/client/AGENTS.md.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
// Type-only: the ctx.sessions merge.
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
// Type-only: pulls the ctx.locale merge.
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only service merge for ctx.slots.
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// Type-only: the ctx.uiSession merge and the Session status types.
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
// Type-only: the settings slot declarations.
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only: pull the approval and question declaration merges so the
// pending-interaction union in this program covers both domains.
import type {} from '@deepseek-ai/dsh-client-ui-approval/client'
import type {} from '@deepseek-ai/dsh-client-ui-user-questions/client'
import { NotificationsRow, type NotificationsRowInjected } from './NotificationsRow.tsx'
import { createPermissionNoticeSource, PermissionToast } from './PermissionToast.tsx'
import {
  copyForInteraction,
  copySiteOrigin,
  detectNewPendingInteractions,
  readNotificationPermission,
  sendPendingNotification,
  type NotificationPermissionState,
} from './pending-notifications.ts'
import { en, zh, type NotificationKey } from './locales.ts'

export type { NotificationKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Browser-notification row and delivery copy. */
    notification: NotificationKey
  }
}

/** Required services: Session list, Session UI status, Slot registry, and copy. */
export const inject = ['sessions', 'uiSession', 'uiSession:sessionStatus', 'slots', 'locale']

/** Dictionary namespace owned by this plugin. */
const NS = 'notification'

/** localStorage key owning the enable choice; the permission itself stays browser-owned. */
const ENABLED_STORAGE_KEY = 'dsh.notifications.enabled.v1'

/** Notification tag prefix, one replacement lane per Session. */
const TAG_PREFIX = 'dsh-pending-'

/**
 * Install the `notification` dictionaries, the General Settings row, and the
 * pending-interaction delivery path.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-notification: dictionaries')
  const t = ctx.locale.bind(NS)
  const enabled = createSnapshotStore<boolean>(false, { persist: { name: ENABLED_STORAGE_KEY } })
  const permission = createSnapshotStore<NotificationPermissionState>(readNotificationPermission())
  const notice = createPermissionNoticeSource()
  const refreshPermission = (): void => {
    const next = readNotificationPermission()
    if (next !== permission.getSnapshot()) permission.set(next)
  }
  // The permission can change in browser UI while this page is away; the
  // return to the foreground is the refresh point that needs no polling.
  ctx.effect(() => {
    const refresh = (): void => { refreshPermission() }
    document.addEventListener('visibilitychange', refresh)
    return () => { document.removeEventListener('visibilitychange', refresh) }
  }, 'ui-notification: permission refresh on foreground return')
  /**
   * Ask the browser for permission, publish the settled outcome to the
   * app-wide notice, and optionally carry a grant into the enable choice.
   * Without the Notification API nothing changes: the row renders no prompt
   * affordance in that state.
   * @param enableOnGrant - whether a grant also turns notifications on.
   */
  const promptPermission = (enableOnGrant: boolean): void => {
    if (typeof Notification === 'undefined') return
    void Notification.requestPermission().then((outcome) => {
      refreshPermission()
      notice.report(outcome === 'granted' ? 'granted' : 'denied')
      if (outcome === 'granted' && enableOnGrant) enabled.set(true)
    }).catch((error: unknown) => {
      console.error('[ui-notification] notification permission request failed:', error)
      notice.report('failed')
    })
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'browser-notifications', locale: NS,
    inject: () => ({ hooks: notice.hooks, dismiss: notice.dismiss }),
  }, PermissionToast))
  ctx.slots.inject('settings.general.item', () => ctx.slots.register({
    name: 'settings.general.item', id: 'browser-notifications', order: 18, locale: NS,
    inject: (): NotificationsRowInjected => ({
      hooks: { notificationsEnabled: enabled, notificationPermission: permission },
      setNotifications: (next: boolean) => {
        if (!next) {
          enabled.set(false)
          return
        }
        promptPermission(true)
      },
      requestPermission: () => { promptPermission(false) },
      copySite: () => {
        void copySiteOrigin().then((copied) => { notice.report(copied ? 'copied' : 'copyFailed') })
      },
    }),
  }, NotificationsRow))
  const seen = new Map<SessionId, string>()
  ctx.effect(() => ctx.uiSession.sessionStatus.subscribe(() => {
    for (const { sessionId, interaction } of detectNewPendingInteractions(
      ctx.uiSession.sessionStatus.getSnapshot(), seen,
    )) {
      const session = ctx.sessions.list.getSnapshot().byId[sessionId]
      sendPendingNotification(
        copyForInteraction(interaction, session?.displayTitle ?? String(sessionId), t),
        `${TAG_PREFIX}${sessionId}`,
        { enabled: enabled.getSnapshot(), focused: document.hasFocus() },
      )
    }
  }), 'ui-notification: pending interaction delivery')
}
