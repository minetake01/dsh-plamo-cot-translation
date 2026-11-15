/** Mapping from browser locale tags to the language codes PLaMo 3 Translate accepts. */

/** The 53 language codes the model was trained on. */
const SUPPORTED = new Set([
  'ja', 'en', 'ko', 'ar', 'az', 'be', 'bg', 'bn', 'ca', 'ceb', 'de', 'es', 'et', 'eu', 'fa', 'fr',
  'gu', 'he', 'hi', 'hr', 'hu', 'hy', 'id', 'it', 'jv', 'ka', 'kk', 'km', 'lt', 'lv', 'ml', 'mr',
  'ms', 'my', 'ne', 'nl', 'pa', 'pl', 'ru', 'si', 'sk', 'sl', 'sr', 'sw', 'ta', 'te', 'th', 'tl',
  'ur', 'uz', 'vi',
])

/**
 * Resolve a BCP 47 tag to the model's language code.
 * Chinese collapses to the two script tags the model distinguishes; every other
 * tag keeps only its primary subtag, because the model has no regional variants.
 * @param tag - caller or browser supplied language tag.
 * @returns the model's code, or undefined when the language is unsupported.
 */
export function normalizeLanguageTag(tag: string): string | undefined {
  const lower = tag.trim().toLowerCase()
  if (lower === '' || lower === 'auto') return undefined
  if (lower.startsWith('zh-hant') || lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo') return 'zh-hant'
  if (lower.startsWith('zh')) return 'zh-hans'
  const primary = lower.split('-')[0]
  return SUPPORTED.has(primary) ? primary : undefined
}

/** True when the tag names a language this model can produce. */
export function isSupportedLanguage(tag: string): boolean {
  return normalizeLanguageTag(tag) !== undefined
}
