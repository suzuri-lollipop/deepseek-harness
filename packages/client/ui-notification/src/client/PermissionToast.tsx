/**
 * Transient permission and address-copy outcomes for browser notifications.
 *
 * The General Settings row reports into one store and one `shell.overlay`
 * entry renders it, so the outcome of an enable attempt outlives the settings
 * dialog the user may close right after pressing it.
 */
import type { ReactNode } from 'react'
import { IconWarningOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { NotificationKey } from './locales.ts'

/** One reported outcome; `seq` keys the banner so a repeat restarts it. */
export type PermissionNoticeKind = 'granted' | 'denied' | 'failed' | 'copied' | 'copyFailed'

/** A reported outcome with the identity that restarts its banner. */
export interface PermissionNotice {
  readonly kind: PermissionNoticeKind
  readonly seq: number
}

/** Store the permission row reports into and the overlay entry reads. */
export interface PermissionNoticeSource {
  /** Current notice for the overlay entry, or null while none shows. */
  readonly hooks: { readonly permissionNotice: HostObservable<PermissionNotice | null> }
  /**
   * Show the notice of one settled permission or copy attempt.
   * @param kind - the outcome to announce.
   */
  readonly report: (kind: PermissionNoticeKind) => void
  /** Clear the shown notice. */
  readonly dismiss: () => void
}

/** Dictionary seat for each outcome kind. */
const NOTICE_KEY: Record<PermissionNoticeKind, NotificationKey> = {
  granted: 'toast.granted',
  denied: 'toast.denied',
  failed: 'toast.failed',
  copied: 'toast.copied',
  copyFailed: 'toast.copyFailed',
}

/** Successful outcomes render without the warning icon. */
const POSITIVE: readonly PermissionNoticeKind[] = ['granted', 'copied']

/**
 * Create the one outcome store the overlay entry shows.
 * @returns the observable notice with its report and dismiss actions.
 */
export function createPermissionNoticeSource(): PermissionNoticeSource {
  let state: PermissionNotice | null = null
  let seq = 0
  const listeners = new Set<() => void>()
  const publish = (next: PermissionNotice | null): void => {
    state = next
    for (const listener of listeners) listener()
  }
  return {
    hooks: {
      permissionNotice: {
        getSnapshot: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      },
    },
    report: (kind) => { publish({ kind, seq: ++seq }) },
    dismiss: () => { publish(null) },
  }
}

/** Props of the `shell.overlay` entry: the notice store and localized copy. */
export type PermissionToastProps = PropsRuntime<'shell.overlay'>
  & PropsLocale<'notification'>
  & InjectFace<Omit<PermissionNoticeSource, 'report'>>

/**
 * Render the current permission or copy outcome as the app-wide banner.
 * @param props - the notice hook, its dismissal, and the locale seat.
 * @returns the banner on display, or null.
 */
export function PermissionToast({ usePermissionNotice, dismiss, t }: PermissionToastProps): ReactNode {
  const notice = usePermissionNotice(current => current)
  if (notice === null) return null
  const text = t(NOTICE_KEY[notice.kind])
  return POSITIVE.includes(notice.kind)
    ? <Toast key={`notification-${String(notice.seq)}`} text={text} tone="success" onDone={dismiss} />
    : <Toast
      key={`notification-${String(notice.seq)}`}
      text={text}
      icon={<IconWarningOutlineRegular />}
      onDone={dismiss}
    />
}
