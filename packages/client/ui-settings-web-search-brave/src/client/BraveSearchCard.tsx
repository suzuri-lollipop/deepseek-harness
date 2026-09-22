/**
 * The Brave Search API provider's card: its endpoint, default result count,
 * country and language codes, and the subscription token — which is written
 * through the credentials domain, never into the settings section, so the
 * literal never rides a response.
 */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
// Type-only: pulls the `settings.plugin.item` SlotMap merge declared by the
// plugin configuration section; the renderer dispatches this card there.
import type {} from '@deepseek-ai/dsh-client-ui-settings-plugins/client'
import { BraveSearchCardForm } from './brave-search-card-form.tsx'
import type { BraveSearchCardFace } from './brave-search-card-controller.ts'

/** Props the renderer binds for the Brave search card. */
export type BraveSearchCardProps =
  PropsRuntime<'settings.plugin.item'>
  & PropsLocale<'settings.webSearchBrave'>
  & InjectFace<BraveSearchCardFace>

/**
 * Render the Brave search card.
 * @param props - locale copy, the card snapshot, and its form actions.
 * @returns the card.
 */
export function BraveSearchCard(props: BraveSearchCardProps) {
  const state = props.useBraveSearchCard(snapshot => snapshot)
  return (
    <BraveSearchCardForm
      t={props.t}
      state={state}
      onSave={props.save}
      onDiscard={props.discard}
      onEdit={(field, text) => { props.edit(field, text) }}
      onResetField={(field) => { props.resetField(field) }}
    />
  )
}
