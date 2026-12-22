import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  command,
  main,
  nuxtArgs,
  plan,
  ready,
  run,
  running,
  take,
  together,
} from '../scripts/start.mjs'

describe('take', () => {
  test('takes an option by its long name', () => {
    expect(take(['dev', '--port', '4000', '--quiet'], '--port', '-p')).toEqual({
      value: '4000',
      rest: ['dev', '--quiet'],
    })
  })

  test('takes an option by its short name', () => {
    expect(take(['dev', '-p', '4000'], '--port', '-p')).toEqual({ value: '4000', rest: ['dev'] })
  })

  test('takes an option written with an equals sign', () => {
    expect(take(['--port=4000', 'dev'], '--port', '-p')).toEqual({ value: '4000', rest: ['dev'] })
  })

  test('keeps the last value when the option is given twice', () => {
    expect(take(['-p', '4000', '--port', '5000'], '--port', '-p')).toEqual({
      value: '5000',
      rest: [],
    })
  })

  test('leaves the arguments alone when the option is not there', () => {
    expect(take(['dev', '--portable'], '--port', '-p')).toEqual({
      value: undefined,
      rest: ['dev', '--portable'],
    })
  })

  test('has no value when the option ends the arguments', () => {
    expect(take(['dev', '--port'], '--port', '-p')).toEqual({ value: undefined, rest: ['dev'] })
  })
})

describe('plan', () => {
  test('is Nuxt dev on port 3000 of localhost when nothing is asked', () => {
    expect(plan([], {})).toEqual({
      given: ['dev', '--port', '3000'],
      rest: ['dev'],
      port: 3000,
      host: 'localhost',
      front: true,
    })
  })

  test('reads the port and the host Nuxt is given', () => {
    expect(plan(['dev', '-p', '4000', '--hostname', '0.0.0.0', '--quiet'], {})).toEqual({
      given: ['dev', '-p', '4000', '--hostname', '0.0.0.0', '--quiet'],
      rest: ['dev', '--quiet'],
      port: 4000,
      host: '0.0.0.0',
      front: true,
    })
    expect(plan(['dev', '-H', 'example.test'], {}).host).toBe('example.test')
  })

  test("reads the host from Nuxt's variables, NUXT_HOST first", () => {
    expect(plan(['dev'], { HOST: 'a.test' }).host).toBe('a.test')
    expect(plan(['dev'], { HOST: 'a.test', NUXT_HOST: 'b.test' }).host).toBe('b.test')
    expect(plan(['dev', '-H', 'c.test'], { HOST: 'a.test', NUXT_HOST: 'b.test' }).host).toBe(
      'c.test'
    )
  })

  test('takes arguments that begin with an option as the dev command', () => {
    expect(plan(['--port', '4000'], {})).toMatchObject({ rest: [], port: 4000, front: true })
  })

  test('has no loading page for another command', () => {
    expect(plan(['build'], {})).toMatchObject({ given: ['build'], front: false })
    expect(plan(['start', '--port', '4000'], {}).front).toBe(false)
  })

  test('has no loading page when the port is not a number', () => {
    expect(plan(['dev', '--port', 'auto'], {}).front).toBe(false)
    expect(plan(['dev', '--port'], {})).toMatchObject({ port: 3000, front: true })
  })
})

describe('nuxtArgs', () => {
  const asked = plan(['dev', '--port', '4000', '-H', '0.0.0.0', '--quiet'], {})

  test('puts Nuxt behind the loading page, on its own port and on this machine', () => {
    expect(nuxtArgs(asked, 4001)).toEqual([
      'dev',
      '--quiet',
      '--port',
      '4001',
      '--hostname',
      '127.0.0.1',
    ])
  })

  test('starts Nuxt as it was asked to when there is no loading page', () => {
    expect(nuxtArgs(asked, null)).toEqual(['dev', '--port', '4000', '-H', '0.0.0.0', '--quiet'])
  })
})

