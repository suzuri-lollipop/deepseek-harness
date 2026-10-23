// @vitest-environment jsdom
/**
 * The browser-notification plugin in the assembled Web client: the row its
 * General Settings registration contributes, the seat that row receives, the
 * enable refusal where the browser exposes no Notification API, and the row's
 * removal when the package unloads.
 */
import { describe, expect } from 'vitest'
import { createClientTest, webApp, type TestClient } from '@deepseek-ai/dsh-client-test-runtime/src/assembly/index.ts'
import type { NotificationsRowInjected } from '../src/client/NotificationsRow.tsx'

const SELF = '@deepseek-ai/dsh-client-ui-notification'
const ROW_ID = 'browser-notifications'
const it = createClientTest({ roster: webApp })

/** This package's General Settings row; a missing registration fails the test. */
function rowOf(client: TestClient) {
  const row = client.ctx.slots.entries('settings.general.item').find(entry => entry.options.id === ROW_ID)
  if (row === undefined) throw new Error(`${ROW_ID} is not registered in the assembled client`)
  return row
}

/** The row's inject face, checked at the type-erased boundary. */
function rowFace(client: TestClient): NotificationsRowInjected {
  const inject: ((...args: never[]) => Record<string, unknown>) | undefined = rowOf(client).inject
  if (inject === undefined) throw new Error('browser-notifications row carries no inject face')
  const face = inject()
  if (face.hooks === undefined || typeof face.setNotifications !== 'function'
    || typeof face.requestPermission !== 'function' || typeof face.copySite !== 'function') {
    throw new Error('browser-notifications inject face is incomplete')
  }
  return {
    hooks: face.hooks as NotificationsRowInjected['hooks'],
    setNotifications: face.setNotifications as NotificationsRowInjected['setNotifications'],
    requestPermission: face.requestPermission as NotificationsRowInjected['requestPermission'],
    copySite: face.copySite as NotificationsRowInjected['copySite'],
  }
}

describe('assembled browser notification plugin', () => {
  it('contributes one General Settings row and removes it on unload', async ({ start }) => {
    const client = await start()
    expect(rowOf(client).options).toMatchObject({ order: 18 })
    expect(rowOf(client).locale).toBe('notification')
    const notice = client.ctx.slots.entries('shell.overlay').find(entry => entry.options.id === ROW_ID)
    if (notice === undefined) throw new Error(`${ROW_ID} registered no outcome notice`)
    expect(notice.locale).toBe('notification')

    const face = rowFace(client)
    expect(face.hooks.notificationPermission.getSnapshot()).toBe('unsupported')
    expect(face.hooks.notificationsEnabled.getSnapshot()).toBe(false)
    face.setNotifications(true)
    face.requestPermission()
    face.copySite()
    expect(face.hooks.notificationsEnabled.getSnapshot()).toBe(false)

    await client.unload(SELF)
    expect(client.ctx.slots.entries('settings.general.item')
      .some(entry => entry.options.id === ROW_ID)).toBe(false)
    expect(client.ctx.slots.entries('shell.overlay')
      .some(entry => entry.options.id === ROW_ID)).toBe(false)
  }, 60_000)
})
