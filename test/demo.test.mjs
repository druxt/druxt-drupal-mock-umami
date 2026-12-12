import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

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
    if (step.change) expect(step.find).toEqual(expect.any(String))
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
    })
  })

  test('the files that open first say what to try', () => {
    expect(read(steps[0].file)).toContain('TRY IT')
    expect(read(steps[1].file)).toContain('TRY IT')
  })
})
