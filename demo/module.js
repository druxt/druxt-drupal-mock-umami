const path = require('path')

const r = (...parts) =>
  path
    .resolve(__dirname, ...parts)
    .split(path.sep)
    .join('/')

/**
 * Demo mode: a guide in the corner of the site, with things to try.
 *
 * The guide is not part of the theme or the site's layout. A plugin adds it to
 * the page in the browser, after the site has drawn, so a site with demo mode
 * off is the same site with nothing left behind.
 *
 * Turn it off with `demo: false` in nuxt.config.js. To remove it for good,
 * delete that line, this module from `modules`, and the demo/ directory.
 */
module.exports = function DemoModule() {
  const { options } = this
  if (options.demo === false) return

  // Guide.vue is built with the site.
  options.build.transpile.push(__dirname)

  this.addPlugin({
    src: r('plugin.js'),
    fileName: 'demo-guide.client.js',
    mode: 'client',
    options: { guide: r('Guide.vue'), canOpen: !!options.dev },
  })

  // While the site runs for editing, the card's "Open in the editor" button
  // asks the server to open a step's file. A built site has no editor to open.
  if (options.dev) {
    const { opener } = require('./open')
    this.addServerMiddleware({ path: '/_demo/open', handler: opener({ cwd: options.rootDir }) })
  }
}
