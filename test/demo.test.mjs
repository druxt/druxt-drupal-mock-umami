import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { copyText } from '../demo/copy.mjs'

const require = createRequire(import.meta.url)
const demoModule = require('../demo/module.js')
const steps = require('../demo/steps.json')
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(join(root, file), 'utf8')

/**
 * Runs the module as Nuxt would, with a stand-in for Nuxt's module container
 * that records what the module adds.
 *
 * @param {object} [options] - Nuxt options to set over the stand-in's.
 * @returns {object} The stand-in.
 */
const install = (options = {}) => {
  const container = {
    options: { build: { transpile: [] }, ...options },
    plugins: [],
    addPlugin: (plugin) => container.plugins.push(plugin),
  }
  demoModule.call(container)
  return container
}

describe('demo mode', () => {
  test('adds the guide to the page in the browser only', () => {
    const { plugins, options } = install()
    expect(plugins).toHaveLength(1)
    expect(plugins[0]).toMatchObject({ mode: 'client', fileName: 'demo-guide.client.js' })
    expect(existsSync(plugins[0].src)).toBe(true)
    expect(existsSync(plugins[0].options.guide)).toBe(true)
    expect(options.build.transpile).toHaveLength(1)
  })

  test('is on unless the site turns it off', () => {
    expect(install({ demo: true }).plugins).toHaveLength(1)
  })

  test('adds nothing when the site turns it off', () => {
    const { plugins, options } = install({ demo: false })
    expect(plugins).toEqual([])
    expect(options.build.transpile).toEqual([])
  })

  test('the site has it on, and names the module', () => {
    const config = read('nuxt.config.js')
    expect(config).toMatch(/^ {2}demo: true,$/m)
    expect(config).toContain("'~/demo/module'")
  })
})

// A step that names a file or a line that is gone sends a first-time reader
// nowhere, so every one is checked against the files as they are.
describe('the steps', () => {
  test.each(steps.map((step) => [step.title, step]))('%s', (title, step) => {
    expect(step.body).toEqual(expect.any(String))
    if (step.file) expect(existsSync(join(root, step.file))).toBe(true)
    if (step.find) expect(read(step.file)).toContain(step.find)
    if (step.change || step.remove) expect(step.find).toEqual(expect.any(String))
    expect(step.change && step.remove).toBeFalsy()
    if (step.copy) expect(existsSync(join(root, step.copy))).toBe(false)
    if (step.to || step.href) expect(step.go).toEqual(expect.any(String))
    expect(step.to && step.href).toBeFalsy()
  })

  test('DEMO.md gives each one, with its file and its lines', () => {
    const guide = read('DEMO.md')
    steps.forEach((step, index) => {
      expect(guide).toContain(`### ${index + 1}. ${step.title}`)
      for (const part of [step.file, step.find, step.change, step.copy, step.href]) {
        if (part) expect(guide).toContain(part)
      }
      // An edit is a diff there too: - before the line to take out, + before its replacement.
      if (step.change || step.remove) expect(guide).toContain(`- ${step.find}`)
      if (step.change) expect(guide).toContain(`+ ${step.change}`)
    })
  })

  test('the files that open first say what to try', () => {
    expect(read(steps[0].file)).toContain('TRY IT')
    expect(read(steps[1].file)).toContain('TRY IT')
  })
})

