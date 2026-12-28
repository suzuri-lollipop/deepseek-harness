// @vitest-environment jsdom
/**
 * ui-notification on the production slot runtime: the General Settings row, its
 * permission affordances (prompt button while undecided, address-copy button
 * once blocked), the app-wide outcome notice for those operations,
 * browser-notification delivery for each pending interaction kind through the
 * real Session status source, and the row, the notice, and the delivery
 * subscription leaving with the plugin fiber (HMR safety).
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SlotTestRuntime, usePinnedBrowserLanguages, type FeatureHandle } from '@deepseek-ai/dsh-client-test-runtime'
import type {
  PendingInteractionPublisher,
  SessionPendingInteraction, SessionPendingInteractionBase,
} from '@deepseek-ai/dsh-client-ui-session/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply, inject } from '../src/client/index.ts'
import { apply as nodeApply } from '../src/index.ts'
import { en } from '../src/client/locales.ts'

/** localStorage key owning the enable choice; cleared before every boot. */
const STORAGE_KEY = 'dsh.notifications.enabled.v1'

/** Copy assertions read the English dictionary the fixture browser resolves to. */
usePinnedBrowserLanguages('en-US')

/** Runtimes booted by the current test; disposal is idempotent. */
const booted: SlotTestRuntime[] = []

/** One Notification construction the stub recorded. */
interface Constructed {
  readonly title: string
  readonly options: NotificationOptions | undefined
}

/** Notification constructor double recording every construction and prompt. */
class NotificationStub {
  static permission: NotificationPermission = 'default'
  static outcome: NotificationPermission = 'granted'
  static promptCount = 0
  static readonly constructed: Constructed[] = []
  static throwOnConstruct = false
  static rejectOnPrompt = false

  static async requestPermission(): Promise<NotificationPermission> {
    NotificationStub.promptCount += 1
    if (NotificationStub.rejectOnPrompt) throw new Error('permission prompt was dismissed')
    NotificationStub.permission = NotificationStub.outcome
    return NotificationStub.outcome
  }

  constructor(title: string, options?: NotificationOptions) {
    if (NotificationStub.throwOnConstruct) throw new Error('notification service is down')
    NotificationStub.constructed.push({ title, options })
  }
}

interface Bench {
  readonly runtime: SlotTestRuntime
  readonly handle: FeatureHandle
  readonly row: HTMLElement
  readonly switchElement: HTMLElement
  /** Publish one interaction through the real Session status source. */
  publish(interaction: SessionPendingInteraction): () => void
  /** Clear the shown outcome banner through the overlay entry's own dismiss. */
  dismissNotice(): void
  notifications(): readonly Constructed[]
  button(name: string): HTMLElement
  hasButton(name: string): boolean
}

/** Boot the plugin on the fixture runtime with the General and overlay slots declared. */
async function bench(permission: NotificationPermission | 'unsupported'): Promise<Bench> {
  localStorage.removeItem(STORAGE_KEY)
  NotificationStub.permission = permission === 'unsupported' ? 'default' : permission
  NotificationStub.outcome = permission === 'denied' ? 'denied' : 'granted'
  NotificationStub.constructed.length = 0
  NotificationStub.promptCount = 0
  NotificationStub.throwOnConstruct = false
  NotificationStub.rejectOnPrompt = false
  vi.stubGlobal('Notification', permission === 'unsupported' ? undefined : NotificationStub)

  const runtime = await SlotTestRuntime.create()
  booted.push(runtime)
  const locale = new LocaleRuntime(runtime.ctx)
  runtime.ctx.provide('locale', locale)
  runtime.slots.installLocale(locale)
  await runtime.declare({
    'settings.general.item': { kind: 'list', scope: 'root' },
    'shell.overlay': { kind: 'list', scope: 'root' },
  })
  const handle = await runtime.mount({ inject: [...inject], apply })
  let publish!: PendingInteractionPublisher<SessionPendingInteraction>
  await runtime.mount({
    inject: ['uiSession'],
    apply: (ctx: ClientContext) => {
      publish = ctx.uiSession.registerPendingInteraction(() => 10)
    },
  })
  const view = runtime.renderSlot('settings.general.item', {})
  // The overlay entry renders so reported outcomes reach their banner.
  runtime.renderSlot('shell.overlay', {})
  return {
    runtime,
    handle,
    row: view.container,
    switchElement: view.view.getByRole('switch'),
    publish: interaction => publish(interaction, async () => {}),
    dismissNotice: () => {
      const entry = runtime.slots.entries('shell.overlay').find(
        candidate => candidate.options.id === 'browser-notifications',
      )
      const inject: ((...args: never[]) => Record<string, unknown>) | undefined = entry?.inject
      if (inject === undefined) throw new Error('the notice entry registered no dismiss action')
      ;(inject().dismiss as () => void)()
    },
    notifications: () => NotificationStub.constructed,
    button: name => view.view.getByRole('button', { name }),
    hasButton: name => view.view.queryByRole('button', { name }) !== null,
  }
}

/**
 * Union stand-in: the notification layer reads only the fields below, and the
 * assembled approval and question members keep private state a fixture has no.
 */
