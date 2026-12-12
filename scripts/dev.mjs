// Starts the mock's Umami preset, waits for it to answer, then starts the Nuxt
// dev server: Druxt reads Drupal's schemas as it starts. Stops both when
// either exits. A loading page answers on the site's port until Nuxt has
// something to show.
import { spawn } from 'node:child_process'

import { hold, spare } from './loading.mjs'

const MOCK_PORT = 3005
const MOCK = `http://127.0.0.1:${MOCK_PORT}`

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
/**
 * Takes an option out of Nuxt's arguments, in each way it can be written.
 *
 * @param {string[]} args - The arguments.
 * @param {string} long - The option's long name, such as `--port`.
 * @param {string} short - Its short name, such as `-p`.
 * @returns {{ value?: string, rest: string[] }} The last value given, and the arguments without the option.
 */
const take = (args, long, short) => {
  let value
  const rest = []
  for (let index = 0; index < args.length; index++) {
    const arg = args[index]
    if (arg === long || arg === short) value = args[++index]
    else if (arg.startsWith(`${long}=`)) value = arg.slice(long.length + 1)
    else rest.push(arg)
  }
  return { value, rest }
}

// The site's port opens before the mock's, so a preview that shows the first
// port to open shows the loading page, not the mock's "not found".
// The page is on the port and the host Nuxt is given, port 3000 on localhost
// when nothing names them, and Nuxt listens behind it, on this machine alone
// and on the next port that is free. When the port cannot be held, or none is
// free for Nuxt, the demo starts without the page, as Nuxt was asked to.
const ported = take(given, '--port', '-p')
const hosted = take(ported.rest, '--hostname', '-H')
const port = Number(ported.value ?? 3000)
const host = hosted.value ?? process.env.NUXT_HOST ?? process.env.HOST ?? 'localhost'
// Nuxt takes arguments that begin with an option as its dev command.
const dev = given[0] === 'dev' || given[0].startsWith('-')
const inner = dev && Number.isInteger(port) ? await spare(port + 1, [MOCK_PORT]) : null
const front = inner ? await hold({ port, host, inner }).catch(() => null) : null
const nuxtArgs = front ? [...hosted.rest, '--port', String(inner), '--hostname', '127.0.0.1'] : given

// The stock preset records released modules only. This overlay records the
// two language-routing patches Druxt needs, so /es paths resolve.
children.push(
  run('npx', [
    'decoupled-drupal-mock', 'serve', 'umami', '--port', String(MOCK_PORT), '--host', '127.0.0.1',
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