describe('command', () => {
  let root
  const install = (name, manifest) => {
    mkdirSync(join(root, 'node_modules', name), { recursive: true })
    writeFileSync(join(root, 'node_modules', name, 'package.json'), manifest)
  }
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'demo-command-'))
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  test("runs the command's own file with this Node", () => {
    install('one', JSON.stringify({ bin: 'dist/cli.js' }))
    expect(command('one', ['serve', '--port', '1'], { root, webcontainer: false })).toEqual([
      process.execPath,
      [join(root, 'node_modules', 'one', 'dist/cli.js'), 'serve', '--port', '1'],
    ])
  })

  test('finds the command among several by the name of the package', () => {
    install('two', JSON.stringify({ bin: { other: 'bin/other.js', two: 'bin/two.js' } }))
    expect(command('two', [], { root, webcontainer: false })).toEqual([
      process.execPath,
      [join(root, 'node_modules', 'two', 'bin/two.js')],
    ])
  })

  test('falls back to npx when the package is not installed', () => {
    expect(command('three', ['dev'], { root, webcontainer: false })).toEqual([
      'npx',
      ['three', 'dev'],
    ])
  })

  test('falls back to npx when the package has no command of its name', () => {
    install('four', JSON.stringify({ bin: { other: 'bin/other.js' } }))
    install('five', JSON.stringify({}))
    install('six', 'not json')
    for (const name of ['four', 'five', 'six']) {
      expect(command(name, [], { root, webcontainer: false })).toEqual(['npx', [name]])
    }
  })

  test('keeps npx in a WebContainer', () => {
    install('one', JSON.stringify({ bin: 'dist/cli.js' }))
    expect(command('one', ['serve'], { root, webcontainer: true })).toEqual([
      'npx',
      ['one', 'serve'],
    ])
  })

  test("looks in the demo's own packages unless told otherwise", () => {
    expect(command('a-package-that-is-not-installed', [])).toEqual([
      'npx',
      ['a-package-that-is-not-installed'],
    ])
  })
})

describe('run', () => {
  test('starts a program with variables added to the environment', async () => {
    const child = run(
      process.execPath,
      ['-e', 'process.exit(process.env.DEMO_RUN_TEST === "yes" && process.env.PATH ? 7 : 1)'],
      { DEMO_RUN_TEST: 'yes' }
    )
    expect(await new Promise((resolve) => child.on('exit', resolve))).toBe(7)
  })
})

describe('together', () => {
  /** A stand-in for the process: records the code it was told to exit with. */
  const host = () => {
    const fake = new EventEmitter()
    fake.codes = []
    fake.exit = (code) => fake.codes.push(code)
    return fake
  }
  /** A stand-in for a child process: records that it was told to stop. */
  const child = () => {
    const fake = new EventEmitter()
    fake.killed = 0
    fake.kill = () => fake.killed++
    return fake
  }

  test('gives back the process it takes in', () => {
    const one = child()
    expect(together({ process: host() }).add(one)).toBe(one)
  })

  test('stops the others, and exits with its code, when one exits', () => {
    const fake = host()
    const group = together({ process: fake })
    const [mock, nuxt] = [group.add(child()), group.add(child())]
    nuxt.emit('exit', 3, null)
    expect(mock.killed).toBe(1)
    expect(fake.codes).toEqual([3])
  })

  test('fails when a signal ends one before anything asked it to stop', () => {
    const fake = host()
    const group = together({ process: fake })
    const [mock, nuxt] = [group.add(child()), group.add(child())]
    mock.emit('exit', null, 'SIGKILL')
    expect(nuxt.killed).toBe(1)
    expect(fake.codes).toEqual([1])
  })

  test('keeps its first exit code when stopping ends the others by signal', () => {
    const fake = host()
    const group = together({ process: fake })
    const [mock, nuxt] = [group.add(child()), group.add(child())]
    nuxt.emit('exit', 0, null)
    mock.emit('exit', null, 'SIGTERM')
    expect(fake.codes).toEqual([0])
  })

  test.each([
    ['SIGHUP', 129],
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ])('stops them all on %s, and exits with %i', (signal, code) => {
    const fake = host()
    const group = together({ process: fake })
    const children = [group.add(child()), group.add(child())]
    fake.emit(signal)
    expect(children.map(({ killed }) => killed)).toEqual([1, 1])
    expect(fake.codes).toEqual([code])
  })

  test('stops them all however the process ends', () => {
    const fake = host()
    const group = together({ process: fake })
    const children = [group.add(child()), group.add(child())]
    fake.emit('exit', 1)
    expect(children.map(({ killed }) => killed)).toEqual([1, 1])
    expect(fake.codes).toEqual([])
  })

  test('stops when asked, with 0 unless given a code', () => {
    const fake = host()
    const group = together({ process: fake })
    const one = group.add(child())
    group.stop()
    one.emit('exit', null, 'SIGTERM')
    expect(one.killed).toBe(1)
    expect(fake.codes).toEqual([0])
    const other = host()
    together({ process: other }).stop(2)
    expect(other.codes).toEqual([2])
  })

  test('acts for this process unless given another', () => {
    const before = process.listenerCount('SIGTERM')
    together()
    expect(process.listenerCount('SIGTERM')).toBe(before + 1)
    for (const event of ['SIGHUP', 'SIGINT', 'SIGTERM', 'exit']) {
      process.removeListener(event, process.listeners(event).at(-1))
    }
  })
})

