import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const badgeModule = require('../scripts/badge.js')

const URL = 'http://localhost:3000/'

/** Runs the module as Nuxt would, and returns `fire(hook, ...args)`. */
const install = (options) => {
  const hooks = {}
  const nuxt = { hook: (name, handler) => (hooks[name] = handler) }
  badgeModule.call({ nuxt, options: { dev: true } }, options)
  return { nuxt, hooks, fire: (name, ...args) => hooks[name](...args) }
}

describe("Nuxt's badge", () => {
  test('gives the address to open, not the one behind the loading page', () => {
    const { fire } = install({ url: URL, webcontainer: false })
    const listener = { url: 'http://localhost:3001/' }
    fire('listen', {}, listener)
    expect(listener.url).toBe(URL)
  })

  test('gives its own address when there is no loading page', () => {
    const { hooks } = install({ url: undefined, webcontainer: false })
    expect(hooks.listen).toBeUndefined()
  })

  test('is left to Nuxt where Nuxt shows it', () => {
    const { hooks } = install({ url: URL, webcontainer: false })
    expect(hooks['build:done']).toBeUndefined()
  })

  test('shows on StackBlitz, where Nuxt logs as it does in CI', () => {
    const env = { isMinimal: true }
    const shown = []
    const cli = () => ({ env, showBanner: (...args) => shown.push([env.isMinimal, ...args]) })
    const { nuxt, fire } = install({ url: URL, webcontainer: true, cli })
    fire('build:done')
    expect(shown).toEqual([[false, nuxt, false]])
    // The rest of Nuxt's log stays plain.
    expect(env.isMinimal).toBe(true)
  })

  test('never stops the site from starting', () => {
    const env = { isMinimal: true }
    const showBanner = () => {
      throw new Error('changed')
    }
    install({ webcontainer: true, cli: () => ({ env, showBanner }) }).fire('build:done')
    expect(env.isMinimal).toBe(true)
    const missing = () => {
      throw new Error('not found')
    }
    expect(() => install({ webcontainer: true, cli: missing }).fire('build:done')).not.toThrow()
  })

  test("finds Nuxt's own badge and the check it makes", () => {
    const { env, showBanner } = badgeModule.nuxtCli()
    expect(typeof showBanner).toBe('function')
    expect(typeof env.isMinimal).toBe('boolean')
  })
})
