import { fetchAhead } from '../utils/ahead.mjs'
import { holdOnSwitch } from '../utils/hold.mjs'
import { langcodeOf } from '../utils/langcode.mjs'
import { languageSwitch } from '../utils/switch.mjs'

/** How long, in ms, a page is left alone before the next is fetched. */
const SETTLED = 1000

export default ({ app, store }) => {
  // Changing language keeps the reader's place: see utils/hold.mjs.
  holdOnSwitch({
    router: app.router,
    store,
    nextTick: () => app.router.app.$nextTick(),
    doc: document,
    win: window,
  })

  // The page's other language is fetched once the page has settled, so
  // changing to it has nothing to wait for: see utils/ahead.mjs.
  const ahead = fetchAhead({ store, fetch: (path) => window.fetch(path) })
  let timer
  languageSwitch.onOffer = (paths) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const current = langcodeOf(app.router.currentRoute.path)
      for (const [code, path] of Object.entries(paths)) if (code !== current) ahead(path)
    }, SETTLED)
  }
}