describe("opening a step's file", () => {
  const { opener, FILES } = require('../demo/open.js')
  const { EventEmitter } = require('node:events')

  /** Calls the handler and resolves with the reply's status and what was run. */
  const call = ({ method = 'POST', file, fails, editor = 'code' } = {}) =>
    new Promise((resolve) => {
      const ran = []
      const run = (command, args, options) => {
        ran.push({ command, args, options })
        const child = new EventEmitter()
        child.unref = () => {}
        setImmediate(() => (fails ? child.emit('error', new Error('ENOENT')) : child.emit('spawn')))
        return child
      }
      const res = {
        writableEnded: false,
        end: () => {
          res.writableEnded = true
          resolve({ status: res.statusCode, ran })
        },
      }
      const url = file === undefined ? '/' : `/?file=${encodeURIComponent(file)}`
      opener({ cwd: '/site', run, editor })({ method, url }, res)
    })

  test("opens every file a step names, from the site's directory", async () => {
    for (const file of FILES) {
      const { status, ran } = await call({ file })
      expect(status).toBe(204)
      expect(ran).toEqual([
        { command: 'code', args: [file], options: expect.objectContaining({ cwd: '/site' }) },
      ])
    }
  })

  test("passes on the editor's own arguments", async () => {
    const [file] = FILES
    const command = async (editor) => {
      const { ran } = await call({ file, editor })
      return [ran[0].command, ...ran[0].args]
    }
    expect(await command('code --wait')).toEqual(['code', '--wait', file])
    expect(await command('"/opt/My Editor/bin/edit" -n')).toEqual([
      '/opt/My Editor/bin/edit',
      '-n',
      file,
    ])
    expect(await command('code --user-data-dir="/tmp/My Profile"')).toEqual([
      'code',
      '--user-data-dir=/tmp/My Profile',
      file,
    ])
  })

  describe('on Windows', () => {
    /** Opens a file, with a stand-in for cmd that ends with `code`, or runs on. */
    const open = (code) =>
      new Promise((resolve) => {
        const child = Object.assign(new EventEmitter(), { unref: () => {} })
        const ran = []
        const run = (...args) => {
          ran.push(args)
          setImmediate(() => child.emit('spawn'))
          if (code !== undefined) setImmediate(() => child.emit('exit', code))
          return child
        }
        const res = { end: () => resolve({ status: res.statusCode, ran }) }
        const [file] = FILES
        opener({ cwd: '/site', run, editor: 'code', platform: 'win32', wait: 20 })(
          { method: 'POST', url: `/?file=${encodeURIComponent(file)}` },
          res
        )
      })

    test('runs the editor through cmd, which finds code.cmd', async () => {
      const [file] = FILES
      const { status, ran } = await open(0)
      expect(status).toBe(204)
      expect(ran).toEqual([
        [`code "${file}"`, [], expect.objectContaining({ cwd: '/site', shell: true })],
      ])
    })

    test('says so when cmd finds no editor, and not while one is running', async () => {
      expect((await open(1)).status).toBe(501)
      expect((await open()).status).toBe(204)
    })
  })

  test('refuses a file no step names, and starts nothing', async () => {
    for (const file of ['package.json', '../secrets', '/etc/passwd', '', undefined]) {
      const { status, ran } = await call({ file })
      expect(status).toBe(404)
      expect(ran).toEqual([])
    }
  })

  test('answers only a POST', async () => {
    expect((await call({ method: 'GET', file: [...FILES][0] })).status).toBe(405)
  })

  test('says so when there is no editor to start', async () => {
    expect((await call({ file: [...FILES][0], fails: true })).status).toBe(501)
  })

  test('is served while the site runs for editing, and not in a build', () => {
    const middleware = (dev) => {
      const added = []
      const container = {
        options: { build: { transpile: [] }, dev, rootDir: '/site' },
        addPlugin: (plugin) => (container.plugin = plugin),
        addServerMiddleware: (m) => added.push(m),
      }
      demoModule.call(container)
      return { added, canOpen: container.plugin.options.canOpen }
    }
    expect(middleware(true)).toMatchObject({ added: [{ path: '/_demo/open' }], canOpen: true })
    expect(middleware(false)).toEqual({ added: [], canOpen: false })
  })
})

describe('copying a line', () => {
  /** A document whose older copy command answers `result`, or throws it. */
  const fakeDocument = (result) => {
    const area = { style: {}, setAttribute: () => {}, select: () => {}, removed: false }
    area.remove = () => (area.removed = true)
    const doc = {
      area,
      createElement: () => area,
      body: { appendChild: () => {} },
      execCommand: () => {
        if (result instanceof Error) throw result
        return result
      },
    }
    return doc
  }
  const denied = {
    clipboard: {
      writeText: async () => {
        throw new Error('denied')
      },
    },
  }

  test('uses the clipboard where the browser allows it', async () => {
    const written = []
    const nav = { clipboard: { writeText: async (text) => written.push(text) } }
    expect(await copyText('a line', nav, fakeDocument(false))).toBe(true)
    expect(written).toEqual(['a line'])
  })

  test('says whether the older way worked, and tidies up after it', async () => {
    for (const [result, copied] of [
      [true, true],
      [false, false],
      [new Error('blocked'), false],
    ]) {
      const doc = fakeDocument(result)
      expect(await copyText('a line', denied, doc)).toBe(copied)
      expect(doc.area.value).toBe('a line')
      expect(doc.area.removed).toBe(true)
    }
  })
})
