// What `npm run dev` and `npm run build` do: scripts/dev.mjs calls main().
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { address, hold, spare } from './loading.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// The mock's preset, and the recorded answers served over it. The stock
// preset records released modules only. This overlay records the two
// language-routing patches Druxt needs, so /es paths resolve.
const PRESET = 'umami'
const OVERLAY = './overlays/language-routing-patches.json.gz'
const MOCK_PORT = 3005
const MOCK = `http://127.0.0.1:${MOCK_PORT}`

/**
 * Takes an option out of Nuxt's arguments, in each way it can be written.
 *
 * @param {string[]} args - The arguments.
 * @param {string} long - The option's long name, such as `--port`.
 * @param {string} short - Its short name, such as `-p`.
 * @returns {{ value?: string, rest: string[] }} The last value given, and the arguments without the option.
 */
export const take = (args, long, short) => {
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

/**
 * Reads what the demo was asked to do from the arguments after the script's
 * name, which are Nuxt's: `dev --port 3000` when there are none.
 *
 * The page is on the port and the host Nuxt is given, port 3000 on localhost
 * when nothing names them.
 *
 * @param {string[]} argv - The arguments.
 * @param {Record<string, string | undefined>} [env] - The environment, for Nuxt's host.
 * @returns {{ given: string[], rest: string[], port: number, host: string, front: boolean }}
 *   `given` is Nuxt's arguments as asked, `rest` is the same without the port
 *   and the host, and `front` is whether the loading page can hold the port:
 *   only for Nuxt's dev command, on a port that is a number.
 */
export const plan = (argv, env = process.env) => {
  const given = argv.length ? argv : ['dev', '--port', '3000']
  const ported = take(given, '--port', '-p')
  const hosted = take(ported.rest, '--hostname', '-H')
  const port = Number(ported.value ?? 3000)
  const host = hosted.value ?? env.NUXT_HOST ?? env.HOST ?? 'localhost'
  // Nuxt takes arguments that begin with an option as its dev command.
  const dev = given[0] === 'dev' || given[0].startsWith('-')
  return { given, rest: hosted.rest, port, host, front: dev && Number.isInteger(port) }
}

/**
 * Nuxt's arguments: behind the loading page it listens on this machine alone,
 * on a port of its own. With no page it starts as it was asked to.
 *
 * @param {{ given: string[], rest: string[] }} asked - The plan.
 * @param {number|null} inner - Nuxt's own port, or null with no loading page.
 * @returns {string[]} The arguments.
 */
export const nuxtArgs = ({ given, rest }, inner) =>
  inner ? [...rest, '--port', String(inner), '--hostname', '127.0.0.1'] : given

/**
 * How to start a package's command.
 *
 * The command's own file is run with this Node, so the process started is the
 * command itself and stopping it stops the server. Through `npx` the process
 * started is npm, which does not pass a signal on, and the server it started
 * outlives the demo with its port still taken. StackBlitz keeps `npx`, as
 * does a package whose command cannot be found: a WebContainer ends every
 * process with the project.
 *
 * @param {string} name - The package, whose command has the same name.
 * @param {string[]} args - The command's arguments.
 * @param {object} [where] - Where to look.
 * @param {string} [where.root] - The directory whose node_modules has the package.
 * @param {boolean} [where.webcontainer] - Whether this is a WebContainer.
 * @returns {[string, string[]]} The program to run, and its arguments.
 */
export const command = (
  name,
  args,
  { root = ROOT, webcontainer = Boolean(process.versions.webcontainer) } = {}
) => {
  if (!webcontainer) {
    try {
      const home = resolve(root, 'node_modules', name)
      const { bin } = JSON.parse(readFileSync(resolve(home, 'package.json'), 'utf8'))
      const file = typeof bin === 'string' ? bin : bin?.[name]
      if (file) return [process.execPath, [resolve(home, file), ...args]]
    } catch {}
  }
  return ['npx', [name, ...args]]
}

/**
 * Starts a program with this process's terminal.
 *
 * @param {string} program - The program.
 * @param {string[]} args - Its arguments.
 * @param {Record<string, string>} [env] - Variables to add to the environment.
 * @returns {import('node:child_process').ChildProcess} The process.
 */
export const run = (program, args, env = {}) =>
  spawn(program, args, { stdio: 'inherit', env: { ...process.env, ...env } })

/** The exit code a shell reports for a process a signal ended. */
const SIGNALS = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 }

/**
 * Keeps the demo's processes together: when one exits, or this process is
 * told to stop, the others are stopped and this process exits.
 *
 * @param {object} [host] - The process to act for.
 * @param {NodeJS.Process} [host.process] - Receives the signals and exits.
 * @returns {{ add: (child: import('node:child_process').ChildProcess) => typeof child, stop: (code?: number|null) => void }}
 *   `add` takes a process into the group, and `stop` ends the group.
 */
