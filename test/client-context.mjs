/**
 * Minimal Client context for the built browser module: records the Remote
 * mount, slot registrations, and locale dictionaries, and supplies the Host
 * configuration namespaces the bundle's settings page edits.
 */

/** Package name keying this bundle's page on the Plugins page. */
export const BUNDLE = 'dsh-plamo-cot-translation'

/**
 * One Host configuration namespace with revision-fenced writes.
 * Accepted values and the user layer follow the real Host form closely enough
 * to exercise staging, saving, resetting, and refusal.
 * @param value - resolved values the Host currently serves.
 * @param base - inherited values an override reverts to.
 * @param user - fields the profile override currently carries.
 */
export function createSettingsForm(value, base = value, user = {}) {
  const writes = []
  const listeners = new Set()
  let snapshot = { status: 'ready', value: { ...value }, base: { ...base }, user: { ...user }, revision: 0, writable: true }
  const publish = () => { for (const listener of [...listeners]) listener() }
  return {
    writes,
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
    async set(field, next) {
      writes.push({ op: 'set', field, value: next })
      return true
    },
    async unset(field) {
      writes.push({ op: 'unset', field })
      // The Host restores the inherited value inside the override rather than deleting the key.
      const value = { ...snapshot.value }, user = { ...snapshot.user }
      if (Object.hasOwn(snapshot.base, field)) {
        value[field] = snapshot.base[field]
        user[field] = snapshot.base[field]
      }
      snapshot = { ...snapshot, value, user, revision: snapshot.revision + 1 }
      publish()
      return true
    },
    async mutate(ops) {
      writes.push({ op: 'mutate', ops })
      const value = { ...snapshot.value }, user = { ...snapshot.user }
      for (const op of ops) {
        if (op.op === 'set') { value[op.path[0]] = op.value; user[op.path[0]] = op.value }
      }
      snapshot = { ...snapshot, value, user, revision: snapshot.revision + 1 }
      publish()
      return true
    },
  }
}

/**
 * Build the fake context the browser module receives from the Client host.
 * @param options - accepted preferences, eligible providers, and named forms.
 */
export function createClientContext({ preferences = { provider: 'plamo', targetLanguage: 'auto' },
  providers = ['plamo'], forms = {} } = {}) {
  const registered = [], mounted = [], locales = []
  const requestedForms = []
  const configForms = {
    get(id) {
      requestedForms.push(id)
      if (forms[id] === undefined) {
        forms[id] = id === 'plamo-translator'
          ? createSettingsForm({ plamoEndpoint: 'http://127.0.0.1:8000/v1', plamoModel: 'plamo-3-translate', plamoAddSpecialTokens: true, translationConcurrency: 4 })
          : createSettingsForm({ targetLanguage: 'auto' })
      }
      return forms[id]
    },
  }
  const ctx = {
    fiber: { uid: 1 },
    logger: { warn() {}, info() {}, error() {} },
    effect(factory) { const value = factory(); return { dispose: async () => { if (typeof value === 'function') await value() } } },
    on() { return { dispose: () => {} } },
    inject(_deps, callback) {
      const result = callback(ctx)
      return { dispose: async () => { await result }, then(resolve) { return Promise.resolve(result).then(resolve) } }
    },
    slots: {
      inject(_name, callback) { callback() },
      register(options, component) { registered.push({ options, component }); return { dispose: () => {} } },
    },
    locale: {
      active: 'ja',
      register(namespace, dictionaries) { locales.push({ namespace, dictionaries }); return { dispose: () => {} } },
    },
    configForms,
    remote: {
      async $mount(contribution) { mounted.push(contribution); return async () => {} },
      $on() { return { dispose: () => {} } },
      plamoCotTranslation: {
        async limits() {
          return { ok: true, value: { maxTextChars: 4000, maxConcurrency: 4,
            preferences: { ...preferences }, availableProviders: [...providers] } }
        },
        async translate() { return { ok: true, value: '訳文' } },
      },
    },
  }
  return { ctx, registered, mounted, locales, requestedForms, forms, configForms }
}
