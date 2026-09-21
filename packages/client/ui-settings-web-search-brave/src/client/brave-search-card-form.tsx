/**
 * The card's own chrome: the shared plugin-card shell (header, disclosure,
 * save/discard footer) and its staged field controls. A feature plugin cannot
 * import another plugin's components, so this package carries its copy of the
 * chrome it renders; the state and action types stay the tab package's.
 */

import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { IconChevronDownOutline14, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
// Type-only: the card state shape published by the injected face.
import type { BraveSearchCardState } from './brave-search-card-controller.ts'

import type { BraveSearchLocaleKey } from './locales.ts'
import css from './PluginCard.module.css'
import fields from './fields.module.css'

/** Translate over this card's dictionary. */
export type BraveSearchTranslate = (key: BraveSearchLocaleKey) => string

/** Props every field control needs regardless of its value type. */
interface FieldProps {
  /** Stable id associating the label with its control. */
  id: string
  /** Visible label. */
  label: string
  /** One-line explanation rendered under the control. */
  hint: string
  /** Draft text this control renders. */
  text: string
  /** True when saving would leave a user-layer entry for this field. */
  overridden: boolean
  /** True when the draft is not a value this field accepts. */
  invalid: boolean
  /** Copy for the overridden badge. */
  overriddenLabel: string
  /** Copy for the reset control. */
  resetLabel: string
  /** Copy shown in place of the hint while the draft is invalid. */
  invalidLabel: string
  /** Disables every control (read-only document). */
  disabled: boolean
  /** Stage draft text. */
  onEdit: (text: string) => void
  /** Stage a clear so the field re-inherits the composition layer. */
  onReset: () => void
}

/* jscpd:ignore-start -- cross-plugin imports are forbidden, so this package renders its own card chrome */
/**
 * A staged value field. `numeric` only hints the keypad: which drafts a field
 * accepts is decided by its spec, so the control never silently rewrites what
 * the user typed.
 * @param props - the field's copy, its staged state, and its edit callbacks.
 * @returns the labelled control.
 */
function ValueField(props: FieldProps & {
  /** Hints a numeric keypad without narrowing what the control accepts. */
  numeric?: boolean
  /** Placeholder shown while the draft is empty. */
  placeholder?: string
}) {
  return (
    <div className={fields.field}>
      <div className={fields.head}>
        <label className={fields.label} htmlFor={props.id}>{props.label}</label>
        {props.overridden
          ? (
            <span className={fields.badges}>
              <Tag tone="neutral">{props.overriddenLabel}</Tag>
              <button
                type="button"
                className={fields.reset}
                disabled={props.disabled}
                onClick={props.onReset}
              >
                {props.resetLabel}
              </button>
            </span>
          )
          : null}
      </div>
      <input
        id={props.id}
        className={props.invalid ? fields.inputInvalid : fields.input}
        type="text"
        {...props.numeric === true ? { inputMode: 'numeric' as const } : {}}
        {...props.invalid ? { 'aria-invalid': true } : {}}
        value={props.text}
        placeholder={props.placeholder ?? ''}
        disabled={props.disabled}
        onChange={(event) => { props.onEdit(event.target.value) }}
      />
      <p className={props.invalid ? fields.invalid : fields.hint}>
        {props.invalid ? props.invalidLabel : props.hint}
      </p>
    </div>
  )
}

/**
 * A write-only credential control. The value never rides a response, so the
 * control reports only whether one is configured and starts blank; a blank
 * draft writes nothing, which keeps the stored key rather than clearing it.
 * @param props - the field's copy, its staged text, and the configured state.
 * @returns the labelled control.
 */
function SecretField(props: Pick<FieldProps, 'id' | 'label' | 'hint' | 'text' | 'disabled' | 'onEdit'> & {
  /** Whether the Host reports a configured credential for this reference. */
  configured: boolean
  /** Copy describing the configured state. */
  stateLabel: string
}) {
  return (
    <div className={fields.field}>
      <div className={fields.head}>
        <label className={fields.label} htmlFor={props.id}>{props.label}</label>
        <span className={fields.badges}>
          <Tag tone={props.configured ? 'neutral' : 'quiet'}>{props.stateLabel}</Tag>
        </span>
      </div>
      <input
        id={props.id}
        className={fields.input}
        type="password"
        autoComplete="off"
        value={props.text}
        disabled={props.disabled}
        onChange={(event) => { props.onEdit(event.target.value) }}
      />
      <p className={fields.hint}>{props.hint}</p>
    </div>
  )
}

/* jscpd:ignore-end */
/** What the card form reads to render itself. */
export interface BraveSearchCardFormProps {
  /** Translate over this card's dictionary. */
  t: BraveSearchTranslate
  /** The card's form state: availability, writability, and every staged control. */
  state: BraveSearchCardState
  /** Write every staged edit. */
  onSave: () => void
  /** Drop every staged edit. */
  onDiscard: () => void
  /** Stage draft text for one field. */
  onEdit: (field: string, text: string) => void
  /** Stage a clear for one field. */
  onResetField: (field: string) => void
}

/* jscpd:ignore-start -- see the fields note above; the card shell is likewise this package's own copy */
/**
 * Render one plugin card: a header naming the plugin and disclosing its
 * controls in place, with the save that writes them. Disclosure is
 * card-local state; staged edits outlive collapsing, so the header marks a
 * card holding unsaved edits. A card renders nothing while its namespace is
 * unavailable.
 * @param props - the card's copy, form state, and actions.
 * @returns the card, or nothing when the namespace is unavailable.
 */
export function BraveSearchCardForm(props: BraveSearchCardFormProps) {
  const { t, state } = props
  const [open, setOpen] = useState(false)
  const saveStarted = useRef(false)
  // Collapse only after Host-confirmed settlement; a rejected write keeps its
  // diagnostics and retained drafts visible for correction.
  useEffect(() => {
    if (state.saving) {
      saveStarted.current = true
      return
    }
    if (!saveStarted.current) return
    saveStarted.current = false
    if (!state.dirty && !state.failed) setOpen(false)
  }, [state.dirty, state.failed, state.saving])
  if (!state.available) return null
  const title = t('title')
  const blocked = !state.dirty || state.invalid || state.saving
  const fieldCopy = {
    overriddenLabel: t('overridden'),
    resetLabel: t('reset'),
  }
  return (
    <li className={clsx(css.card, open && css.cardOpen)}>
      <button
        type="button"
        className={css.header}
        aria-expanded={open}
        aria-label={`${t(open ? 'collapse' : 'expand')}: ${title}`}
        onClick={() => { setOpen(!open) }}
      >
        <span className={css.headText}>
          <span className={css.name}>{title}</span>
          <span className={css.description}>{t('description')}</span>
        </span>
        {state.dirty ? <Tag tone="neutral" className={css.pending}>{t('unsaved')}</Tag> : null}
        <IconChevronDownOutline14 className={clsx(css.chevron, open && css.chevronOpen)} />
      </button>
      {open
        ? (
          <div className={css.body}>
            {!state.writable ? <p className={css.readOnly} role="status">{t('readOnly')}</p> : null}
            <SecretField
              id="plugin-config-web-search-brave-key"
              label={t('apiKey')}
              hint={t('apiKeyHint')}
              // The credentials domain accepts a token even when the settings
              // document itself is read-only; they are separate stores with
              // separate refusals. Its own writability is what disables this
              // control — a token sourced from the process environment cannot
              // be written from here.
              disabled={!state.apiKeyWritable}
              text={state.apiKey.text}
              configured={state.apiKeyConfigured}
              stateLabel={state.apiKeyConfigured ? t('apiKeySet') : t('apiKeyUnset')}
              onEdit={(text) => { props.onEdit('apiKey', text) }}
            />
            <ValueField
              id="plugin-config-web-search-brave-endpoint"
              label={t('baseURL')}
              hint={t('baseURLHint')}
              invalidLabel={t('baseURLHint')}
              disabled={!state.writable}
              {...fieldCopy}
              {...state.baseURL}
              onEdit={(text) => { props.onEdit('baseURL', text) }}
              onReset={() => { props.onResetField('baseURL') }}
            />
            <ValueField
              id="plugin-config-web-search-brave-count"
              label={t('count')}
              hint={t('countHint')}
              invalidLabel={t('countInvalid')}
              numeric
              disabled={!state.writable}
              {...fieldCopy}
              {...state.count}
              onEdit={(text) => { props.onEdit('count', text) }}
              onReset={() => { props.onResetField('count') }}
            />
            <ValueField
              id="plugin-config-web-search-brave-country"
              label={t('country')}
              hint={t('countryHint')}
              invalidLabel={t('countryInvalid')}
              placeholder={t('countryPlaceholder')}
              disabled={!state.writable}
              {...fieldCopy}
              {...state.country}
              onEdit={(text) => { props.onEdit('country', text) }}
              onReset={() => { props.onResetField('country') }}
            />
            <ValueField
              id="plugin-config-web-search-brave-lang"
              label={t('searchLang')}
              hint={t('searchLangHint')}
              invalidLabel={t('searchLangInvalid')}
              placeholder={t('searchLangPlaceholder')}
              disabled={!state.writable}
              {...fieldCopy}
              {...state.searchLang}
              onEdit={(text) => { props.onEdit('searchLang', text) }}
              onReset={() => { props.onResetField('searchLang') }}
            />
            <div className={css.footer}>
              {state.failed ? <p className={css.failed} role="status">{t('saveFailed')}</p> : null}
              <button
                type="button"
                className={css.discard}
                disabled={!state.dirty || state.saving}
                onClick={props.onDiscard}
              >
                {t('discard')}
              </button>
              <button
                type="button"
                className={css.save}
                disabled={blocked}
                onClick={props.onSave}
              >
                {t(state.saving ? 'saving' : 'save')}
              </button>
            </div>
          </div>
        )
        : null}
    </li>
  )
}
/* jscpd:ignore-end */
