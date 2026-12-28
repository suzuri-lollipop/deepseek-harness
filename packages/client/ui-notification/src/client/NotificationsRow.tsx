/** General Settings control for browser notification delivery. */
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { NotificationPermissionState } from './pending-notifications.ts'
import css from './NotificationsRow.module.css'

/** Registration-side enable flag, live permission, and mutations. */
export interface NotificationsRowInjected {
  hooks: {
    /** Persisted enable choice, bound as useNotificationsEnabled. */
    notificationsEnabled: ObservableSnapshot<boolean>
    /** Browser permission state, bound as useNotificationPermission. */
    notificationPermission: ObservableSnapshot<NotificationPermissionState>
  }
  /** Turn notifications on (asks the browser for permission) or off. */
  setNotifications: (enabled: boolean) => void
  /** Ask the browser for permission without changing the enable choice. */
  requestPermission: () => void
  /** Copy this site's origin so the user can allow it in browser settings. */
  copySite: () => void
}

/** Full Settings-row props. */
export type NotificationsRowProps =
  PropsRuntime<'settings.general.item'>
  & PropsLocale<'notification'>
  & InjectFace<NotificationsRowInjected>

/**
 * Render the browser-notification toggle with its permission affordances: a
 * prompt button while the browser has not decided, and an address-copy button
 * once this site is blocked. The switch is inert while the browser lacks the
 * Notification API or blocks this site.
 * @param props - enable flag, permission state, mutations, and localized copy.
 * @returns the General Settings row.
 */
export function NotificationsRow({ useNotificationsEnabled, useNotificationPermission, setNotifications,
  requestPermission, copySite, t }: NotificationsRowProps) {
  const enabled = useNotificationsEnabled(value => value)
  const permission = useNotificationPermission(value => value)
  const blocked = permission === 'unsupported' || permission === 'denied'
  const description = permission === 'unsupported'
    ? t('row.unsupported')
    : permission === 'denied'
      ? t('row.denied')
      : t('row.description')
  return <div className={css.row}>
    <div>
      <div className={css.title}>{t('row.title')}</div>
      <div className={css.description}>{description}</div>
    </div>
    <div className={css.controls}>
      {permission === 'default' && <Button variant="outline" size="sm" onClick={requestPermission}>
        {t('row.allow')}
      </Button>}
      {permission === 'denied' && <Button variant="ghost" size="sm" onClick={copySite}>
        {t('row.copyAddress')}
      </Button>}
      <Switch checked={enabled} disabled={blocked} label={t('row.title')} onChange={setNotifications} />
    </div>
  </div>
}
