/**
 * Render the built client component in jsdom and drive the real translation flow:
 * the effect must request each completed paragraph and publish the translated text.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createClientContext } from './client-context.mjs'
import { loadClientModule } from './load-client.mjs'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://127.0.0.1/' })
for (const key of ['window', 'document', 'HTMLElement', 'Node', 'Element', 'Event', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  try {
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
  } catch { /* some globals are getter-only */ }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const React = await import('react')
const { createRoot } = await import('react-dom/client')
const act = React.act
const clientModule = loadClientModule()

const labels = {
  original: '原文を表示', translation: '翻訳を表示', retry: '再試行',
  failed: '翻訳に失敗しました。原文を表示しています。', translating: '推論を翻訳中',
  copy: 'コピー', copied: 'コピー済み', codeTitle: 'コードブロック',
  wrap: '折り返し', unwrap: '折り返しを解除', footnotes: '脚注',
}

test('reasoning body: completed paragraphs are translated and rendered', async () => {
  const requested = []
  const translated = new Map([
    ['First paragraph.', '最初の段落。'],
    ['Second paragraph.', '2 番目の段落。'],
  ])
  const { ctx, registered } = createClientContext()
  await clientModule.apply(ctx)
  const component = registered.find(entry => entry.options.name === 'conversation.chat.reasoning.body')?.component
  assert.equal(typeof component, 'function')

  const props = {
    text: 'First paragraph.\n\nSecond paragraph.',
    running: false,
    t: key => labels[key] ?? key,
    renderFactorySlot: (name, slotProps) => React.createElement('div', { 'data-slot': name }, slotProps.text),
    usePreferences: selector => selector({ provider: 'plamo', targetLanguage: 'ja' }),
    useTranslationLocale: selector => selector({ active: 'ja' }),
    useTranslationLimit: selector => selector(4000),
    useTranslationConcurrency: selector => selector(4),
    translate: async (request) => {
      requested.push(request)
      return translated.get(request.text) ?? `未訳:${request.text}`
    },
  }

  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => { root.render(React.createElement(component, props)) })
  for (let flush = 0; flush < 6; flush += 1) {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  }

  const button = container.querySelector('button')
  assert.equal(button?.textContent, '原文を表示', 'the toggle starts on the original view')

  assert.deepEqual(requested.map(request => request.text), ['First paragraph.', 'Second paragraph.'])
  assert.equal(requested[0].provider, 'plamo')
  assert.equal(requested[0].targetLanguage, 'ja')

  const slot = container.querySelector('[data-slot="conversation.chat.reasoning.content"]')
  assert.match(slot.textContent, /最初の段落。/)
  assert.match(slot.textContent, /2 番目の段落。/)
  assert.doesNotMatch(slot.textContent, /First paragraph/)

  await act(async () => { root.unmount() })
})

