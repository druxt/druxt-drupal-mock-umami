import { readFileSync } from 'fs'
import { resolve } from 'path'

// The mock's address inside the sandbox. The browser never sees it: every
// Drupal request goes through this site's own origin, proxied below.
const backend = 'http://127.0.0.1:3005'

// The Druxt logo, for the screen Nuxt shows while it builds.
const logo = readFileSync(resolve(__dirname, 'static/druxt.svg'))

// No pages/ directory: druxt-router's catch-all route renders every path, and
// the Umami layout's main content block renders that route, as the Umami demo
// does.
export default {
  target: 'server',
  telemetry: false,
  // Nuxt's loading screen, with the Druxt logo and its colours.
  build: {
    loadingScreen: {
      image: `data:image/svg+xml;base64,${logo.toString('base64')}`,
      colors: { client: '#108775', modern: '#108775', server: '#3498DB' },
    },
  },
  // druxt-theme-umami is the site's Druxt layer: the wrappers that render
  // Drupal's entities, fields, blocks and views with druxt-ui-mami's Umami*
  // components, the layouts and the words. A component in this site's own
  // components/ replaces the theme's of the same name, as
  // components/druxt/entity/node/recipe/Full.vue does.
  modules: ['druxt-site', 'druxt-theme-umami', '~/demo/module', '~/scripts/badge'],
  // Demo mode: the "Try this demo" card in the corner of the site, with things
  // to change. Set it to false for the site alone. DEMO.md has the same steps.
  demo: true,
  druxt: {
    baseUrl: backend,
    proxy: { api: true },
    // The query settings the Umami demo runs with, which its components
    // expect: an entity's fields follow its display (schema), so a teaser
    // gets its image.
    blocks: { query: { fields: [] } },
    entity: { components: { fields: false }, query: { schema: true } },
    menu: { query: { requiredOnly: true } },
    // The blocks and regions DruxtSite renders are the Umami theme's.
    site: { theme: 'umami' },
  },
  // Druxt proxies JSON:API and the Decoupled Router under each language's
  // prefix, which it reads from Drupal at build. Drupal's files are the site's
  // own to proxy.
  proxy: {
    '/sites/default/files': backend,
  },
}
