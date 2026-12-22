const fs = require('fs')
const path = require('path')

const r = (...parts) => path.resolve(__dirname, ...parts)
const slashes = (file) => file.split(path.sep).join('/')

/**
 * DruxtThemeUmami: the Umami demo as a Druxt theme for a Nuxt 2 site.
 *
 * Adds druxt-ui-mami, for the look and the `Umami*` components, then this
 * theme's Druxt wrappers, its `App*` components, its layouts, its words and
 * its language switch.
 *
 * Everything the theme adds gives way to the site:
 * - Its components are registered at level 1. @nuxt/components keeps the
 *   lowest level for a name, and the site's own `~/components` is level 0,
 *   so a site file with the same name, such as
 *   `components/druxt/entity/node/recipe/Full.vue`, wins.
 * - Its layouts are added only where the site has no layout of that name.
 *
 * Add it after `druxt-site` in `modules`.
 */
module.exports = function DruxtThemeUmamiModule() {
  const { options } = this

  this.addModule('druxt-ui-mami')

  // The theme's files are Vue and ES modules. Transpiled by package name,
  // for imports such as `druxt-theme-umami/utils/lang`, and by path, for
  // an install that links to a folder outside node_modules.
  options.build.transpile.push('druxt-theme-umami', __dirname)

  // The wrappers, named as Druxt looks for them, by path:
  // components/druxt/entity/node/recipe/Full.vue is DruxtEntityNodeRecipeFull.
  // components/app/ is flattened: components/app/MobileDrawer.vue is
  // AppMobileDrawer. The site's `~/components`, at level 0, gives the same
  // names to the same paths.
  options.components = options.components ?? true
  this.nuxt.hook('components:dirs', (dirs) => {
    // The lowest level wins a name: the site's, the theme's, then Druxt's own.
    for (const dir of dirs) {
      if (slashes(String(dir.path)).includes('/druxt-blocks/')) dir.level = 3
    }
    dirs.push(
      { path: r('components/druxt'), prefix: 'Druxt', level: 1 },
      { path: r('components/app'), prefix: 'App', pathPrefix: false, level: 1 },
      // In place of druxt-blocks' component of the name.
      { path: r('overrides'), level: 2 }
    )
  })

  // `#wrappers/<Name>` is the component @nuxt/components resolved for that
  // name, the site's or the theme's, so a theme wrapper that extends another
  // extends the site's override where there is one. One module per name,
  // under the build directory, rewritten whenever a component file is added
  // or removed. A name first seen while Nuxt runs gets its module then.
  const wrappersDir = path.join(options.buildDir, 'druxt-theme-umami')
  const resolved = {}
  const templated = new Set()
  this.nuxt.hook('components:extend', (components) => {
    for (const { pascalName, filePath } of components) {
      resolved[pascalName] = filePath
    }
    for (const name of Object.keys(resolved)) {
      if (templated.has(name)) continue
      templated.add(name)
      this.addTemplate({
        src: r('templates/wrapper.js'),
        fileName: `druxt-theme-umami/${name}.js`,
        // An import's path has forward slashes, on Windows too.
        options: { name, source: () => slashes(path.relative(wrappersDir, resolved[name])) },
      })
    }
  })
  this.extendBuild((config) => {
    config.resolve.alias['#wrappers'] = wrappersDir
  })

  // The layouts, unless the site has its own of the same name, or has
  // configured one. DruxtSite's default layout, which it adds for a site with
  // no layouts of its own, is the one this theme replaces.
  const siteLayouts = path.resolve(options.srcDir, options.dir.layouts)
  const siteLayout = (name) =>
    ['vue', 'js', 'ts']
      .map((ext) => path.join(siteLayouts, `${name}.${ext}`))
      .find((file) => fs.existsSync(file))
  const fromDruxtSite = (layout) =>
    options.build.templates.some(
      ({ src, dst }) => `./${dst}` === layout && slashes(String(src)).includes('/druxt-site/')
    )
  const configured = options.layouts.default
  const theme = {
    default: (!configured || fromDruxtSite(configured)) && r('layouts/default.vue'),
    error: !options.ErrorPage && r('layouts/error.vue'),
  }
  // The app imports each one by its path from the build directory.
  const fromBuild = (file) => {
    const relative = slashes(path.relative(options.buildDir, file))
    return relative.startsWith('.') ? relative : `./${relative}`
  }
  // Nuxt reads the layouts again whenever a layout file is added or removed.
  // This decides each time, from the site's files as they are then, so a
  // layout added to or removed from the site's layouts directory while
  // developing takes effect with no restart.
  this.nuxt.hook('build:templates', ({ templateVars }) => {
    if (theme.default)
      templateVars.layouts.default = fromBuild(siteLayout('default') || theme.default)
    if (theme.error)
      templateVars.components.ErrorPage = fromBuild(siteLayout('error') || theme.error)
  })

  // The frontend's own words, in English and Spanish.
  options.plugins.push(r('plugins/i18n.js'))

  // Changing language keeps the reader where they were: the router fills
  // the store before it goes, and keeps the scroll position. A site with
  // its own app/router.scrollBehavior.js, or router.scrollBehavior in its
  // config, keeps that.
  options.plugins.push(r('plugins/lang-switch.client.js'))
  const appDir = path.resolve(options.srcDir, (options.dir || {}).app || 'app')
  const ownScroll =
    (options.router || {}).scrollBehavior ||
    fs.existsSync(path.join(appDir, 'router.scrollBehavior.js'))
  if (!ownScroll) {
    this.addTemplate({
      src: r('templates/router.scrollBehavior.js'),
      fileName: 'router.scrollBehavior.js',
      options: { switchModule: slashes(r('utils/switch.mjs')) },
    })
  }
}

module.exports.meta = require('./package.json')
