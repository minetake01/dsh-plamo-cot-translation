/** Build the two Host modules and the browser module into lib/. */
import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

// Generated output only: stale split chunks must not survive a renamed entry.
rmSync('lib', { recursive: true, force: true })
mkdirSync('lib', { recursive: true })

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))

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

// Browser: the Harness client module loader evaluates a classic script that registers a
// factory through window.__ModuleLoader__.load, so the bundle is CommonJS wrapped in that
// call. React and the injected Harness client plugins stay external and resolve through
// the loader's require; the snapshot store and the Typert remote artifact are bundled.
const client = await build({
  bundle: true,
  entryPoints: ['src/client/index.ts'],
  outfile: 'lib/client.js',
  platform: 'browser',
  format: 'cjs',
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
  write: false,
  logLevel: 'info',
})
const clientSource = client.outputFiles[0].text
writeFileSync('lib/client.js', [
  `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => {`,
  'var module = { exports: {} };',
  'var exports = module.exports;',
  clientSource,
  'return module.exports;',
  '} });',
  '',
].join('\n'))

copyFileSync('src/typert/typert.host.js', 'lib/typert.host.js')
copyFileSync('src/typert/typert.remote-client.js', 'lib/typert.remote-client.js')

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
