/**
 * Render the built settings page in jsdom against the real staging model:
 * typed values stay local until Save, one save writes only changed fields, an
 * invalid endpoint never reaches the Host, and reset clears the override.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { createClientContext, createSettingsForm } from './client-context.mjs'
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

const defaults = { plamoEndpoint: 'http://127.0.0.1:8000/v1', plamoModel: 'plamo-3-translate', plamoAddSpecialTokens: true, translationConcurrency: 4 }
const labels = {
  connection: '接続', defaults: '翻訳の既定', provider: '翻訳モデル', plamo: 'PLaMo 3 Translate (ローカル)',
  providerUnavailable: 'ローカル翻訳サーバに接続できません。', localNotice: '翻訳はこのマシン上のモデルが実行します。',
  endpoint: 'エンドポイント', endpointHint: 'OpenAI 互換 base URL', invalidEndpoint: '認証情報やフラグメントを含まない http(s) URL を入力してください。',
  model: 'モデル名', modelHint: '提供モデル名', invalidModel: '提供モデル名を入力してください。',
  addSpecialTokens: 'BOS トークンを付与する (vLLM)', addSpecialTokensHint: 'BOS 自動付与のサーバではオフ',
  parallelism: '並列処理', concurrency: '同時翻訳数', concurrencyHint: '同時に翻訳する段落数', invalidConcurrency: '1〜16 の整数を入力してください。',
  targetLanguage: '翻訳先の言語', targetLanguageHint: 'auto は UI の言語', invalidLanguage: 'auto または言語コードを入力してください。',
  overridden: '上書き済み', reset: 'デフォルトに戻す', unavailable: '編集できません。', readOnly: '読み取り専用です。',
  saveFailed: '受け入れられませんでした。', save: '保存', saving: '保存中…',
}

/** Subscribe a selector hook to one observable the way the slot renderer does. */
function useObservable(observable, selector) {
  return React.useSyncExternalStore(observable.subscribe, () => selector(observable.getSnapshot()))
}

/** Render the registered settings page and return its container and forms. */
async function renderSettings({ translator = createSettingsForm(defaults), preferences = createSettingsForm({ targetLanguage: 'auto' }), providers = ['plamo'] } = {}) {
  document.body.innerHTML = '<div id="root"></div>'
  const { ctx, registered } = createClientContext({
    forms: { 'plamo-translator': translator, 'plamo-cot-translation': preferences }, providers,
  })
  await clientModule.apply(ctx)
  const registration = registered.find(entry => entry.options.name === 'plugins.bundle.config')
  assert.ok(registration, 'the bundle config page is registered')
  const face = registration.options.inject()
  const props = {
    ...face,
    t: key => labels[key] ?? key,
    useConnection: selector => useObservable(face.hooks.connection, selector),
    useLanguage: selector => useObservable(face.hooks.language, selector),
    useAvailableProviders: selector => useObservable(face.hooks.availableProviders, selector),
  }
  const container = document.getElementById('root')
  const root = createRoot(container)
  await act(async () => { root.render(React.createElement(registration.component, props)) })
  return { container, root, translator, preferences }
}

