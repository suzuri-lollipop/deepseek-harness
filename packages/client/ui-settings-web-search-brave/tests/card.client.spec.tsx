// @vitest-environment jsdom
/** Staged-form, credential-join, and rendering behavior of the Brave search card. */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bindSnapshotSelector, stubSettingsScope } from '@deepseek-ai/dsh-client-test-runtime'
import { BraveSearchCard } from '../src/client/BraveSearchCard.tsx'
import type { BraveSearchCardProps } from '../src/client/BraveSearchCard.tsx'
import {
  BraveSearchCardController,
  type BraveSearchSettings,
} from '../src/client/brave-search-card-controller.ts'
import { en } from '../src/client/locales.ts'

const t = ((key: string) => (en as Record<string, string>)[key] ?? key) as BraveSearchCardProps['t']

/** Read one labelled control as its input element. */
function input(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement
}

afterEach(cleanup)

/** Make the stub behave like a Host that accepts every write. */
function acceptWrites<T>(host: ReturnType<typeof stubSettingsScope<T>>): void {
  const section = (): Record<string, unknown> => ({ ...host.scope.getSnapshot().value as object })
  const layer = (): Record<string, unknown> => ({ ...host.scope.getSnapshot().user as object })
  host.set.mockImplementation((field: string, value: unknown) => {
    host.publish({ value: { ...section(), [field]: value } as T, user: { ...layer(), [field]: value } })
  })
  host.unset.mockImplementation((field: string) => {
    const user = Object.fromEntries(Object.entries(layer()).filter(([key]) => key !== field))
    const base = host.scope.getSnapshot().base as Record<string, unknown> | undefined
    host.publish({ value: { ...section(), [field]: base?.[field] } as T, user })
  })
  return
}

/** The card plugin's context, scripted down to the credentials namespace. */
function ctxWith(namespaces: object) {
  return { remote: namespaces } as never
}

function credentialsApi(configured: boolean, ref = 'BRAVE_API_KEY') {
  const describe = vi.fn(() => Promise.resolve({
    ok: true as const,
    value: { [ref]: { configured, writable: true } },
  }))
  const set = vi.fn(() => Promise.resolve({ ok: true as const, value: undefined }))
  return { ctx: ctxWith({ credentials: { describe, set } }), describe, set }
}

function ready(host: ReturnType<typeof stubSettingsScope<BraveSearchSettings>>, value: BraveSearchSettings = {}) {
  host.publish({ status: 'ready', writable: true, value, base: {}, user: {} })
}