test('reasoning body: the configured concurrency bounds parallel requests', async () => {
  const requested = []
  const resolvers = []
  const { ctx, registered } = createClientContext()
  await clientModule.apply(ctx)
  const component = registered.find(entry => entry.options.name === 'conversation.chat.reasoning.body')?.component
  assert.equal(typeof component, 'function')

  const props = {
    text: 'A.\n\nB.\n\nC.\n\nD.\n\nE.',
    running: false,
    t: key => labels[key] ?? key,
    renderFactorySlot: (name, slotProps) => React.createElement('div', { 'data-slot': name }, slotProps.text),
    usePreferences: selector => selector({ provider: 'plamo', targetLanguage: 'ja' }),
    useTranslationLocale: selector => selector({ active: 'ja' }),
    useTranslationLimit: selector => selector(4000),
    useTranslationConcurrency: selector => selector(2),
    translate: (request) => {
      requested.push(request.text)
      return new Promise(resolve => { resolvers.push(() => resolve(`訳:${request.text}`)) })
    },
  }

  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => { root.render(React.createElement(component, props)) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  assert.deepEqual(requested, ['A.', 'B.'], 'only the configured number of fragments starts at once')

  const settle = async () => {
    await act(async () => {
      for (const resolve of resolvers.splice(0)) resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }
  await settle()
  assert.deepEqual(requested, ['A.', 'B.', 'C.', 'D.'], 'a completed slot admits the next fragment')
  await settle()
  await settle()
  assert.deepEqual(requested, ['A.', 'B.', 'C.', 'D.', 'E.'], 'every fragment is translated exactly once')

  const slot = container.querySelector('[data-slot="conversation.chat.reasoning.content"]')
  assert.match(slot.textContent, /訳:A\./)
  assert.match(slot.textContent, /訳:E\./)
  await act(async () => { root.unmount() })
})

test('reasoning body: a failed parallel request stops new work until retry', async () => {
  const requested = []
  let failing = true
  const { ctx, registered } = createClientContext()
  await clientModule.apply(ctx)
  const component = registered.find(entry => entry.options.name === 'conversation.chat.reasoning.body')?.component
  assert.equal(typeof component, 'function')

  const props = {
    text: 'A.\n\nB.\n\nC.',
    running: false,
    t: key => labels[key] ?? key,
    renderFactorySlot: (name, slotProps) => React.createElement('div', { 'data-slot': name }, slotProps.text),
    usePreferences: selector => selector({ provider: 'plamo', targetLanguage: 'ja' }),
    useTranslationLocale: selector => selector({ active: 'ja' }),
    useTranslationLimit: selector => selector(4000),
    useTranslationConcurrency: selector => selector(2),
    translate: async (request) => {
      requested.push(request.text)
      if (failing) throw new Error('boom')
      return `訳:${request.text}`
    },
  }

  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => { root.render(React.createElement(component, props)) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  assert.deepEqual(requested, ['A.', 'B.'], 'the failed batch stops before claiming another fragment')
  assert.match(container.textContent, /翻訳に失敗しました/)
  assert.equal(container.querySelector('[data-translation-state]').getAttribute('data-translation-state'), 'failed')

  failing = false
  const retry = [...container.querySelectorAll('button')].find(button => button.textContent === '再試行')
  assert.ok(retry, 'the failure offers a retry action')
  await act(async () => { retry.click() })
  for (let flush = 0; flush < 4; flush += 1) {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  }
  assert.deepEqual(requested.slice(2), ['A.', 'B.', 'C.'], 'retry resumes the untranslated fragments')
  assert.equal(container.querySelector('[data-translation-state]').getAttribute('data-translation-state'), 'ready')
  await act(async () => { root.unmount() })
})

test('reasoning body: out-of-order completions keep the source order', async () => {
  const resolvers = new Map()
  const { ctx, registered } = createClientContext()
  await clientModule.apply(ctx)
  const component = registered.find(entry => entry.options.name === 'conversation.chat.reasoning.body')?.component
  assert.equal(typeof component, 'function')

  const props = {
    text: 'A.\n\nB.',
    running: false,
    t: key => labels[key] ?? key,
    renderFactorySlot: (name, slotProps) => React.createElement('div', { 'data-slot': name }, slotProps.text),
    usePreferences: selector => selector({ provider: 'plamo', targetLanguage: 'ja' }),
    useTranslationLocale: selector => selector({ active: 'ja' }),
    useTranslationLimit: selector => selector(4000),
    useTranslationConcurrency: selector => selector(2),
    translate: request => new Promise(resolve => { resolvers.set(request.text, () => resolve(`訳:${request.text}`)) }),
  }

  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => { root.render(React.createElement(component, props)) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

  await act(async () => { resolvers.get('B.')(); await new Promise(resolve => setTimeout(resolve, 0)) })
  const slot = container.querySelector('[data-slot="conversation.chat.reasoning.content"]')
  assert.match(slot.textContent, /^A\./, 'the unfinished first fragment keeps its source order')

  await act(async () => { resolvers.get('A.')(); await new Promise(resolve => setTimeout(resolve, 0)) })
  assert.ok(slot.textContent.indexOf('訳:A.') < slot.textContent.indexOf('訳:B.'), 'the display follows the source order')
  await act(async () => { root.unmount() })
})