/** React only observes the native value setter, not direct assignment. */
function type(input, value) {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
  setter.call(input, value)
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

test('settings page: one save writes staged edits in both namespaces', async () => {
  const { container, root, translator, preferences } = await renderSettings()
  const inputs = container.querySelectorAll('input[type="text"]')
  assert.deepEqual([...inputs].map(input => input.value),
    ['http://127.0.0.1:8000/v1', 'plamo-3-translate', 'auto'], 'accepted values fill the controls')

  await act(async () => { type(inputs[0], 'http://127.0.0.1:9000/v1') })
  await act(async () => { type(inputs[2], 'ja') })
  const save = container.querySelector('button[type="submit"]')
  assert.equal(save.disabled, false, 'staged edits enable Save')

  await act(async () => { save.click(); await settle() })
  assert.deepEqual(translator.writes, [{ op: 'mutate', ops: [{ op: 'set', path: ['plamoEndpoint'], value: 'http://127.0.0.1:9000/v1' }] }])
  assert.deepEqual(preferences.writes, [{ op: 'mutate', ops: [{ op: 'set', path: ['targetLanguage'], value: 'ja' }] }])
  assert.equal(container.querySelector('button[type="submit"]').disabled, true, 'a saved page has nothing staged')
  await act(async () => { root.unmount() })
})

test('settings page: a draft equal to the accepted value is not written', async () => {
  const { container, root, translator } = await renderSettings()
  const endpoint = container.querySelector('input[type="text"]')
  await act(async () => { type(endpoint, 'http://127.0.0.1:8000/v1/') })
  const save = container.querySelector('button[type="submit"]')
  await act(async () => { save.click(); await settle() })
  assert.deepEqual(translator.writes, [], 'an unchanged endpoint keeps the inherited value')
  assert.equal(container.querySelector('button[type="submit"]').disabled, true)
  await act(async () => { root.unmount() })
})

test('settings page: an invalid endpoint blocks saving and is reported', async () => {
  const { container, root, translator } = await renderSettings()
  const endpoint = container.querySelector('input[type="text"]')
  await act(async () => { type(endpoint, 'ftp://127.0.0.1/v1') })
  const save = container.querySelector('button[type="submit"]')
  assert.equal(save.disabled, true)
  assert.equal(endpoint.getAttribute('aria-invalid'), 'true')
  assert.match(container.textContent, /認証情報やフラグメントを含まない http\(s\) URL/)

  await act(async () => { save.click(); await settle() })
  assert.deepEqual(translator.writes, [], 'nothing invalid reaches the Host')
  await act(async () => { root.unmount() })
})

test('settings page: reset clears the override and restores the inherited value', async () => {
  const translator = createSettingsForm({ ...defaults, plamoModel: 'custom-model' }, defaults, { plamoModel: 'custom-model' })
  const { container, root } = await renderSettings({ translator })
  const model = container.querySelectorAll('input[type="text"]')[1]
  assert.equal(model.value, 'custom-model')
  assert.match(container.textContent, /上書き済み/)

  const reset = [...container.querySelectorAll('button')].find(button => button.textContent === 'デフォルトに戻す')
  assert.ok(reset, 'an overridden field offers its reset action')
  await act(async () => { reset.click(); await settle() })
  assert.deepEqual(translator.writes, [{ op: 'unset', field: 'plamoModel' }])
  assert.equal(container.querySelectorAll('input[type="text"]')[1].value, 'plamo-3-translate')
  await act(async () => { root.unmount() })
})

test('settings page: concurrency is edited as a bounded number', async () => {
  const { container, root, translator } = await renderSettings()
  const concurrency = container.querySelector('input[type="number"]')
  assert.equal(concurrency.value, '4', 'the accepted concurrency fills the control')

  await act(async () => { type(concurrency, '16') })
  const save = container.querySelector('button[type="submit"]')
  await act(async () => { save.click(); await settle() })
  assert.deepEqual(translator.writes, [{ op: 'mutate', ops: [{ op: 'set', path: ['translationConcurrency'], value: 16 }] }])
  assert.equal(container.querySelector('input[type="number"]').value, '16')
  await act(async () => { root.unmount() })
})

test('settings page: an out-of-range concurrency blocks saving', async () => {
  const { container, root, translator } = await renderSettings()
  const concurrency = container.querySelector('input[type="number"]')
  await act(async () => { type(concurrency, '17') })
  const save = container.querySelector('button[type="submit"]')
  assert.equal(save.disabled, true)
  assert.equal(concurrency.getAttribute('aria-invalid'), 'true')
  assert.match(container.textContent, /1〜16 の整数を入力してください。/)
  await act(async () => { save.click(); await settle() })
  assert.deepEqual(translator.writes, [], 'nothing invalid reaches the Host')
  await act(async () => { root.unmount() })
})