describe('BraveSearchCardController', () => {
  it('a stale credential answer for a moved reference never publishes', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(false)
    let release!: () => void
    credentials.describe.mockImplementation(() => new Promise<never>((resolve) => {
      release = () =>{  resolve({ ok: true, value: { BRAVE_API_KEY: { configured: true, writable: true } } } as never) }
    }))
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()
    await vi.waitFor(() => { expect(credentials.describe).toHaveBeenCalled() })

    // The section moves to another reference while the first read is pending.
    host.publish({ value: { apiKeyEnv: 'OTHER_TOKEN' } as BraveSearchSettings })
    release()
    await Promise.resolve()
    expect(face.hooks.braveSearchCard.getSnapshot().apiKeyConfigured).toBe(false)
  })

  it('treats an unknown reference as writable and reports no key', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(false)
    credentials.describe.mockImplementation(() => Promise.resolve({ ok: true as const, value: {} }))
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    await vi.waitFor(() => {
      const state = controller.inject().hooks.braveSearchCard.getSnapshot()
      expect(state.apiKeyConfigured).toBe(false)
      expect(state.apiKeyWritable).toBe(true)
    })
  })

  it('discards drafts and an empty discard does nothing', () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()

    face.edit('baseURL', 'https://draft.test')
    face.discard()
    const state = face.hooks.braveSearchCard.getSnapshot()
    expect(state.dirty).toBe(false)

    const before = state
    face.discard()
    expect(face.hooks.braveSearchCard.getSnapshot()).toBe(before)
  })

  it('clearing a staged field back to its stored text writes nothing', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    acceptWrites(host)
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host, { baseURL: 'https://brave.test' })
    const face = controller.inject()

    face.edit('baseURL', 'https://brave.test')
    expect(face.hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
    face.save()
    expect(host.set).not.toHaveBeenCalled()
  })

  it('reads the credential state for the reference the tab names', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    const state = () => controller.inject().hooks.braveSearchCard.getSnapshot()
    await vi.waitFor(() => { expect(credentials.describe).toHaveBeenCalled() })

    ready(host, { baseURL: 'https://brave.test' })
    await vi.waitFor(() => { expect(state().apiKeyConfigured).toBe(true) })

    expect(state()).toMatchObject({
      baseURL: { text: 'https://brave.test', overridden: false },
      apiKey: { text: '', overridden: false },
    })
  })

  it('writes the staged token through the credentials domain, never the settings section', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(false)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()

    face.edit('apiKey', ' brave-secret ')
    expect(face.hooks.braveSearchCard.getSnapshot().dirty).toBe(true)
    expect(credentials.set).not.toHaveBeenCalled()

    credentials.describe.mockImplementation(() => Promise.resolve({
      ok: true as const,
      value: { BRAVE_API_KEY: { configured: true, writable: true } },
    }))
    face.save()
    await vi.waitFor(() => { expect(credentials.set).toHaveBeenCalledWith('BRAVE_API_KEY', 'brave-secret') })
    expect(host.set).not.toHaveBeenCalled()
    await vi.waitFor(() => {
      expect(face.hooks.braveSearchCard.getSnapshot()).toMatchObject({ dirty: false, apiKeyConfigured: true })
    })
  })

  it('addresses the reference the section names', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(false, 'TEAM_BRAVE_TOKEN')
    new BraveSearchCardController(host.scope, credentials.ctx)
    // The section carries no `apiKeyEnv` in the card's typed view; the wire
    // section may still name one, and the card must address what it reads.
    host.publish({
      status: 'ready', writable: true,
      value: { apiKeyEnv: 'TEAM_BRAVE_TOKEN' } as BraveSearchSettings, base: {}, user: {},
    })
    await vi.waitFor(() => {
      expect(credentials.describe).toHaveBeenCalledWith(['TEAM_BRAVE_TOKEN'])
    })
  })

  it('re-reads when the Host reports the watched reference changed', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(false)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    await vi.waitFor(() => { expect(credentials.describe).toHaveBeenCalled() })
    credentials.describe.mockClear()

    controller.refreshCredential('OTHER_KEY')
    expect(credentials.describe).not.toHaveBeenCalled()

    credentials.describe.mockImplementation(() => Promise.resolve({
      ok: true as const,
      value: { BRAVE_API_KEY: { configured: true, writable: true } },
    }))
    controller.refreshCredential('BRAVE_API_KEY')
    await vi.waitFor(() => {
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().apiKeyConfigured).toBe(true)
    })
  })

  it('blocks a save whose count draft is outside Brave range', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    acceptWrites(host)
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()

    face.edit('count', '21')
    let state = face.hooks.braveSearchCard.getSnapshot()
    expect(state).toMatchObject({ dirty: true, invalid: true, count: { invalid: true } })
    face.save()
    expect(host.set).not.toHaveBeenCalled()

    face.edit('count', '3')
    state = face.hooks.braveSearchCard.getSnapshot()
    expect(state.invalid).toBe(false)
    face.save()
    await vi.waitFor(() => { expect(host.set).toHaveBeenCalledWith('count', 3) })
    expect(face.hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
  })

  it('validates country and language drafts as exact two-letter codes', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    acceptWrites(host)
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()

    face.edit('country', 'usa')
    expect(face.hooks.braveSearchCard.getSnapshot().country.invalid).toBe(true)
    face.edit('country', 'JP')
    face.edit('searchLang', 'EN')
    expect(face.hooks.braveSearchCard.getSnapshot().searchLang.invalid).toBe(true)
    face.edit('searchLang', 'ja')

    face.save()
    await vi.waitFor(() => {
      expect(host.set).toHaveBeenCalledWith('country', 'JP')
      expect(host.set).toHaveBeenCalledWith('searchLang', 'ja')
    })
  })

  it('a rejected save keeps its drafts and reports failure', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const face = controller.inject()

    face.edit('baseURL', 'https://refused.test')
    face.save()
    await vi.waitFor(() => {
      expect(face.hooks.braveSearchCard.getSnapshot()).toMatchObject({ failed: true, dirty: true })
    })
    expect(face.hooks.braveSearchCard.getSnapshot().baseURL.text).toBe('https://refused.test')

    face.discard()
    expect(face.hooks.braveSearchCard.getSnapshot()).toMatchObject({ failed: false, dirty: false })
  })

  it('reset stages the composition value and saving clears the override', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    acceptWrites(host)
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    host.publish({
      status: 'ready', writable: true,
      value: { count: 5 }, base: { count: 9 }, user: { count: 5 },
    })
    const face = controller.inject()
    expect(face.hooks.braveSearchCard.getSnapshot().count.overridden).toBe(true)

    face.resetField('count')
    face.save()
    await vi.waitFor(() => {
      expect(face.hooks.braveSearchCard.getSnapshot().count.overridden).toBe(false)
    })
  })
})

