/** Build the two Host modules and the browser module into lib/. */
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'

// Generated output only: stale split chunks must not survive a renamed entry.
rmSync('lib', { recursive: true, force: true })
mkdirSync('lib', { recursive: true })

// Host: every bare specifier stays external and is resolved by the Harness loader.
// Splitting keeps the two entries on one copy of the shared translator classes.
await build({
  bundle: true,
  entryPoints: { translator: 'src/translator/index.ts', cot: 'src/cot.ts' },
  outdir: 'lib',
  platform: 'node',
  format: 'esm',
  target: 'node20',
  packages: 'external',
  splitting: true,
  logLevel: 'info',
})

// Browser: React and the injected Harness client plugins stay external; the shared
// UI primitives, the snapshot store, and the Typert remote artifact are bundled.
await build({
  bundle: true,
  entryPoints: { client: 'src/client/index.ts' },
  outdir: 'lib',
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  external: [
    'react',
    'react-dom',
    'react/jsx-runtime',
    'react/jsx-dev-runtime',
    '@deepseek-ai/cordis',
    '@deepseek-ai/dsh-api-remotes',
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-chat',
    '@deepseek-ai/dsh-client-ui-plugin-manager',
    '@deepseek-ai/dsh-client-ui-settings',
  ],
  logLevel: 'info',
})

copyFileSync('src/typert/typert.host.js', 'lib/typert.host.js')
copyFileSync('src/typert/typert.remote-client.js', 'lib/typert.remote-client.js')
writeFileSync('lib/index.js', '/** Bundle metadata entry; cordis.patch.yml supplies the plugin rows. */\nexport {}\n')

// Pure logic for the unit tests: no Harness runtime imports, so it runs standalone.
await build({
  bundle: true,
  entryPoints: { logic: 'src/test-logic.ts' },
  outdir: 'test-build',
  platform: 'node',
  format: 'esm',
  target: 'node20',
  logLevel: 'info',
})

console.log('build: wrote lib/ and test-build/')
