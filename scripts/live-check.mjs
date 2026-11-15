/**
 * Send the prompt this plugin actually builds to the running server.
 * Requires the inference server (scripts/start.sh) and a prior `npm run build`.
 *
 *   node scripts/live-check.mjs
 *   PLAMO_ENDPOINT=http://127.0.0.1:8001/v1 node scripts/live-check.mjs
 */
import { pfml3Prompt, stripTerminator } from '../test-build/logic.js'

const endpoint = process.env.PLAMO_ENDPOINT ?? 'http://127.0.0.1:8000/v1'
const model = process.env.PLAMO_MODEL ?? 'plamo-3-translate'

const samples = [
  {
    label: 'en -> ja (typical reasoning fragment)',
    spec: {
      text: 'The failing test only reproduces when the cache directory is read-only, so the CI image needs a writable mount.',
      targetLanguage: 'ja',
      sourceLanguage: 'auto',
    },
  },
  {
    label: 'ja -> en',
    spec: {
      text: 'キャッシュディレクトリが読み取り専用のときだけテストが落ちる。',
      targetLanguage: 'en',
      sourceLanguage: 'auto',
    },
  },
  {
    label: 'en -> zh-CN (locale tag normalization)',
    spec: { text: 'The deployment finished without errors.', targetLanguage: 'zh-CN', sourceLanguage: 'auto' },
  },
  {
    label: 'en-US -> ja-JP (region subtags)',
    spec: { text: 'The deployment finished without errors.', targetLanguage: 'ja-JP', sourceLanguage: 'en-US' },
  },
]

let failures = 0
for (const { label, spec } of samples) {
  const prompt = pfml3Prompt(spec)
  const started = Date.now()
  let text = ''
  try {
    const response = await fetch(`${endpoint}/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, prompt, temperature: 0, max_tokens: 512,
        stop: ['<|plamo:tag|>', '<|plamo:bos|>'], add_special_tokens: true,
      }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const body = await response.json()
    text = stripTerminator(body.choices?.[0]?.text ?? '')
    if (text.trim() === '') throw new Error('empty translation')
  } catch (error) {
    failures += 1
    console.log(`FAIL ${label}: ${error.message}`)
    continue
  }
  console.log(`ok   ${label}: ${Date.now() - started}ms `)
  console.log(`     prompt lang=${spec.targetLanguage} -> ${JSON.stringify(text)}`)
}

if (failures > 0) {
  console.error(`\n${failures} sample(s) failed against ${endpoint}`)
  process.exit(1)
}
console.log(`\nall ${samples.length} samples translated by ${model} at ${endpoint}`)
