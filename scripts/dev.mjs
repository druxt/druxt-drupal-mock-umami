// Starts the mock's Umami preset, waits for it to answer, then starts the Nuxt
// dev server: Druxt reads Drupal's schemas as it starts. Stops both when
// either exits. A loading page answers on the site's port until Nuxt has
// something to show.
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

const given = process.argv.slice(2).length ? process.argv.slice(2) : ['dev', '--port', '3000']
// The site's port opens before the mock's, so a preview that shows the first
// port to open shows the loading page, not the mock's "not found".
// The page is on the port Nuxt is given, 3000 when the arguments name none,
// and Nuxt listens on the next one, behind it. A port that cannot be held is
// left alone, and the demo starts without the page.
const named = given.findIndex((arg) => arg === '--port' || arg === '-p')
const joined = given.findIndex((arg) => arg.startsWith('--port='))
const port = Number(named >= 0 ? given[named + 1] : joined >= 0 ? given[joined].slice(7) : 3000)
// Nuxt takes arguments that begin with an option as its dev command.
const dev = given[0] === 'dev' || given[0].startsWith('-')
const front = dev && Number.isInteger(port) ? await hold(port, port + 1).catch(() => null) : null
// With the page in front, Nuxt is given the next port in place of its own.
const portArgs = new Set(named >= 0 ? [named, named + 1] : [joined])
const nuxtArgs = front
  ? [...given.filter((arg, index) => !portArgs.has(index)), '--port', String(port + 1), '--hostname', '127.0.0.1']
  : given

// The stock preset records released modules only. This overlay records the
// two language-routing patches Druxt needs, so /es paths resolve.
children.push(
  run('npx', [
    'decoupled-drupal-mock', 'serve', 'umami', '--port', '3005', '--host', '127.0.0.1',
    '--overlay', './overlays/language-routing-patches.json.gz',
  ])
)
await ready()
front?.say('Starting Nuxt...')
// Nuxt 2's webpack 4 needs the legacy OpenSSL provider on Node 17 and later.
// On StackBlitz the terminal starts narrow, and Nuxt's log lines are cut to
// that width for good, so it logs plain lines there, as it does in CI.
children.push(
  run('npx', ['nuxt', ...nuxtArgs], {
    NODE_OPTIONS: [process.env.NODE_OPTIONS, '--openssl-legacy-provider'].filter(Boolean).join(' '),
    ...(process.versions.webcontainer ? { CI: 'true' } : {}),
  })
)
front?.watch()
for (const child of children) child.on('exit', stop)
