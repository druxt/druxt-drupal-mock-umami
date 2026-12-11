// Starts the mock's Umami preset, waits for it to answer, then starts the Nuxt
// dev server: Druxt reads Drupal's schemas as it starts. Stops both when
// either exits. Until Nuxt takes its port, a loading page holds it.
import { spawn } from 'node:child_process'

import { hold } from './loading.mjs'

const MOCK = 'http://127.0.0.1:3005'

const run = (command, args, env = {}) =>
  spawn(command, args, { stdio: 'inherit', env: { ...process.env, ...env } })

const children = []
const stop = (code) => {
  for (const child of children) child.kill()
  process.exit(code ?? 0)
}

const ready = async () => {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(`${MOCK}/jsonapi`)).ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`The mock did not answer at ${MOCK}/jsonapi.`)
}

const nuxtArgs = process.argv.slice(2).length ? process.argv.slice(2) : ['dev', '--port', '3000']
// The site's port opens before the mock's, so a preview that shows the first
// port to open shows the loading page, not the mock's "not found".
// It holds the port Nuxt is given, 3000 when the arguments name none. A port
// that cannot be held is left alone, and the demo starts without the page.
const named = nuxtArgs.findIndex((arg) => arg === '--port' || arg === '-p')
const port = Number(
  named >= 0 ? nuxtArgs[named + 1] : nuxtArgs.find((arg) => arg.startsWith('--port='))?.slice(7) || 3000
)
// Nuxt takes arguments that begin with an option as its dev command.
const dev = nuxtArgs[0] === 'dev' || nuxtArgs[0].startsWith('-')
const release = dev && Number.isInteger(port) ? await hold(port).catch(() => async () => {}) : async () => {}

// The stock preset records released modules only. This overlay records the
// two language-routing patches Druxt needs, so /es paths resolve.
children.push(
  run('npx', [
    'decoupled-drupal-mock', 'serve', 'umami', '--port', '3005', '--host', '127.0.0.1',
    '--overlay', './overlays/language-routing-patches.json.gz',
  ])
)
await ready()
await release()
// Nuxt 2's webpack 4 needs the legacy OpenSSL provider on Node 17 and later.
// On StackBlitz the terminal starts narrow, and Nuxt's log lines are cut to
// that width for good, so it logs plain lines there, as it does in CI.
children.push(
  run('npx', ['nuxt', ...nuxtArgs], {
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--openssl-legacy-provider'].filter(Boolean).join(' '),
    ...(process.versions.webcontainer ? { CI: 'true' } : {}),
  })
)
for (const child of children) child.on('exit', stop)
