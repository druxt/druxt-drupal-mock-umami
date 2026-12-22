import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const themeModule = require('../theme-umami/module.js')
const theme = join(dirname(fileURLToPath(import.meta.url)), '..', 'theme-umami')

let site
beforeEach(() => {
  site = mkdtempSync(join(tmpdir(), 'demo-site-'))
})
afterEach(() => rmSync(site, { recursive: true, force: true }))

/**
 * Runs the module as Nuxt would, with a stand-in for Nuxt's module container
 * that records what the module adds.
 *
 * @param {object} [options] - Nuxt options to set over the stand-in's.
 * @returns {object} The stand-in, with `fire(hook, ...args)` to call a hook.
 */
const install = (options = {}) => {
  const hooks = {}
  const container = {
    options: {
      srcDir: site,
      buildDir: join(site, '.nuxt'),
      dir: { layouts: 'layouts' },
      build: { transpile: [], templates: [] },
      layouts: {},
      plugins: [],
      ...options,
    },
    modules: [],
    templates: [],
    builds: [],
    addModule: (name) => container.modules.push(name),
    addTemplate: (template) => container.templates.push(template),
    extendBuild: (extend) => container.builds.push(extend),
    nuxt: { hook: (name, handler) => (hooks[name] = handler) },
    fire: (name, ...args) => hooks[name](...args),
  }
  themeModule.call(container)
  return container
}

/** The layouts Nuxt would build with, after the module has had its say. */
const layouts = (container) => {
  const templateVars = { layouts: {}, components: {} }
  container.fire('build:templates', { templateVars })
  return templateVars
}

/** The wrapper modules the module has added, without its other templates. */
const wrappers = (container) =>
  container.templates.filter(({ fileName }) => fileName.startsWith('druxt-theme-umami/'))

/** The theme's directory as a file in another directory imports it. */
const themeFrom = (directory) => relative(directory, theme).split(sep).join('/')

const siteLayout = (name) => {
  mkdirSync(join(site, 'layouts'), { recursive: true })
  writeFileSync(join(site, 'layouts', name), '')
}

test("carries the package's own details", () => {
  expect(themeModule.meta).toMatchObject({ name: 'druxt-theme-umami', main: 'module.js' })
})

test('adds the look, and has its own files built with the site', () => {
  const container = install()
  expect(container.modules).toEqual(['druxt-ui-mami'])
  expect(container.options.build.transpile).toEqual(['druxt-theme-umami', theme])
  expect(container.options.plugins).toEqual([
    join(theme, 'plugins/i18n.js'),
    join(theme, 'plugins/lang-switch.client.js'),
  ])
})

describe('language switch', () => {
  const scrollTemplate = (container) =>
    container.templates.find(({ fileName }) => fileName === 'router.scrollBehavior.js')

  test("keeps the scroll position on a language switch, in place of Nuxt's own scrolling", () => {
    const template = scrollTemplate(install())
    expect(template.src).toBe(join(theme, 'templates/router.scrollBehavior.js'))
    expect(template.options.switchModule).toBe(join(theme, 'utils/switch.mjs').split(sep).join('/'))
  })

  test('leaves the scrolling to a site that has its own', () => {
    mkdirSync(join(site, 'app'), { recursive: true })
    writeFileSync(join(site, 'app', 'router.scrollBehavior.js'), '')
    expect(scrollTemplate(install())).toBeUndefined()
  })

  test('leaves the scrolling to a site that configures its own', () => {
    const scrollBehavior = () => ({ x: 0, y: 0 })
    expect(scrollTemplate(install({ router: { scrollBehavior } }))).toBeUndefined()
  })
})

describe('components', () => {
  test('turns component discovery on where the site has not set it', () => {
    expect(install().options.components).toBe(true)
    expect(install({ components: false }).options.components).toBe(false)
    const dirs = ['~/components']
    expect(install({ components: dirs }).options.components).toBe(dirs)
  })

  test("registers its own below the site's, so a site file of the same name wins", () => {
    const blocks = '/site/node_modules/druxt-blocks/dist/components'
    const dirs = [{ path: join(site, 'components'), level: 0 }, { path: blocks }]
    install().fire('components:dirs', dirs)
    expect(dirs).toEqual([
      { path: join(site, 'components'), level: 0 },
      // Druxt's own blocks go last, below the theme's replacement for one.
      { path: blocks, level: 3 },
      { path: join(theme, 'components/druxt'), prefix: 'Druxt', level: 1 },
      { path: join(theme, 'components/app'), prefix: 'App', pathPrefix: false, level: 1 },
      { path: join(theme, 'overrides'), level: 2 },
    ])
  })
})