it('an empty credential draft writes nothing and keeps the stored token', () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  ready(host)
  const face = controller.inject()

  face.edit('apiKey', '   ')
  expect(face.hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
  face.save()
  expect(credentials.set).not.toHaveBeenCalled()
})

it('emptying a staged field clears its override', async () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  acceptWrites(host)
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  host.publish({
    status: 'ready', writable: true,
    value: { baseURL: 'https://stored.test' }, base: {}, user: { baseURL: 'https://stored.test' },
  })
  const face = controller.inject()

  face.edit('baseURL', '   ')
  expect(face.hooks.braveSearchCard.getSnapshot().dirty).toBe(true)
  face.save()
  await vi.waitFor(() => {
    expect(host.unset).toHaveBeenCalledWith('baseURL')
    expect(face.hooks.braveSearchCard.getSnapshot().baseURL.overridden).toBe(false)
  })
})

it('clears every code field by emptying it', async () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  acceptWrites(host)
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  host.publish({
    status: 'ready', writable: true,
    value: { country: 'JP', searchLang: 'ja', count: 5 },
    base: {},
    user: { country: 'JP', searchLang: 'ja', count: 5 },
  })
  const face = controller.inject()

  face.edit('country', '')
  face.edit('searchLang', '')
  face.edit('count', '')
  face.save()
  await vi.waitFor(() => {
    expect(host.unset).toHaveBeenCalledWith('country')
    expect(host.unset).toHaveBeenCalledWith('searchLang')
    expect(host.unset).toHaveBeenCalledWith('count')
  })
})

it('a failed save keeps the card open and shows the failure line', async () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  ready(host)
  const actions = controller.inject()
  const cardProps = {
    t,
    useBraveSearchCard: bindSnapshotSelector(actions.hooks.braveSearchCard),
    edit: actions.edit,
    resetField: actions.resetField,
    save: actions.save,
    discard: actions.discard,
  } as unknown as BraveSearchCardProps
  render(<BraveSearchCard {...cardProps} />)
  fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))

  fireEvent.change(input(en.baseURL), { target: { value: 'https://refused.test' } })
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await vi.waitFor(() => { expect(screen.getByText(en.saveFailed)).toBeTruthy() })
  // The collapsed effect never fires while a failure stands.
  expect(screen.getByRole('button', { name: `${en.collapse}: ${en.title}` })).toBeTruthy()
  expect(input(en.baseURL).value).toBe('https://refused.test')
})

it('resets each code control through its badge button', async () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  acceptWrites(host)
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  host.publish({
    status: 'ready', writable: true,
    value: { country: 'JP' }, base: { country: 'DE' }, user: { country: 'JP' },
  })
  const actions = controller.inject()
  const cardProps = {
    t,
    useBraveSearchCard: bindSnapshotSelector(actions.hooks.braveSearchCard),
    edit: actions.edit,
    resetField: actions.resetField,
    save: actions.save,
    discard: actions.discard,
  } as unknown as BraveSearchCardProps
  render(<BraveSearchCard {...cardProps} />)
  fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))

  fireEvent.click(screen.getByText(en.reset))
  expect(input(en.country).value).toBe('DE')
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await vi.waitFor(() => {
    expect(controller.inject().hooks.braveSearchCard.getSnapshot().country.overridden).toBe(false)
  })
})

it('a field this card never declared fails loud', () => {
  const host = stubSettingsScope<BraveSearchSettings>()
  const credentials = credentialsApi(true)
  const controller = new BraveSearchCardController(host.scope, credentials.ctx)
  ready(host)

  expect(() =>{  controller.inject().resetField('nope') }).toThrow('plugin card has no field nope')
})

