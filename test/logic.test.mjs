import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeLanguageTag, endpointUrl, pfml3Prompt, stripTerminator } from '../test-build/logic.js'

test('PFML3: an auto source language is omitted from the input element', () => {
  assert.equal(
    pfml3Prompt({ text: 'A', targetLanguage: 'en', sourceLanguage: 'auto' }),
    '<|plamo:tag|>dataset<|plamo:msg|>translation<|plamo:tag|>input<|plamo:msg|>A'
      + '<|plamo:tag|>output<|plamo:key|>lang<|plamo:val|>en<|plamo:msg|>',
  )
})

test('PFML3: an explicit source language is tagged on the input element', () => {
  assert.equal(
    pfml3Prompt({ text: 'A', targetLanguage: 'ja', sourceLanguage: 'en-US' }),
    '<|plamo:tag|>dataset<|plamo:msg|>translation<|plamo:tag|>input<|plamo:key|>lang<|plamo:val|>en'
      + '<|plamo:msg|>A<|plamo:tag|>output<|plamo:key|>lang<|plamo:val|>ja<|plamo:msg|>',
  )
})

test('PFML3: the target language ends the prompt with an empty output element', () => {
  const prompt = pfml3Prompt({ text: 'hello', targetLanguage: 'ja-JP', sourceLanguage: 'auto' })
  assert.match(prompt, /<\|plamo:val\|>ja<\|plamo:msg\|>$/)
})

test('PFML3: an unsupported target language fails fast', () => {
  assert.throws(() => pfml3Prompt({ text: 'A', targetLanguage: 'xx', sourceLanguage: 'auto' }),
    /does not support the target language/)
})

test('PFML3: an unsupported explicit source language fails fast', () => {
  assert.throws(() => pfml3Prompt({ text: 'A', targetLanguage: 'ja', sourceLanguage: 'xx' }),
    /does not support the source language/)
})

test('language tags: region subtags collapse to the primary language', () => {
  assert.equal(normalizeLanguageTag('ja-JP'), 'ja')
  assert.equal(normalizeLanguageTag('en-US'), 'en')
  assert.equal(normalizeLanguageTag('fr-CA'), 'fr')
  assert.equal(normalizeLanguageTag('DE'), 'de')
})

test('language tags: Chinese splits by script', () => {
  assert.equal(normalizeLanguageTag('zh-CN'), 'zh-hans')
  assert.equal(normalizeLanguageTag('zh'), 'zh-hans')
  assert.equal(normalizeLanguageTag('zh-TW'), 'zh-hant')
  assert.equal(normalizeLanguageTag('zh-Hant-HK'), 'zh-hant')
})

test('language tags: unknown and empty tags resolve to nothing', () => {
  assert.equal(normalizeLanguageTag('xx-YY'), undefined)
  assert.equal(normalizeLanguageTag('auto'), undefined)
  assert.equal(normalizeLanguageTag('   '), undefined)
})

test('terminator: control tokens and trailing whitespace are removed', () => {
  assert.equal(stripTerminator('translation<|plamo:tag|>'), 'translation')
  assert.equal(stripTerminator('translation<|plamo:bos|>  \n'), 'translation')
  assert.equal(stripTerminator('translation<|plamo:tag|><|plamo:bos|>'), 'translation')
})

test('terminator: leading whitespace is preserved for fragment joining', () => {
  assert.equal(stripTerminator('  indented body'), '  indented body')
})

test('endpoint: trailing slashes are removed from the base URL', () => {
  assert.equal(endpointUrl('http://127.0.0.1:8000/v1/'), 'http://127.0.0.1:8000/v1')
  assert.equal(endpointUrl('https://host.example/v1///'), 'https://host.example/v1')
})

test('endpoint: credentials, fragments, and non-HTTP schemes are refused', () => {
  assert.throws(() => endpointUrl('http://user:secret@127.0.0.1:8000/v1'), /without credentials/)
  assert.throws(() => endpointUrl('http://127.0.0.1:8000/v1#fragment'), /without credentials/)
  assert.throws(() => endpointUrl('ftp://127.0.0.1/v1'), /without credentials/)
  assert.throws(() => endpointUrl('not a url'), /Invalid URL/)
})
