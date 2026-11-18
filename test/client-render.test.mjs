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
