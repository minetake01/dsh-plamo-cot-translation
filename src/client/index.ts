/** Browser entry for translation of expanded reasoning by the local model. */
import type { Context } from '@deepseek-ai/cordis'
import remote from '../typert/typert.remote-client.js'
import { mountTranslation } from './mount.ts'

export { inject } from './mount.ts'
export type { CotTranslationPreferences } from '../preferences.ts'
export type { CotTranslationKey } from './locales.ts'
export type { TranslationBodyInjected, TranslationBodyProps } from './TranslationBody.tsx'
export type { TranslationSettingsInjected, TranslationSettingsProps } from './TranslationSettings.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap { plamoCotTranslation: import('./locales.ts').CotTranslationKey }
}

/**
 * Mount the reasoning presentation, the bundle settings page, and their Remote methods.
 * @param ctx - browser plugin context.
 * @returns disposer joining UI and Remote withdrawal.
 */
export async function apply(ctx: Context): Promise<() => Promise<void>> { return await mountTranslation(ctx, remote) }
