// @vitest-environment jsdom
/**
 * Pure pending-interaction notification layer: permission reads, the
 * request-key diff that announces each request once, the delivery gate over
 * enable choice, browser permission, and document focus, the site-address copy
 * path, and the copy mapping for every assembled interaction kind including an
 * unrecognised one.
 */
import type { Translate } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {
  SessionPendingInteraction, SessionPendingInteractionBase,
} from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionStatus, SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NotificationKey } from '../src/client/locales.ts'
import {
  copyForInteraction,
  copySiteOrigin,
  detectNewPendingInteractions,
  readNotificationPermission,
  sendPendingNotification,
} from '../src/client/pending-notifications.ts'

const sid = (value: string): SessionId => value as SessionId

/** Notification constructor double: records each construction and the static permission. */
class NotificationStub {
  static permission: NotificationPermission = 'granted'
  static readonly constructed: { title: string; options: NotificationOptions | undefined }[] = []

  constructor(title: string, options?: NotificationOptions) {
    NotificationStub.constructed.push({ title, options })
  }
}

function installNotification(permission: NotificationPermission): typeof NotificationStub {
  NotificationStub.permission = permission
  NotificationStub.constructed.length = 0
  vi.stubGlobal('Notification', NotificationStub)
  return NotificationStub
}

function status(pendingInteraction: SessionPendingInteraction | undefined): SessionStatus {
  return { running: true, completionUnread: false, completionFailed: false, pendingInteraction }
}

function snapshot(entries: readonly (readonly [SessionId, SessionStatus])[]): SessionStatusSnapshot {
  return new Map(entries)
}

/**
 * Union stand-in: the notification layer reads only the fields below, and the
 * assembled approval and question members keep private state a fixture has no.
 */
const interactionFixture = (fixture: {
  key: string
  kind: string
  sessionId: string
  toolName?: string
  questions?: { question: string }[]
}): SessionPendingInteraction => {
  const base = { ...fixture, sessionId: sid(fixture.sessionId) } as SessionPendingInteractionBase
  return base as SessionPendingInteraction
}

const approval = (key: string, sessionId = 's1'): SessionPendingInteraction =>
  interactionFixture({ key, kind: 'approval', sessionId, toolName: 'bash' })

/** Echo seat: every key and its params, so copy mapping is asserted verbatim. */
const t: Translate<NotificationKey> = (key, params) =>
  params === undefined ? key : `${key} ${JSON.stringify(params)}`

afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Install a Clipboard double for the duration of one test. */
function stubClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}

describe('readNotificationPermission', () => {
  it('reports the live browser permission', () => {
    installNotification('denied')
    expect(readNotificationPermission()).toBe('denied')
  })

  it('reports unsupported where the Notification constructor is absent', () => {
    expect(readNotificationPermission()).toBe('unsupported')
  })
})

describe('detectNewPendingInteractions', () => {
  it('announces one request once and repeats nothing on re-read', () => {
    const seen = new Map<SessionId, string>()
    const first = detectNewPendingInteractions(snapshot([[sid('s1'), status(approval('a1'))]]), seen)
    expect(first.map(entry => [entry.sessionId, entry.interaction.key])).toEqual([['s1', 'a1']])

    expect(detectNewPendingInteractions(snapshot([[sid('s1'), status(approval('a1'))]]), seen)).toEqual([])
  })

  it('announces a replacement request under a new key', () => {
    const seen = new Map<SessionId, string>([[sid('s1'), 'a1']])

    const fresh = detectNewPendingInteractions(snapshot([[sid('s1'), status(approval('a2'))]]), seen)

    expect(fresh.map(entry => entry.interaction.key)).toEqual(['a2'])
    expect(seen.get(sid('s1'))).toBe('a2')
  })

  it('forgets the key when the request clears, so the next request is new', () => {
    const seen = new Map<SessionId, string>([[sid('s1'), 'a1']])

    expect(detectNewPendingInteractions(snapshot([[sid('s1'), status(undefined)]]), seen)).toEqual([])
    expect(seen.has(sid('s1'))).toBe(false)

    expect(detectNewPendingInteractions(snapshot([[sid('s1'), status(approval('a2'))]]), seen)
      .map(entry => entry.interaction.key)).toEqual(['a2'])
  })

  it('forgets the keys of sessions that left the snapshot', () => {
    const seen = new Map<SessionId, string>([[sid('gone'), 'g1'], [sid('s1'), 'a1']])

    detectNewPendingInteractions(snapshot([[sid('s1'), status(approval('a1'))]]), seen)

    expect([...seen.keys()]).toEqual(['s1'])
  })

  it('announces every session that gained a request in one snapshot', () => {
    const seen = new Map<SessionId, string>()

    const fresh = detectNewPendingInteractions(snapshot([
      [sid('s1'), status(approval('a1', 's1'))],
      [sid('s2'), status(undefined)],
      [sid('s3'), status(approval('a3', 's3'))],
    ]), seen)

    expect(fresh.map(entry => entry.sessionId)).toEqual(['s1', 's3'])
  })
})