describe('BraveSearchCard', () => {
  function props(overrides: Partial<BraveSearchSettings> = {}, served = true) {
    const host = stubSettingsScope<BraveSearchSettings>()
    acceptWrites(host)
    const credentials = credentialsApi(true)
    if (!served) {
      credentials.describe.mockImplementation(() => Promise.resolve({
        ok: false as const, error: { code: 'gateway/internal', message: 'no provider', data: {} },
      } as never))
    }
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    if (served) ready(host, overrides)
    const actions = controller.inject()
    const cardProps = {
      t,
      useBraveSearchCard: bindSnapshotSelector(actions.hooks.braveSearchCard),
      edit: actions.edit,
      resetField: actions.resetField,
      save: actions.save,
      discard: actions.discard,
    } as unknown as BraveSearchCardProps
    return { cardProps, controller, credentials }
  }

  it('renders nothing while the namespace is unavailable', () => {
    render(<BraveSearchCard {...props({}, false).cardProps} />)
    expect(screen.queryByText(en.title)).toBeNull()
  })

  it('discloses the controls with their stored values', () => {
    const { cardProps } = props({ baseURL: 'https://brave.test', count: 5 })
    render(<BraveSearchCard {...cardProps} />)
    fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))

    expect(input(en.apiKey).type).toBe('password')
    expect(input(en.baseURL).value).toBe('https://brave.test')
    expect(input(en.count).value).toBe('5')
    expect(screen.getByText(en.apiKeyUnset)).toBeTruthy()
  })

  it('stages typed text and writes it on save', async () => {
    const { cardProps, controller } = props()
    render(<BraveSearchCard {...cardProps} />)
    fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))

    fireEvent.change(input(en.country), { target: { value: 'usa' } })
    expect(screen.getByText(en.countryInvalid)).toBeTruthy()
    fireEvent.change(input(en.country), { target: { value: 'US' } })
    expect(screen.getByText(en.unsaved)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: en.save }))
    await vi.waitFor(() => {
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().country.overridden).toBe(true)
    })
    // The save settles once every write reads back from the Host.
    await vi.waitFor(() => {
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().failed).toBe(false)
    })
  })

  it('edits and resets every staged control', async () => {
    const { cardProps, controller } = props({ baseURL: 'https://stored.test', count: 5, country: 'JP', searchLang: 'ja' })
    render(<BraveSearchCard {...cardProps} />)
    fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))

    fireEvent.change(input(en.apiKey), { target: { value: 'typed-token' } })
    fireEvent.change(input(en.baseURL), { target: { value: 'https://edited.test' } })
    fireEvent.change(input(en.count), { target: { value: '0' } })
    expect(screen.getByText(en.countInvalid)).toBeTruthy()
    fireEvent.change(input(en.count), { target: { value: '12' } })
    fireEvent.change(input(en.searchLang), { target: { value: 'EN' } })
    expect(screen.getByText(en.searchLangInvalid)).toBeTruthy()
    fireEvent.change(input(en.searchLang), { target: { value: 'en' } })

    fireEvent.click(screen.getByRole('button', { name: en.save }))
    await vi.waitFor(() => {
      const state = controller.inject().hooks.braveSearchCard.getSnapshot()
      expect(state.baseURL.text).toBe('https://edited.test')
      expect(state.count.overridden).toBe(true)
    })

    await vi.waitFor(() => {
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
    })
    // The settled save collapsed the card; reopen it before clearing overrides.
    await vi.waitFor(() => {
      fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))
    })
    const resets = screen.getAllByText(en.reset)
    expect(resets.length).toBeGreaterThan(0)
    for (const reset of resets) fireEvent.click(reset)
    fireEvent.click(screen.getByRole('button', { name: en.save }))
    await vi.waitFor(() => {
      expect(controller.inject().hooks.braveSearchCard.getSnapshot().dirty).toBe(false)
    })
  })

  it('renders the read-only notice when the document refuses writes', () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    host.publish({ status: 'ready', writable: false, value: {}, base: {}, user: {} })
    const actions = controller.inject()
    const cardProps = {
      t,
      useBraveSearchCard: bindSnapshotSelector(actions.hooks.braveSearchCard),
      edit: actions.edit,
      resetField: actions.resetField,
      save: actions.save,
      discard: actions.discard,
    } as unknown as BraveSearchCardProps
    render(<BraveSearchCard {...cardProps} />)
    fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))
    expect(screen.getByText(en.readOnly)).toBeTruthy()
    expect(input(en.baseURL).disabled).toBe(true)
  })

  it('shows the configured badge when the Host holds a token', async () => {
    const host = stubSettingsScope<BraveSearchSettings>()
    const credentials = credentialsApi(true)
    const controller = new BraveSearchCardController(host.scope, credentials.ctx)
    ready(host)
    const actions = controller.inject()
    const cardProps = {
      t,
      useBraveSearchCard: bindSnapshotSelector(actions.hooks.braveSearchCard),
      edit: actions.edit,
      resetField: actions.resetField,
      save: actions.save,
      discard: actions.discard,
    } as unknown as BraveSearchCardProps
    render(<BraveSearchCard {...cardProps} />)
    fireEvent.click(screen.getByRole('button', { name: `${en.expand}: ${en.title}` }))
    await vi.waitFor(() => { expect(screen.getByText(en.apiKeySet)).toBeTruthy() })
  })
})