export const together = ({ process: host = process } = {}) => {
  const children = []
  const end = () => {
    for (const child of children) child.kill()
  }
  // The first reason to stop decides the exit code. Stopping ends the others
  // by signal, and their exits must not change it.
  let stopping = false
  const stop = (code) => {
    if (stopping) return
    stopping = true
    end()
    host.exit(code ?? 0)
  }
  for (const [signal, code] of Object.entries(SIGNALS)) host.on(signal, () => stop(code))
  // However this process ends, an error included.
  host.on('exit', end)
  return {
    add: (child) => {
      children.push(child)
      // One that a signal ended, before anything asked it to stop, failed.
      child.on('exit', (code, signal) => stop(code ?? (signal ? 1 : 0)))
      return child
    },
    stop,
  }
}

/**
 * Waits for the mock to answer.
 *
 * @param {object} [options] - How to wait.
 * @param {string} [options.url] - The address to ask.
 * @param {number} [options.attempts] - How many times to ask.
 * @param {number} [options.wait] - Milliseconds between attempts.
 * @returns {Promise<void>} Resolves once it answers, and rejects when it never does.
 */
export const ready = async ({ url = `${MOCK}/jsonapi`, attempts = 120, wait = 500 } = {}) => {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
  throw new Error(`The mock did not answer at ${url}.`)
}

/**
 * Whether an address answers at all, a redirect or an error page included,
 * within a time limit.
 *
 * @param {string} url - The address.
 * @param {number} timeout - Milliseconds to wait for an answer.
 * @returns {Promise<boolean>} True when it answers in time.
 */
const answers = (url, timeout) =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeout) }).then(
    () => true,
    () => false
  )

/**
 * Whether the demo is already running: its mock answers, and so does the site
 * at the address it would report. A codespace runs `npm run dev` each time the
 * reader reconnects, while the demo started the last time may still be running.
 *
 * @param {object} [options] - Where to ask.
 * @param {string} [options.url] - The mock's address.
 * @param {string} [options.site] - The site's address.
 * @param {number} [options.timeout] - Milliseconds to wait for each to answer.
 * @returns {Promise<boolean>} True when both answer.
 */
export const running = async ({ url = `${MOCK}/jsonapi`, site, timeout = 1000 } = {}) =>
  (await answers(url, timeout)) && (await answers(site, timeout))

/**
 * Starts the mock, then Nuxt, with the loading page in front where it can be.
 *
 * @param {string[]} argv - Nuxt's arguments.
 * @param {object} [parts] - The pieces it works with, which a test replaces.
 */
export const main = async (argv, parts = {}) => {
  const use = { running, log: console.log, hold, spare, run, ready, together, command, ...parts }
  const asked = plan(argv)
  // Starting a second demo would fail on the mock's port, with advice about
  // naming another port that does not apply, while the first one still serves.
  const site = address(asked)
  if (asked.front && (await use.running({ site }))) {
    use.log(`The demo is already running: open ${site}`)
    return
  }
  // The site's port opens before the mock's, so a preview that shows the first
  // port to open shows the loading page, not the mock's "not found".
  // Nuxt listens behind the page, on the next port that is free. When the
  // port cannot be held, or none is free for Nuxt, the demo starts without
  // the page, as Nuxt was asked to.
  const inner = asked.front ? await use.spare(asked.port + 1, [MOCK_PORT]) : null
  const front = inner
    ? await use.hold({ port: asked.port, host: asked.host, inner }).catch(() => null)
    : null
  const group = use.together()

  group.add(
    use.run(
      ...use.command('decoupled-drupal-mock', [
        'serve',
        PRESET,
        '--port',
        String(MOCK_PORT),
        '--host',
        '127.0.0.1',
        '--overlay',
        OVERLAY,
      ])
    )
  )
  await use.ready()
  front?.say('Starting Nuxt...')
  // Nuxt 2's webpack 4 needs the legacy OpenSSL provider on Node 17 and later.
  // On StackBlitz the terminal starts narrow, and Nuxt's log lines are cut to
  // that width for good, so it logs plain lines there, as it does in CI.
  group.add(
    use.run(...use.command('nuxt', nuxtArgs(asked, front ? inner : null)), {
      NODE_OPTIONS: [process.env.NODE_OPTIONS, '--openssl-legacy-provider']
        .filter(Boolean)
        .join(' '),
      // Colour is for Nuxt's badge, which scripts/badge.js shows there.
      ...(process.versions.webcontainer ? { CI: 'true', FORCE_COLOR: '1' } : {}),
      // For the badge: Nuxt's own port is behind the page. With no page it is
      // empty, so one set in the shell is not taken for this demo's.
      DEMO_URL: front ? address(asked) : '',
    })
  )
  front?.watch()
}