describe('the processes of a real group', () => {
  const fixture = fileURLToPath(new URL('./fixtures/group.mjs', import.meta.url))
  const alive = (pid) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const gone = async (pids) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (!pids.some(alive)) return true
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    return false
  }
  /** Starts the fixture and waits for the ids of the two it keeps together. */
  const start = () =>
    new Promise((resolve) => {
      const parent = spawn(process.execPath, [fixture], { stdio: ['ignore', 'pipe', 'inherit'] })
      const exited = new Promise((done) =>
        parent.on('exit', (code, signal) => done({ code, signal }))
      )
      parent.stdout.once('data', (data) =>
        resolve({ parent, exited, pids: JSON.parse(String(data)) })
      )
    })
  const started = []
  afterEach(() => {
    for (const pid of started.splice(0)) if (alive(pid)) process.kill(pid, 'SIGKILL')
  })

  test.each([
    ['SIGTERM', 143],
    ['SIGINT', 130],
  ])('none outlives the group when it is sent %s', async (signal, code) => {
    const { parent, exited, pids } = await start()
    started.push(parent.pid, ...pids)
    expect(pids.every(alive)).toBe(true)
    parent.kill(signal)
    expect(await exited).toEqual({ code, signal: null })
    expect(await gone(pids)).toBe(true)
  })

  test('none outlives one of them', async () => {
    const { parent, exited, pids } = await start()
    started.push(parent.pid, ...pids)
    process.kill(pids[1], 'SIGTERM')
    // One of them ended by a signal nobody here sent: the demo failed.
    expect(await exited).toEqual({ code: 1, signal: null })
    expect(await gone(pids)).toBe(true)
  })
})

