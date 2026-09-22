/**
 * The search-provider picker: one choice over the providers this deployment
 * composes, so switching where `web_search` goes is a settings save, not an
 * overlay edit and restart.
 */

import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { ChoiceField } from './fields.tsx'
import { PluginConfigForm } from './PluginConfigForm.tsx'
import type { WebSearchProviderCardFace } from './web-search-provider-card-controller.ts'
import type { PluginsSettingsLocaleKey } from './locales.ts'
import css from './WebSearchProviderCard.module.css'

/** Props the renderer binds for the search-provider picker. */
export type WebSearchProviderCardProps =
  PropsRuntime<'plugins.item'>
  & PropsLocale<'settings.plugins'>
  & InjectFace<WebSearchProviderCardFace>

/** Locale copy for known provider ids; unknown ids render verbatim. */
const PROVIDER_NAME_KEYS: Readonly<Record<string, PluginsSettingsLocaleKey>> = {
  'deepseek-official': 'webProviderNameDeepSeek',
  'brave': 'webProviderNameBrave',
  'exa': 'webProviderNameExa',
}

/**
 * Render the search-provider picker.
 * @param props - the view asked for, locale copy, the card snapshot, and its form actions.
 * @returns the one-liner, or the form.
 */
export function WebSearchProviderCard(props: WebSearchProviderCardProps) {
  const { t } = props
  const state = props.useWebSearchProviderCard(snapshot => snapshot)
  if (props.view === 'summary') return t('webProviderDescription')
  const options = [
    { value: '', label: t('webProviderAuto'), disabled: false },
    ...state.providers.map((provider) => {
      const nameKey = PROVIDER_NAME_KEYS[provider.id]
      return {
        value: provider.id,
        label: (nameKey === undefined ? provider.id : t(nameKey))
          + (provider.available ? '' : ` — ${t('webProviderUnavailable')}`),
        disabled: !provider.available,
      }
    }),
  ]
  return (
    <PluginConfigForm
      t={t}
      state={state}
      onSave={props.save}
      onDiscard={props.discard}
    >
      <ChoiceField
        id="plugin-config-web-search-provider"
        label={t('webProviderField')}
        hint={t('webProviderHint')}
        overriddenLabel={t('overridden')}
        resetLabel={t('reset')}
        disabled={!state.writable}
        {...state.searchProvider}
        options={options}
        onEdit={(value) => { props.edit('searchProvider', value) }}
        onReset={() => { props.resetField('searchProvider') }}
      />
      {state.catalogStatus === 'error'
        ? (
          <div className={css.catalogError} role="alert">
            <span>{t('webProviderLoadFailed')}</span>
            <button type="button" disabled={state.saving} onClick={props.retryProviders}>
              {t('webProviderRetry')}
            </button>
          </div>
        )
        : null}
    </PluginConfigForm>
  )
}
