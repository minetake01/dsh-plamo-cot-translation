/**
 * Verify the built browser module against the Client registration contract:
 * it must mount the generated Remote, register the reasoning-body slot, and
 * register the bundle's page on the Plugins page.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUNDLE, createClientContext } from './client-context.mjs'
import { loadClientModule } from './load-client.mjs'

test('client module: apply() mounts the Remote and both UI contributions', async () => {
  const module = loadClientModule()
  assert.deepEqual(module.inject, ['remote', 'slots', 'locale', 'configForms'])
  assert.equal(typeof module.apply, 'function')

  const { ctx, registered, mounted, locales, requestedForms } = createClientContext()
  const dispose = await module.apply(ctx)
  assert.equal(typeof dispose, 'function')

  assert.equal(mounted.length, 1, 'the generated Remote must be mounted once')
  assert.deepEqual(registered.map(entry => entry.options.name).sort(),
    ['conversation.chat.reasoning.body', 'plugins.bundle.config'])

  const body = registered.find(entry => entry.options.name === 'conversation.chat.reasoning.body')
  assert.equal(body.options.locale, 'plamoCotTranslation')
  assert.equal(body.options.priority, -1,
    'the single reasoning-body slot must use a priority distinct from the built-in plugin')
  assert.equal(typeof body.component, 'function')
  const bodyFace = body.options.inject('session-1')
  assert.equal(bodyFace.hooks.translationConcurrency.getSnapshot(), 4,
    'the body translates with the concurrency the Host snapshot reports')

  const settings = registered.find(entry => entry.options.name === 'plugins.bundle.config')
  assert.equal(settings.options.locale, 'plamoCotTranslation')
  assert.equal(settings.options.key, BUNDLE, 'the page is keyed by the bundle package name')
  assert.equal(typeof settings.component, 'function')
  const face = settings.options.inject()
  assert.equal(typeof face.hooks.connection.getSnapshot, 'function')
  assert.equal(typeof face.hooks.language.getSnapshot, 'function')
  assert.equal(typeof face.save, 'function')

  assert.deepEqual(requestedForms, ['plamo-translator', 'plamo-cot-translation'],
    'the page edits both profile entries the bundle declares')
  assert.equal(locales.length, 1, 'the plugin dictionary must be registered once')
  assert.deepEqual(Object.keys(locales[0].dictionaries).sort(), ['en', 'ja'])

  await dispose()
})
