/**
 * The search-provider picker over the seam's `web` settings namespace.
 *
 * The card edits only the selection; which providers exist at all is a Host
 * fact, read once from the seam's Remote inventory and re-read on demand —
 * availability changes when the deployment composes a provider, not when this
 * card saves. Choosing "auto" clears the field so the composition layer's pin
 * decides again.
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
// Type-only: pulls the ctx.remote merge plus the inventory row type into this program.
import type { WebProviderSummary } from '@deepseek-ai/dsh-api-remotes/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
import type { SettingsScope } from '@deepseek-ai/dsh-client-ui-settings/client'
import { CardForm, textField, type CardActions, type CardFieldState, type CardShell } from './card-form.ts'

/**
 * Namespace of the web seam's provider selection. Spelled here rather than
 * imported: a client package must not depend on a Host package.
 */
export const WEB_PROVIDER_NS = 'web'

/** Settings fields this card edits. */
export interface WebProviderSettings {
  /** Pinned search provider id; absent means the composition layer decides. */
  searchProvider?: string
  /** Pinned fetch provider id; read by the seam, never edited here. */
  fetchProvider?: string
}

/** One selectable row: a registered provider, or a stored id no longer registered. */
export interface WebProviderOption {
  /** Provider id written to the section. */
  id: string
  /** Whether the Host reports the provider usable right now. */
  available: boolean
}

/** What the search-provider picker renders. */
export interface WebSearchProviderCardState extends CardShell {
  /** The staged selection. */
  searchProvider: CardFieldState
  /** Selectable providers, in Host registration order, plus any lost stored id. */
  providers: readonly WebProviderOption[]
  /** Provider-inventory request state. */
  catalogStatus: 'loading' | 'ready' | 'error'
}

/** The registration-side face the picker's slot entry injects. */
export interface WebSearchProviderCardFace extends CardActions {
  hooks: {
    /** Card snapshot bound by the renderer as useWebSearchProviderCard. */
    webSearchProviderCard: SnapshotStore<WebSearchProviderCardState>
  }
  /** Retry the provider inventory. */
  retryProviders: () => void
}

/** Bridges the `web` scope and the seam's provider inventory onto the card. */
export class WebSearchProviderCardController {
  private readonly form: CardForm<WebProviderSettings>
  private readonly store: SnapshotStore<WebSearchProviderCardState>
  private inventory: readonly WebProviderSummary[] = []
  private catalogStatus: WebSearchProviderCardState['catalogStatus'] = 'loading'
  private catalogGeneration = 0

  /**
   * @param scope - the bound settings scope for the `web` namespace.
   * @param ctx - the card plugin's context, whose `remote.web` namespace answers
   * which search providers the Host composes.
   */
  constructor(
    scope: SettingsScope<WebProviderSettings>,
    private readonly ctx: ClientContext,
  ) {
    this.form = new CardForm(scope, [textField('searchProvider')])
    this.store = this.form.bind(() => this.projection())
    void this.loadInventory()
  }

  /**
   * Drop the Host's answer and re-read the inventory.
   *
   * The answer describes one Host process; after a reconnect the previous
   * provider set may no longer exist, and a composition change lands with the
   * plugin reload that only a fresh read observes.
   */
  refresh(): void {
    this.catalogGeneration += 1
    this.catalogStatus = 'loading'
    this.store.set(this.projection())
    void this.loadInventory()
  }

  /**
   * Build the face the picker's slot registration injects.
   * @returns the card's snapshot and its form actions.
   */
  inject(): WebSearchProviderCardFace {
    return {
      hooks: { webSearchProviderCard: this.store },
      ...this.form.actions(),
      retryProviders: () => { this.refresh() },
    }
  }

  private async loadInventory(): Promise<void> {
    const generation = this.catalogGeneration
    this.catalogStatus = 'loading'
    this.store.set(this.projection())
    const response = await this.ctx.remote.web.providers()
    if (generation !== this.catalogGeneration) return
    if (response.ok) {
      this.inventory = response.value.search
      this.catalogStatus = 'ready'
    } else {
      this.catalogStatus = 'error'
    }
    this.store.set(this.projection())
  }

  private projection(): WebSearchProviderCardState {
    const options: WebProviderOption[] = this.inventory
      .map(row => ({ id: row.id, available: row.available }))
    const selected = this.form.field('searchProvider').text
    // A stored id the Host no longer registers stays visible and unwell: the
    // seam fails loudly on it, and hiding the row would hide the fault.
    if (selected !== '' && !options.some(option => option.id === selected)) {
      options.push({ id: selected, available: false })
    }
    return {
      ...this.form.shell(),
      searchProvider: this.form.field('searchProvider'),
      providers: options,
      catalogStatus: this.catalogStatus,
    }
  }
}
