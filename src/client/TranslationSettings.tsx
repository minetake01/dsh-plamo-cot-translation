/** Connection and language settings rendered on the bundle's Plugins page. */
import { useId } from 'react'
import type { HostObservable, InjectFace, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { TranslationProvider } from '../translator/types.ts'
import { MAX_TRANSLATION_CONCURRENCY, MIN_TRANSLATION_CONCURRENCY } from '../preferences.ts'
import type { SectionName, SectionState } from './settings.ts'
import { NS } from './locales.ts'
import { stylesheet, sx } from './styles.ts'

/** Registry-side values and callbacks bound for the settings page. */
export interface TranslationSettingsInjected {
  hooks: {
    connection: HostObservable<SectionState>
    language: HostObservable<SectionState>
    availableProviders: HostObservable<readonly TranslationProvider[]>
  }
  /** Stage one control value in its section. */
  edit: (section: SectionName, key: string, draft: string | boolean) => void
  /** Clear one field's override, restoring the inherited value. */
  reset: (section: SectionName, key: string) => Promise<void>
  /** Write staged edits in both sections. */
  save: () => Promise<void>
}

export type TranslationSettingsProps = PropsLocale<typeof NS> & InjectFace<TranslationSettingsInjected>

/** The profile override marker and its restore action beside one field. */
function FieldReset(props: {
  label: (key: 'overridden' | 'reset') => string
  overridden: boolean
  disabled: boolean
  onReset: () => void
}) {
  if (!props.overridden) return null
  return <span className={sx.settingsOverride}>
    <span>{props.label('overridden')}</span>
    <button type="button" className={sx.resetButton} disabled={props.disabled}
      onClick={props.onReset}>{props.label('reset')}</button>
  </span>
}

/**
 * Edit the local server connection and the default destination language.
 * @param props - staged fields, accepted values, and save/reset actions.
 * @returns two grouped forms sharing one save control.
 */
export function TranslationSettings(props: TranslationSettingsProps) {
  const { t } = props
  const endpointId = useId(), modelId = useId(), specialId = useId(), languageId = useId(), concurrencyId = useId()
  const connection = props.useConnection(value => value)
  const language = props.useLanguage(value => value)
  const availableProviders = props.useAvailableProviders(value => value)
  const connectionReady = connection.status === 'ready' && connection.writable
  const languageReady = language.status === 'ready' && language.writable
  const saving = connection.saving || language.saving
  const failed = connection.failed || language.failed
  const dirty = connection.dirty || language.dirty
  const invalid = connection.invalid || language.invalid
  const readOnly = connection.status === 'ready' && language.status === 'ready'
    && (!connection.writable || !language.writable)
  const endpoint = connection.fields.plamoEndpoint
  const model = connection.fields.plamoModel
  const special = connection.fields.plamoAddSpecialTokens
  const concurrency = connection.fields.translationConcurrency
  const targetLanguage = language.fields.targetLanguage
  return <form className={sx.settings} aria-busy={saving || undefined}
    onSubmit={(event) => { event.preventDefault(); void props.save() }}>
    <style>{stylesheet}</style>
    <fieldset className={sx.settingsGroup}>
      <legend className={sx.settingsGroupTitle}>{t('connection')}</legend>
      <p className={sx.notice}>{t('localNotice')}</p>
      <div className={sx.settingsField}>
        <label className={sx.settingsLabel} htmlFor={endpointId}>{t('endpoint')}</label>
        <input id={endpointId} type="text" value={String(endpoint.draft)} spellCheck={false} autoComplete="off"
          disabled={!connectionReady || saving} aria-invalid={endpoint.invalid || undefined}
          onChange={(event) => { props.edit('connection', 'plamoEndpoint', event.target.value) }} />
        <small className={sx.settingsHint}>{t('endpointHint')}</small>
        {endpoint.invalid && <small role="status" className={sx.failure}>{t('invalidEndpoint')}</small>}
        <FieldReset label={t} overridden={endpoint.overridden} disabled={!connectionReady || saving}
          onReset={() => { void props.reset('connection', 'plamoEndpoint') }} />
      </div>
      <div className={sx.settingsField}>
        <label className={sx.settingsLabel} htmlFor={modelId}>{t('model')}</label>
        <input id={modelId} type="text" value={String(model.draft)} spellCheck={false} autoComplete="off"
          disabled={!connectionReady || saving} aria-invalid={model.invalid || undefined}
          onChange={(event) => { props.edit('connection', 'plamoModel', event.target.value) }} />
        <small className={sx.settingsHint}>{t('modelHint')}</small>
        {model.invalid && <small role="status" className={sx.failure}>{t('invalidModel')}</small>}
        <FieldReset label={t} overridden={model.overridden} disabled={!connectionReady || saving}
          onReset={() => { void props.reset('connection', 'plamoModel') }} />
      </div>
      <div>
        <label className={sx.settingsToggle} htmlFor={specialId}>
          <input id={specialId} type="checkbox" checked={special.draft === true} disabled={!connectionReady || saving}
            onChange={(event) => { props.edit('connection', 'plamoAddSpecialTokens', event.target.checked) }} />
          <span>{t('addSpecialTokens')}</span>
        </label>
        <small className={sx.settingsHint}>{t('addSpecialTokensHint')}</small>
      </div>
      {availableProviders.length === 0 && <p role="status" className={sx.notice}>{t('providerUnavailable')}</p>}
      {connection.status === 'unavailable' && <p role="status" className={sx.notice}>{t('unavailable')}</p>}
    </fieldset>
    <fieldset className={sx.settingsGroup}>
      <legend className={sx.settingsGroupTitle}>{t('parallelism')}</legend>
      <div className={sx.settingsField}>
        <label className={sx.settingsLabel} htmlFor={concurrencyId}>{t('concurrency')}</label>
        <input id={concurrencyId} type="number" inputMode="numeric" min={MIN_TRANSLATION_CONCURRENCY}
          max={MAX_TRANSLATION_CONCURRENCY} step={1} value={String(concurrency.draft)}
          disabled={!connectionReady || saving} aria-invalid={concurrency.invalid || undefined}
          onChange={(event) => { props.edit('connection', 'translationConcurrency', event.target.value) }} />
        <small className={sx.settingsHint}>{t('concurrencyHint')}</small>
        {concurrency.invalid && <small role="status" className={sx.failure}>{t('invalidConcurrency')}</small>}
        <FieldReset label={t} overridden={concurrency.overridden} disabled={!connectionReady || saving}
          onReset={() => { void props.reset('connection', 'translationConcurrency') }} />
      </div>
    </fieldset>
    <fieldset className={sx.settingsGroup}>
      <legend className={sx.settingsGroupTitle}>{t('defaults')}</legend>
      <div className={sx.settingsField}>
        <span className={sx.settingsLabel}>{t('provider')}</span>
        <span>{t('plamo')}</span>
      </div>
      <div className={sx.settingsField}>
        <label className={sx.settingsLabel} htmlFor={languageId}>{t('targetLanguage')}</label>
        <input id={languageId} type="text" value={String(targetLanguage.draft)} spellCheck={false} autoComplete="off"
          disabled={!languageReady || saving} aria-invalid={targetLanguage.invalid || undefined}
          onChange={(event) => { props.edit('language', 'targetLanguage', event.target.value) }} />
        <small className={sx.settingsHint}>{t('targetLanguageHint')}</small>
        {targetLanguage.invalid && <small role="status" className={sx.failure}>{t('invalidLanguage')}</small>}
        <FieldReset label={t} overridden={targetLanguage.overridden} disabled={!languageReady || saving}
          onReset={() => { void props.reset('language', 'targetLanguage') }} />
      </div>
      {language.status === 'unavailable' && <p role="status" className={sx.notice}>{t('unavailable')}</p>}
    </fieldset>
    <div className={sx.settingsActions}>
      <button type="submit" className={sx.primaryButton}
        disabled={saving || invalid || !dirty || !(connectionReady || languageReady)}>
        {saving ? t('saving') : t('save')}
      </button>
      {failed && <span role="status" className={sx.failure}>{t('saveFailed')}</span>}
      {readOnly && <span role="status" className={sx.notice}>{t('readOnly')}</span>}
    </div>
  </form>
}