describe('sendPendingNotification', () => {
  const copy = { title: 'Approval needed', body: 'Session A is waiting' }

  it('delivers to an unfocused page with the per-session tag', () => {
    const stub = installNotification('granted')

    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: true, focused: false })).toBe(true)
    expect(stub.constructed).toEqual([{ title: 'Approval needed', options: { body: 'Session A is waiting', tag: 'dsh-pending-s1' } }])
  })

  it('stays silent while the toggle is off', () => {
    const stub = installNotification('granted')

    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: false, focused: false })).toBe(false)
    expect(stub.constructed).toEqual([])
  })

  it('stays silent until the browser permission is granted', () => {
    const stub = installNotification('denied')

    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: true, focused: false })).toBe(false)
    expect(stub.constructed).toEqual([])
  })

  it('stays silent without the Notification constructor at all', () => {
    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: true, focused: false })).toBe(false)
  })

  it('stays silent while this document has focus', () => {
    const stub = installNotification('granted')

    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: true, focused: true })).toBe(false)
    expect(stub.constructed).toEqual([])
  })

  it('contains and reports a notification service failure', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    class Throwing {
      static permission: NotificationPermission = 'granted'
      constructor() {
        throw new Error('notification service is down')
      }
    }
    vi.stubGlobal('Notification', Throwing)

    expect(sendPendingNotification(copy, 'dsh-pending-s1', { enabled: true, focused: false })).toBe(false)
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]?.[1]).toBeInstanceOf(Error)
  })
})

describe('copyForInteraction', () => {
  it('names the tool and the session for an approval', () => {
    expect(copyForInteraction(approval('a1'), 'Release chore', t)).toEqual({
      title: 'notify.approval.title',
      body: 'notify.approval.body {"tool":"bash","session":"Release chore"}',
    })
  })

  it('names the session for a plan review', () => {
    const plan = interactionFixture({ key: 'p1', kind: 'plan-review', sessionId: 's1' })

    expect(copyForInteraction(plan, 'Release chore', t)).toEqual({
      title: 'notify.plan.title',
      body: 'notify.plan.body {"session":"Release chore"}',
    })
  })

  it('quotes the first question for a question', () => {
    const question = interactionFixture({
      key: 'q1', kind: 'question', sessionId: 's1',
      questions: [{ question: 'Which branch?' }, { question: 'ignored' }],
    })

    expect(copyForInteraction(question, 'Release chore', t)).toEqual({
      title: 'notify.question.title',
      body: 'notify.question.body {"question":"Which branch?","session":"Release chore"}',
    })
  })

  it('falls back to generic copy for a question that carries none', () => {
    const question = interactionFixture({ key: 'q2', kind: 'question', sessionId: 's1', questions: [] })

    expect(copyForInteraction(question, 'Release chore', t)).toEqual({
      title: 'notify.default.title',
      body: 'notify.default.body {"session":"Release chore"}',
    })
  })

  it('falls back to generic copy for a kind merged in later', () => {
    const future = interactionFixture({ key: 'f1', kind: 'elicitation', sessionId: 's1' })

    expect(copyForInteraction(future, 'Release chore', t)).toEqual({
      title: 'notify.default.title',
      body: 'notify.default.body {"session":"Release chore"}',
    })
  })
})

describe('copySiteOrigin', () => {
  it('writes this page origin to the clipboard', async () => {
    const writeText = vi.fn(async (_text: string) => {})
    stubClipboard(writeText)

    await expect(copySiteOrigin()).resolves.toBe(true)
    expect(writeText).toHaveBeenCalledWith(location.origin)
  })

  it('reports failure where the Clipboard API is absent', async () => {
    await expect(copySiteOrigin()).resolves.toBe(false)
  })

  it('reports a refused write once and names it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    stubClipboard(async () => { throw new Error('document is not focused') })

    await expect(copySiteOrigin()).resolves.toBe(false)
    expect(error).toHaveBeenCalledTimes(1)
    expect(error.mock.calls[0]?.[0]).toContain('site address copy failed')
  })
})