const interaction = (key: string, kind: string, sessionId = 's1'): SessionPendingInteraction => ({
  key, kind, sessionId: sessionId as SessionId, toolName: 'bash',
  questions: [{ question: 'Which branch?' }],
} as SessionPendingInteractionBase as SessionPendingInteraction)

/** The banner text the portaled Toast currently shows, or null. */
function alertText(): string | null {
  return screen.queryByRole('alert')?.textContent ?? null
}

/** Install a Clipboard double for the duration of one test. */
function stubClipboard(writeText: (text: string) => Promise<void>): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}

afterEach(async () => {
  Reflect.deleteProperty(navigator, 'clipboard')
  while (booted.length > 0) await booted.pop()?.dispose()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('General Settings row', () => {
  it('offers the toggle with the grant-path description and persists the choice', async () => {
    const b = await bench('default')
    expect(b.row.textContent).toContain(en['row.title'])
    expect(b.row.textContent).toContain(en['row.description'])
    expect(b.switchElement.getAttribute('aria-checked')).toBe('false')
    expect(b.switchElement.hasAttribute('disabled')).toBe(false)

    fireEvent.click(b.switchElement)
    await vi.waitFor(() => {
      expect(b.switchElement.getAttribute('aria-checked')).toBe('true')
    })
    expect(NotificationStub.promptCount).toBe(1)
    expect(localStorage.getItem(STORAGE_KEY)).toContain('true')
    expect(alertText()).toBe(en['toast.granted'])

    fireEvent.click(b.switchElement)
    expect(b.switchElement.getAttribute('aria-checked')).toBe('false')
    expect(NotificationStub.promptCount).toBe(1)
    await b.runtime.dispose()
  })

  it('grants permission from its own button without touching the toggle', async () => {
    const b = await bench('default')

    fireEvent.click(b.button(en['row.allow']))

    await vi.waitFor(() => {
      expect(alertText()).toBe(en['toast.granted'])
    })
    expect(NotificationStub.promptCount).toBe(1)
    expect(b.switchElement.getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    b.dismissNotice()
    await vi.waitFor(() => { expect(alertText()).toBeNull() })
    // A granted browser leaves no affordance behind but makes the toggle usable.
    expect(b.hasButton(en['row.allow'])).toBe(false)
    expect(b.switchElement.hasAttribute('disabled')).toBe(false)
    await b.runtime.dispose()
  })

  it('explains a blocked permission and refuses the toggle', async () => {
    const b = await bench('denied')
    expect(b.row.textContent).toContain(en['row.denied'])
    expect(b.switchElement.hasAttribute('disabled')).toBe(true)
    expect(b.hasButton(en['row.allow'])).toBe(false)

    fireEvent.click(b.switchElement)
    expect(NotificationStub.promptCount).toBe(0)
    await b.runtime.dispose()
  })

  it('explains a browser without the Notification API and offers no affordance', async () => {
    const b = await bench('unsupported')
    expect(b.row.textContent).toContain(en['row.unsupported'])
    expect(b.switchElement.hasAttribute('disabled')).toBe(true)
    expect(b.hasButton(en['row.allow'])).toBe(false)
    expect(b.hasButton(en['row.copyAddress'])).toBe(false)
    await b.runtime.dispose()
  })

  it('shows the blocked notice and the address copy button when the prompt is refused', async () => {
    const b = await bench('default')
    NotificationStub.outcome = 'denied'

    fireEvent.click(b.button(en['row.allow']))

    await vi.waitFor(() => {
      expect(alertText()).toBe(en['toast.denied'])
    })
    expect(b.row.textContent).toContain(en['row.denied'])
    expect(b.switchElement.hasAttribute('disabled')).toBe(true)
    expect(b.hasButton(en['row.copyAddress'])).toBe(true)
    await b.runtime.dispose()
  })

  it('reports a failed permission prompt and leaves the toggle off', async () => {
    const b = await bench('default')
    NotificationStub.rejectOnPrompt = true
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    fireEvent.click(b.switchElement)

    await vi.waitFor(() => { expect(error).toHaveBeenCalledTimes(1) })
    expect(error.mock.calls[0]?.[0]).toContain('notification permission request failed')
    expect(b.switchElement.getAttribute('aria-checked')).toBe('false')
    expect(alertText()).toBe(en['toast.failed'])
    await b.runtime.dispose()
  })

  it('copies the site address so the browser settings entry can be found', async () => {
    const b = await bench('denied')
    const writeText = vi.fn(async (_text: string) => {})
    stubClipboard(writeText)

    fireEvent.click(b.button(en['row.copyAddress']))

    await vi.waitFor(() => {
      expect(alertText()).toBe(en['toast.copied'])
    })
    expect(writeText).toHaveBeenCalledWith(location.origin)
    await b.runtime.dispose()
  })

  it('reports a copy refusal where the Clipboard API is absent', async () => {
    const b = await bench('denied')

    fireEvent.click(b.button(en['row.copyAddress']))

    await vi.waitFor(() => {
      expect(alertText()).toBe(en['toast.copyFailed'])
    })
    await b.runtime.dispose()
  })

  it('refreshes the description when the permission changes in browser UI', async () => {
    const b = await bench('default')
    NotificationStub.permission = 'denied'
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.waitFor(() => {
      expect(b.row.textContent).toContain(en['row.denied'])
    })
    // A foreground return with nothing changed leaves the state untouched.
    document.dispatchEvent(new Event('visibilitychange'))
    expect(b.row.textContent).toContain(en['row.denied'])
    await b.runtime.dispose()
  })
})

describe('pending interaction delivery', () => {
  /** Enable the toggle, release the prompt, and move this page out of focus. */
  async function enabledUnfocused(b: Bench): Promise<void> {
    fireEvent.click(b.switchElement)
    await vi.waitFor(() => {
      expect(b.switchElement.getAttribute('aria-checked')).toBe('true')
    })
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
  }

  it('announces an approval awaiting an unfocused page with its session title', async () => {
    const b = await bench('default')
    await b.runtime.sessions.add({ id: 's1', summary: { displayTitle: 'Release chore' } })
    await enabledUnfocused(b)

    const release = b.publish(interaction('a1', 'approval'))

    expect(b.notifications()).toEqual([
      {
        title: en['notify.approval.title'],
        options: {
          body: en['notify.approval.body'].replace('{session}', 'Release chore').replace('{tool}', 'bash'),
          tag: 'dsh-pending-s1',
        },
      },
    ])
    release()
    await b.runtime.dispose()
  })

  it('announces each request once and announces a replacement request again', async () => {
    const b = await bench('default')
    await enabledUnfocused(b)
    const announcedFor = (session: string): number => b.notifications()
      .filter(entry => entry.options?.tag === `dsh-pending-${session}`).length

    const releaseFirst = b.publish(interaction('a1', 'approval'))
    expect(announcedFor('s1')).toBe(1)

    // A second Session's request re-fires the status subscription; the
    // remembered key for s1 is not announced a second time.
    const releaseOther = b.publish(interaction('z1', 'approval', 's2'))
    expect(announcedFor('s1')).toBe(1)
    expect(announcedFor('s2')).toBe(1)

    releaseOther()
    releaseFirst()
    // The replacement request under a new key is announced again.
    b.publish(interaction('a2', 'approval'))
    expect(announcedFor('s1')).toBe(2)
    await b.runtime.dispose()
  })

  it('announces the plan review and question kinds with their own copy', async () => {
    const b = await bench('default')
    await b.runtime.sessions.add({ id: 's1', summary: { displayTitle: 'Release chore' } })
    await enabledUnfocused(b)

    b.publish(interaction('p1', 'plan-review'))
    expect(b.notifications()[0]?.title).toBe(en['notify.plan.title'])
    expect(b.notifications()[0]?.options?.body).toContain('Release chore')

    b.publish(interaction('q1', 'question'))
    expect(b.notifications()[1]?.title).toBe(en['notify.question.title'])
    expect(b.notifications()[1]?.options?.body).toContain('Which branch?')
    await b.runtime.dispose()
  })

  it('falls back to the Session id when the list row is not loaded yet', async () => {
    const b = await bench('default')
    await enabledUnfocused(b)

    b.publish(interaction('a1', 'approval', 's-late'))

    expect(b.notifications()[0]?.options?.body).toContain('s-late')
    await b.runtime.dispose()
  })

  it('stays silent while this page has focus', async () => {
    const b = await bench('default')
    fireEvent.click(b.switchElement)
    await vi.waitFor(() => {
      expect(b.switchElement.getAttribute('aria-checked')).toBe('true')
    })
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)

    b.publish(interaction('a1', 'approval'))

    expect(b.notifications()).toEqual([])
    await b.runtime.dispose()
  })

  it('stays silent before the toggle is on and reports a delivery failure once', async () => {
    const b = await bench('default')
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    NotificationStub.throwOnConstruct = true
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})

    b.publish(interaction('a1', 'approval'))
    expect(b.notifications()).toEqual([])
    expect(error).not.toHaveBeenCalled()

    await enabledUnfocused(b)
    b.publish(interaction('a2', 'approval'))
    expect(error).toHaveBeenCalledTimes(1)
    await b.runtime.dispose()
  })

  it('stops announcing interactions once the plugin fiber is disposed', async () => {
    const b = await bench('default')
    await enabledUnfocused(b)
    const release = b.publish(interaction('a1', 'approval'))
    expect(b.notifications()).toHaveLength(1)

    await b.handle.dispose()
    release()
    b.publish(interaction('a2', 'approval'))

    expect(b.notifications()).toHaveLength(1)
    expect(b.row.textContent).not.toContain(en['row.title'])
    await b.runtime.dispose()
  })
})

describe('package entries', () => {
  it('declares its service edges and keeps the Host half inert', () => {
    expect(inject).toEqual(['sessions', 'uiSession', 'uiSession:sessionStatus', 'slots', 'locale'])
    expect(() => { nodeApply() }).not.toThrow()
  })
})
