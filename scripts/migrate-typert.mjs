/**
 * One-time migration of the generated Typert artifacts to this fork's single provider.
 *
 * The upstream artifacts are produced by @deepseek-ai/dsh-typert-generator from the Host
 * face model; they encode the provider enum we narrowed to `plamo` and the wire namespace
 * the built-in plugin also registers. Both must be unique so this bundle can be enabled
 * beside the built-in cot-translation plugin. Re-run this only after copying fresh
 * artifacts from a newer Harness release. Idempotent.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const UNION = 'z.union([z.literal("google"), z.literal("bing"), z.literal("deepseek-account"), z.literal("deepseek-official")])'
const ENUM = '"enum":["google","bing","deepseek-account","deepseek-official"]'
const DROPPED = new Set(['AnonymousTranslationProvider', 'PaidTranslationProvider', 'TranslationProvider'])

function rewriteTypesArray(text) {
  const marker = '"types": ['
  const start = text.indexOf(marker)
  if (start < 0) return text
  const arrayStart = start + marker.length - 1
  let depth = 0
  let end = -1
  for (let index = arrayStart; index < text.length; index += 1) {
    if (text[index] === '[') depth += 1
    else if (text[index] === ']') {
      depth -= 1
      if (depth === 0) { end = index; break }
    }
  }
  if (end < 0) throw new Error('unterminated types array')
  const types = JSON.parse(text.slice(arrayStart, end + 1))
  const kept = types
    .filter(entry => !DROPPED.has(entry.name))
    .concat([{ name: 'TranslationProvider', declaration: "export type TranslationProvider = 'plamo';" }])
    .sort((left, right) => left.name.localeCompare(right.name))
  const rendered = JSON.stringify(kept, null, 2).replace(/\n/g, '\n    ')
  return text.slice(0, arrayStart) + rendered + text.slice(end + 1)
}

for (const file of ['src/typert/typert.host.js', 'src/typert/typert.remote-client.js']) {
  const before = readFileSync(file, 'utf8')
  let after = before.split(UNION).join('z.literal("plamo")')
  after = after.split(ENUM).join('"enum":["plamo"]')
  after = after.split('@deepseek-ai/dsh-experimental-client-ui-cot-translation').join('@local/dsh-plamo-cot-translation')
  after = after.split('@deepseek-ai/dsh-experimental-translator/types').join('@local/dsh-plamo-cot-translation/translator/types')
  after = after.split('_deepseek_ai_dsh_experimental_client_ui_cot_translation_').join('_local_dsh_plamo_cot_translation_')
  after = after.split('cotTranslation').join('plamoCotTranslation')
  after = rewriteTypesArray(after)
  writeFileSync(file, after)
  console.log(`${file}: ${before === after ? 'unchanged' : 'patched'}`)
}
