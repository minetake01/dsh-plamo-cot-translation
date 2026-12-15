/** Translation controls for one expanded reasoning body. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LocaleSnapshot } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type { HostObservable, InjectFace, PropsLocale, PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { CotTranslationPreferences } from '../preferences.ts'
import { ReasoningTranslation, type TranslateText, type TranslationState } from './translation.ts'
import { NS } from './locales.ts'
import { stylesheet, sx } from './styles.ts'

/** Registry-side values and callbacks bound for the reasoning contribution. */
export interface TranslationBodyInjected {
  hooks: {
    preferences: HostObservable<CotTranslationPreferences>
    translationLocale: HostObservable<LocaleSnapshot>
    translationLimit: HostObservable<number>
    translationConcurrency: HostObservable<number>
  }
  translate: TranslateText
}

export type TranslationBodyProps = PropsRuntime<'conversation.chat.reasoning.body'>
  & PropsRenderFactories & PropsLocale<typeof NS> & InjectFace<TranslationBodyInjected>

/**
 * Render translated reasoning, retaining the complete original until a failed request is retried.
 * @param props - display-ready reasoning, translation preferences, and cancellation-aware callback.
 * @returns compact Markdown and translation status with a retry action on failure.
 */
export function TranslationBody(props: TranslationBodyProps) {
  const { text, running, translate, t, renderFactorySlot } = props
  const preferences = props.usePreferences(value => value)
  const locale = props.useTranslationLocale(value => value.active)
  const maxTextChars = props.useTranslationLimit(value => value)
  const concurrency = props.useTranslationConcurrency(value => value)
  const targetLanguage = preferences.targetLanguage === 'auto' ? locale : preferences.targetLanguage
  const [state, setState] = useState<TranslationState>({ text, pending: false, failed: false })
  const [original, setOriginal] = useState(false)
  const translation = useRef<ReasoningTranslation>()
  const concurrencyRef = useRef(concurrency)
  useEffect(() => {
    concurrencyRef.current = concurrency
    translation.current?.setConcurrency(concurrency)
  }, [concurrency])
  useEffect(() => {
    const controller = new ReasoningTranslation({ provider: preferences.provider, targetLanguage }, maxTextChars, concurrencyRef.current, translate, setState)
    translation.current = controller
    return () => { controller.dispose(); translation.current = undefined }
  }, [preferences.provider, targetLanguage, maxTextChars, translate])
  useEffect(() => { translation.current?.update(text, running) },
    [text, running, preferences.provider, targetLanguage, maxTextChars, translate])
  const labels = useMemo(() => ({ code: { copyLabel: t('copy'), copiedLabel: t('copied'),
    toolbarLabels: { codeLabel: t('codeTitle'), wrapLabel: t('wrap'), unwrapLabel: t('unwrap') } }, footnotes: t('footnotes') }), [t])
  const showOriginal = original || state.failed
  const actionLabel = t(showOriginal ? 'translation' : 'original')
  return <div data-cot-translation="true" data-translation-state={state.failed ? 'failed' : state.pending ? 'pending' : 'ready'}
    data-translation-view={showOriginal ? 'original' : 'translated'}>
    <style>{stylesheet}</style>
    <div className={sx.toolbar}>
      <button type="button" className={sx.action} disabled={state.failed}
        onClick={() => { setOriginal(!showOriginal) }}>{actionLabel}</button>
      {state.pending && <span role="status" aria-label={t('translating')} className={sx.spinner} />}
      {state.failed && <><span className={sx.failure} role="status">{t('failed')}</span>
        <button type="button" className={sx.action} onClick={() => { translation.current?.retry() }}>{t('retry')}</button></>}
    </div>
    {renderFactorySlot('conversation.chat.reasoning.content', { text: showOriginal ? text : state.text, running, labels })}
  </div>
}