describe('ready', () => {
  let server
  let url
  let answers
  beforeEach(async () => {
    answers = []
    server = createServer((request, response) => {
      response.writeHead(answers.shift() ?? 200)
      response.end()
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${server.address().port}/jsonapi`
  })
  afterEach(() => new Promise((resolve) => server.close(resolve)))

  test('resolves once the mock answers', async () => {
    await expect(ready({ url, attempts: 1, wait: 1 })).resolves.toBeUndefined()
  })

  test('asks again while the answer is an error', async () => {
    answers.push(503, 503)
    await expect(ready({ url, attempts: 3, wait: 1 })).resolves.toBeUndefined()
    expect(answers).toEqual([])
  })

  test('rejects when the mock never answers', async () => {
    answers.push(503, 503)
    await expect(ready({ url, attempts: 2, wait: 1 })).rejects.toThrow(
      `The mock did not answer at ${url}.`
    )
  })

  test('rejects when nothing is listening', async () => {
    await new Promise((resolve) => server.close(resolve))
    await expect(ready({ url, attempts: 2, wait: 1 })).rejects.toThrow('The mock did not answer')
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  })
})

// A codespace runs `npm run dev` each time the reader reconnects, while the
// demo from the last time may still be running.
describe('running', () => {
  const servers = []
  /** Starts a server on a free port, and gives its address. */
  const serve = async (handler) => {
    const server = createServer(handler)
    servers.push(server)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${server.address().port}`
  }
  /** An address with nothing listening on it. */
  const closed = async () => {
    const server = createServer()
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = `http://127.0.0.1:${server.address().port}`
    await new Promise((resolve) => server.close(resolve))
    return address
  }
  afterEach(async () => {
    for (const server of servers.splice(0)) {
      server.closeAllConnections?.()
      await new Promise((resolve) => server.close(resolve))
    }
  })

  test('is true when the mock and the site both answer, a redirect included', async () => {
    const url = `${await serve((request, response) => response.end())}/jsonapi`
    const site = await serve((request, response) => {
      response.writeHead(302, { Location: '/en' })
      response.end()
    })
    await expect(running({ url, site })).resolves.toBe(true)
  })

  test('is false when only the mock answers', async () => {
    const url = `${await serve((request, response) => response.end())}/jsonapi`
    await expect(running({ url, site: await closed() })).resolves.toBe(false)
  })

  test('is false when nothing is listening', async () => {
    await expect(running({ url: await closed(), site: await closed() })).resolves.toBe(false)
  })

  test('gives up quickly on a port that never answers', async () => {
    const url = `${await serve(() => {})}/jsonapi`
    const site = await serve((request, response) => response.end())
    const started = Date.now()
    await expect(running({ url, site, timeout: 100 })).resolves.toBe(false)
    expect(Date.now() - started).toBeLessThan(2000)
  })
})

describe('main', () => {
  // The host comes from the environment when no argument names one, so the
  // shell running the tests must not choose it.
  const saved = {}
  beforeEach(() => {
    for (const name of ['HOST', 'NUXT_HOST']) {
      saved[name] = process.env[name]
      delete process.env[name]
    }
  })
  afterEach(() => {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  /** The pieces main works with, each recording what it was asked. */
  const parts = ({ sparePort = 3001, holds = true, already = false } = {}) => {
    const calls = []
    const front = {
      say: (line) => calls.push(['say', line]),
      watch: () => calls.push(['watch']),
    }
    return {
      calls,
      running: async (where) => (calls.push(['running', where]), already),
      log: (line) => calls.push(['log', line]),
      spare: async (...args) => (calls.push(['spare', ...args]), sparePort),
      hold: async (site) => {
        calls.push(['hold', site])
        if (!holds) throw new Error('EADDRINUSE')
        return front
      },
      together: () => ({ add: (child) => (calls.push(['add', child]), child) }),
      command: (name, args) => [name, args],
      run: (program, args, env) => ({ program, args, env }),
      ready: async () => calls.push(['ready']),
    }
  }
  const mock = {
    program: 'decoupled-drupal-mock',
    args: [
      'serve',
      'umami',
      '--port',
      '3005',
      '--host',
      '127.0.0.1',
      '--overlay',
      './overlays/language-routing-patches.json.gz',
    ],
    env: undefined,
  }
  const nuxt = (args, url) => ({
    program: 'nuxt',
    args,
    env: {
      NODE_OPTIONS: expect.stringMatching(/(^| )--openssl-legacy-provider$/),
      DEMO_URL: url ?? '',
    },
  })

  test('holds the port, starts the mock, waits for it, then starts Nuxt behind the page', async () => {
    const use = parts()
    await main([], use)
    expect(use.calls).toEqual([
      ['running', { site: 'http://localhost:3000/' }],
      ['spare', 3001, [3005]],
      ['hold', { port: 3000, host: 'localhost', inner: 3001 }],
      ['add', mock],
      ['ready'],
      ['say', 'Starting Nuxt...'],
      ['add', nuxt(['dev', '--port', '3001', '--hostname', '127.0.0.1'], 'http://localhost:3000/')],
      ['watch'],
    ])
  })

  test('holds the port and the host Nuxt was given', async () => {
    const use = parts({ sparePort: 4003 })
    await main(['dev', '-p', '4000', '-H', '0.0.0.0'], use)
    expect(use.calls.slice(1, 3)).toEqual([
      ['spare', 4001, [3005]],
      ['hold', { port: 4000, host: '0.0.0.0', inner: 4003 }],
    ])
    expect(use.calls).toContainEqual([
      'add',
      nuxt(['dev', '--port', '4003', '--hostname', '127.0.0.1'], 'http://localhost:4000/'),
    ])
  })

  test('starts Nuxt as asked when no port is free for it', async () => {
    const use = parts({ sparePort: null })
    await main(['dev', '--port', '4000'], use)
    expect(use.calls).toEqual([
      ['running', { site: 'http://localhost:4000/' }],
      ['spare', 4001, [3005]],
      ['add', mock],
      ['ready'],
      ['add', nuxt(['dev', '--port', '4000'])],
    ])
  })

  test('starts Nuxt as asked when the port cannot be held', async () => {
    const use = parts({ holds: false })
    await main(['dev', '--port', '4000'], use)
    expect(use.calls.map(([name]) => name)).toEqual([
      'running',
      'spare',
      'hold',
      'add',
      'ready',
      'add',
    ])
    expect(use.calls.at(-1)).toEqual(['add', nuxt(['dev', '--port', '4000'])])
  })

  test('leaves a demo that is already running alone, and says where it is', async () => {
    const use = parts({ already: true })
    await main([], use)
    expect(use.calls).toEqual([
      ['running', { site: 'http://localhost:3000/' }],
      ['log', 'The demo is already running: open http://localhost:3000/'],
    ])
  })

  test('finds a demo already running on an IPv6 host', async () => {
    const use = parts({ already: true })
    await main(['dev', '-H', '::1'], use)
    expect(use.calls[0]).toEqual(['running', { site: 'http://[::1]:3000/' }])
  })

  test('has no loading page for a build', async () => {
    const use = parts()
    await main(['build'], use)
    expect(use.calls).toEqual([['add', mock], ['ready'], ['add', nuxt(['build'])]])
  })

  test("adds the legacy OpenSSL provider to Node's options", async () => {
    const before = process.env.NODE_OPTIONS
    process.env.NODE_OPTIONS = '--max-old-space-size=2048'
    try {
      const use = parts()
      await main(['build'], use)
      expect(use.calls.at(-1)[1].env.NODE_OPTIONS).toBe(
        '--max-old-space-size=2048 --openssl-legacy-provider'
      )
    } finally {
      if (before === undefined) delete process.env.NODE_OPTIONS
      else process.env.NODE_OPTIONS = before
    }
  })
})
