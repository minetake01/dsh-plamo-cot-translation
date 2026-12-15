/** Preferences and limits the browser reads before translating. */
import type {} from '@deepseek-ai/dsh-typert-protocol'
import type { TranslationProvider } from './translator/types.ts'

/** Accepted provider and target-language preferences. */
export interface CotTranslationPreferences {
  /** Explicit provider selection; requests never fall back to another provider. */
  provider: TranslationProvider
  /** BCP 47 language code, or auto to follow the UI language. */
  targetLanguage: string
}

/** Authoritative preferences, eligible routes, and the request limits. */
export interface CotTranslationSnapshot {
  /** Maximum UTF-16 text length accepted by one translation request. */
  maxTextChars: number
  /** Maximum number of translation requests the Host dispatches at once. */
  maxConcurrency: number
  /** Current accepted provider and target-language preferences. */
  preferences: CotTranslationPreferences
  /** Routes currently eligible for translation. */
  availableProviders: readonly TranslationProvider[]
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** The local model or its Session-bound storage failed, without source text or provider response details. */
    'plamoCotTranslation/failed': Record<string, never>
  }
}
