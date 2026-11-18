/**
 * Evaluate the built browser artifact the way the Harness client module loader does:
 * a classic script that registers a factory through `window.__ModuleLoader__.load`.
 */
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'

/** Package name the client module registers under. */
export const BUNDLE = '@local/dsh-plamo-cot-translation'

/**
 * Load the built client module.
 * @returns the module exports the loader would expose.
 * @throws when the artifact does not register the expected package or requests an unknown external.
 */
export function loadClientModule() {
  let registration
  const scope = globalThis
  const windowObject = scope.window ?? (scope.window = {})
  windowObject.__ModuleLoader__ = { load(value) { registration = value } }
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  vm.runInThisContext(source, { filename: 'lib/client.js' })
  if (registration === undefined) throw new Error('client bundle did not register through window.__ModuleLoader__.load')
  if (registration.id !== BUNDLE) throw new Error(`client bundle registered as ${registration.id}`)
  if (typeof registration.factory !== 'function') throw new Error('client bundle registration has no factory')
  return registration.factory((specifier) => {
    if (specifier === 'react') return React
    if (specifier === 'react/jsx-runtime') return jsxRuntime
    throw new Error(`client bundle requested unexpected external module: ${specifier}`)
  })
}
