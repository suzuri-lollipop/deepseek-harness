/** Pure detection and copy mapping for pending-interaction browser notifications. */
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionPendingInteraction } from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
// Type-only: pull the approval and question declaration merges so
// `SessionPendingInteraction` is the assembled union in this program.
import type {} from '@deepseek-ai/dsh-client-ui-approval/client'
import type {} from '@deepseek-ai/dsh-client-ui-user-questions/client'
import type { NotificationKey } from './locales.ts'

/** Browser Notification permission plus the no-API arm for unsupported browsers. */
export type NotificationPermissionState = 'unsupported' | NotificationPermission

/**
 * Read the live Notification permission, reporting `unsupported` where the
 * Notification constructor is absent (for example Electron renderers).
 * @returns the current permission state.
 */
export function readNotificationPermission(): NotificationPermissionState {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

/** Localized content of one browser Notification. */
export interface NotificationCopy {
  /** Notification headline. */
  readonly title: string
  /** Notification detail line. */
  readonly body: string
}

/** One newly published pending interaction and the Session that owns it. */
export interface NewPendingInteraction {
  /** Session that published the interaction. */
  readonly sessionId: SessionId
  /** The interaction to announce. */
  readonly interaction: SessionPendingInteraction
}

/**
 * Diff a Session status snapshot against the request keys announced earlier,
 * record every newly announced key, and return the interactions that are new.
 * A replaced request (new key) is new again; sessions that left the snapshot
 * forget their remembered keys.
 * @param snapshot - current per-Session UI status.
 * @param seen - remembered request keys, mutated in place.
 * @returns interactions whose request key was not announced before.
 */
export function detectNewPendingInteractions(
  snapshot: SessionStatusSnapshot,
  seen: Map<SessionId, string>,
): readonly NewPendingInteraction[] {
  const fresh: NewPendingInteraction[] = []
  const alive = new Set<SessionId>()
  for (const [sessionId, status] of snapshot) {
    const pending = status.pendingInteraction
    if (pending === undefined) {
      seen.delete(sessionId)
      continue
    }
    alive.add(sessionId)
    if (seen.get(sessionId) === pending.key) continue
    seen.set(sessionId, pending.key)
    fresh.push({ sessionId, interaction: pending })
  }
  for (const sessionId of seen.keys()) {
    if (!alive.has(sessionId)) seen.delete(sessionId)
  }
  return fresh
}

/**
 * Deliver one browser Notification. Delivery requires the persisted enable
 * choice, a granted browser permission, and an unfocused document; the
 * per-Session tag replaces this Session's earlier notification instead of
 * stacking one per request. Constructor failures (for example a desktop
 * notification service that is down) are reported and contained.
 * @param copy - localized headline and detail line.
 * @param tag - replacement identity, normally the owning Session.
 * @param options - enable choice and current document focus at delivery time.
 * @returns whether a Notification was constructed.
 */
export function sendPendingNotification(
  copy: NotificationCopy,
  tag: string,
  options: { readonly enabled: boolean; readonly focused: boolean },
): boolean {
  if (!options.enabled) return false
  const notificationApi = typeof Notification === 'undefined' ? undefined : Notification
  if (notificationApi === undefined || notificationApi.permission !== 'granted') return false
  if (options.focused) return false
  try {
    new notificationApi(copy.title, { body: copy.body, tag })
  } catch (error) {
    console.error('[ui-notification] browser notification delivery failed:', error)
    return false
  }
  return true
}

/**
 * Copy this page's origin so the user can find this site in the browser's
 * notification settings. Insecure origins expose no Clipboard API, and a
 * document that lost focus may be refused; both report failure instead of
 * throwing.
 * @returns whether the origin reached the clipboard.
 */
export async function copySiteOrigin(): Promise<boolean> {
  const clipboard = navigator.clipboard as Clipboard | undefined
  if (clipboard === undefined) return false
  try {
    await clipboard.writeText(location.origin)
    return true
  } catch (error) {
    console.error('[ui-notification] site address copy failed:', error)
    return false
  }
}

/**
 * Map one pending interaction to localized Notification copy. `approval` and
 * `question` / `plan-review` come from the assembled interaction domains; any
 * other kind — a domain merged later — falls through to the generic copy.
 * @param interaction - the interaction to announce.
 * @param sessionTitle - human-facing title of the owning Session.
 * @param t - translate seat bound to the `notification` namespace.
 * @returns the Notification title and body.
 */
export function copyForInteraction(
  interaction: SessionPendingInteraction,
  sessionTitle: string,
  t: Translate<NotificationKey>,
): NotificationCopy {
  if (interaction.kind === 'approval') {
    return {
      title: t('notify.approval.title'),
      body: t('notify.approval.body', { tool: interaction.toolName, session: sessionTitle }),
    }
  }
  if (interaction.kind === 'plan-review') {
    return {
      title: t('notify.plan.title'),
      body: t('notify.plan.body', { session: sessionTitle }),
    }
  }
  if ('questions' in interaction) {
    const question = interaction.questions[0]?.question
    if (question !== undefined) {
      return {
        title: t('notify.question.title'),
        body: t('notify.question.body', { question, session: sessionTitle }),
      }
    }
  }
  return {
    title: t('notify.default.title'),
    body: t('notify.default.body', { session: sessionTitle }),
  }
}