describe('wrappers', () => {
  const full = join(theme, 'components/druxt/entity/node/recipe/Full.vue')

  test('gives each component a module under the build directory', () => {
    const container = install()
    container.fire('components:extend', [
      { pascalName: 'DruxtEntityNodeRecipeFull', filePath: full },
      { pascalName: 'AppMobileDrawer', filePath: join(theme, 'components/app/MobileDrawer.vue') },
    ])
    expect(
      wrappers(container).map(({ src, fileName, options: { name } }) => [src, fileName, name])
    ).toEqual([
      [
        join(theme, 'templates/wrapper.js'),
        'druxt-theme-umami/DruxtEntityNodeRecipeFull.js',
        'DruxtEntityNodeRecipeFull',
      ],
      [
        join(theme, 'templates/wrapper.js'),
        'druxt-theme-umami/AppMobileDrawer.js',
        'AppMobileDrawer',
      ],
    ])
    expect(wrappers(container)[0].options.source()).toBe(
      `${themeFrom(
        join(site, '.nuxt', 'druxt-theme-umami')
      )}/components/druxt/entity/node/recipe/Full.vue`
    )
  })

  test("follows a component to the site's file when the site overrides it", () => {
    const container = install()
    container.fire('components:extend', [
      { pascalName: 'DruxtEntityNodeRecipeFull', filePath: full },
    ])
    const override = join(site, 'components/druxt/entity/node/recipe/Full.vue')
    container.fire('components:extend', [
      { pascalName: 'DruxtEntityNodeRecipeFull', filePath: override },
      { pascalName: 'DruxtMenuMain', filePath: join(theme, 'components/druxt/menu/Main.vue') },
    ])
    // One module for each name, however often the components are read.
    expect(wrappers(container).map(({ options: { name } }) => name)).toEqual([
      'DruxtEntityNodeRecipeFull',
      'DruxtMenuMain',
    ])
    expect(wrappers(container)[0].options.source()).toBe(
      '../../components/druxt/entity/node/recipe/Full.vue'
    )
  })

  test('points #wrappers at those modules', () => {
    const container = install()
    const config = { resolve: { alias: {} } }
    container.builds.forEach((extend) => extend(config))
    expect(config.resolve.alias).toEqual({
      '#wrappers': join(site, '.nuxt', 'druxt-theme-umami'),
    })
  })
})

describe('layouts', () => {
  const themeDefault = () => `${themeFrom(join(site, '.nuxt'))}/layouts/default.vue`
  const themeError = () => `${themeFrom(join(site, '.nuxt'))}/layouts/error.vue`

  test("are the theme's where the site has none", () => {
    expect(layouts(install())).toEqual({
      layouts: { default: themeDefault() },
      components: { ErrorPage: themeError() },
    })
  })

  test("are the site's own where it has them, whatever their extension", () => {
    siteLayout('default.vue')
    siteLayout('error.js')
    expect(layouts(install())).toEqual({
      layouts: { default: '../layouts/default.vue' },
      components: { ErrorPage: '../layouts/error.js' },
    })
  })

  test('follow a layout added to the site while Nuxt runs', () => {
    const container = install()
    expect(layouts(container).layouts.default).toBe(themeDefault())
    siteLayout('default.ts')
    expect(layouts(container).layouts.default).toBe('../layouts/default.ts')
  })

  test('replace the default layout DruxtSite adds for a site with none', () => {
    const container = install({
      layouts: { default: './layouts.default.vue' },
      build: {
        transpile: [],
        templates: [
          {
            src: '/site/node_modules/druxt-site/dist/layouts/default.vue',
            dst: 'layouts.default.vue',
          },
        ],
      },
    })
    expect(layouts(container).layouts.default).toBe(themeDefault())
  })

  test('leave a default layout the site has configured', () => {
    const container = install({
      layouts: { default: './layouts.mine.vue' },
      build: {
        transpile: [],
        templates: [{ src: '/site/modules/mine/layout.vue', dst: 'layouts.mine.vue' }],
      },
    })
    expect(layouts(container).layouts).toEqual({})
  })

  test('leave an error page the site has configured', () => {
    const container = install({ ErrorPage: '~/components/Oops.vue' })
    expect(layouts(container).components).toEqual({})
  })

  test('name a layout inside the build directory by a path that begins with a dot', () => {
    const container = install({ dir: { layouts: '.nuxt/generated' } })
    mkdirSync(join(site, '.nuxt/generated'), { recursive: true })
    writeFileSync(join(site, '.nuxt/generated/default.vue'), '')
    expect(layouts(container).layouts.default).toBe('./generated/default.vue')
  })
})
