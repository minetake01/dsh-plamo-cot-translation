/** Shared validation for Host configuration and browser preference drafts. */
import type { TranslationProvider } from './translator/types.ts'

export type { CotTranslationPreferences, CotTranslationSnapshot } from './types.ts'

/** Language preference accepted by both Host configuration and browser drafts. */
export const LANGUAGE_PREFERENCE_PATTERN = /^(?:auto|[a-zA-Z]{2,8}(?:-[a-zA-Z0-9]{1,8})*)$/

/** Explicit provider choices accepted by Host configuration and browser drafts. */
export const PROVIDER_PREFERENCES = ['plamo'] as const satisfies readonly TranslationProvider[]

/** Fewest translations dispatched at once; one keeps the historical sequential behavior. */
export const MIN_TRANSLATION_CONCURRENCY = 1

/** Most translations dispatched at once, bounded so the local server stays responsive. */
export const MAX_TRANSLATION_CONCURRENCY = 16

/** Concurrency used when the profile carries no override. */
export const TRANSLATION_CONCURRENCY_DEFAULT = 4
