import { langcodeOf } from './langcode.mjs'

/**
 * The page in the other language, fetched before the reader asks for it.
 *
 * A generated Nuxt site downloads the page behind a link while the link is
 * on screen, so a click has nothing to wait for. A site served live, as this
 * one is so its files can be edited, has no such download. The server does
 * write a page's data into its HTML, though, so this reads the HTML of the
 * page in the other language and adds its data to Druxt's stores. The switch
 * then renders from them.
 */

/** What each of Druxt's stores holds by language or path, and no more. */
const HELD = {
  druxt: ['collections', 'resources'],
  'druxt/views': ['results'],
  druxtMenu: ['entities', 'loaded'],
  druxtRouter: ['routes'],
  druxtSchema: ['labels', 'schemas'],
}

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value)

/**
 * `held` with what only `page` has added. What is already held stays as it
 * is, the same object where nothing was added, so nothing using it renders
 * again. A whole resource takes the place of one with only some fields.
 */
export const fill = (held, page) => {
  if (held === undefined) return page
  if (!isObject(held) || !isObject(page)) return held
  if (page._druxt_full && !held._druxt_full) return page
  let filled = held
  for (const key of Object.keys(page)) {
    const value = fill(held[key], page[key])
    if (value === held[key]) continue
    if (filled === held) filled = { ...held }
    filled[key] = value
  }
  return filled
}

/** The store's state, with the data of another page added. */
export const withPage = (state, page) => {
  const next = { ...state }
  for (const [name, parts] of Object.entries(HELD)) {
    if (!state[name] || !(page || {})[name]) continue
    next[name] = { ...state[name] }
    for (const part of parts) next[name][part] = fill(state[name][part], page[name][part])
  }
  return next
}

/** The state Nuxt wrote into a page's HTML, or undefined without one. */
export const stateOf = (html) => {
  const [, script] = /<script>(window\.__NUXT__=[\s\S]*?)<\/script>/.exec(html) || []
  if (!script) return undefined
  // The page's own script, from this site, as the browser runs it on a visit.
  const page = {}
  new Function('window', script)(page)
  return (page.__NUXT__ || {}).state
}

/**
 * The page's content and images, which the server holds with only the fields
 * it rendered. The browser asks for more of them, so each is fetched whole.
 */
export const wanted = (page) =>
  Object.entries(((page || {}).druxt || {}).resources || {})
    .filter(([type]) => /^(node|file)--/.test(type))
    .flatMap(([type, held]) => Object.keys(held).map((id) => ({ type, id })))

/**
 * Fetches each page once and adds its data to the store. A page that could
 * not be read is asked for again the next time.
 *
 * @param {object} context
 * @param {object} context.store - The app's Vuex store.
 * @param {Function} context.fetch - The browser's fetch.
 * @returns {Function} Takes a path. Resolves once its data is in, or it failed.
 */
export const fetchAhead = ({ store, fetch }) => {
  const asked = new Map()
  return (path) => {
    if (!asked.has(path)) {
      asked.set(
        path,
        (async () => {
          try {
            const response = await fetch(path)
            const page = response.ok && stateOf(await response.text())
            if (!page) return void asked.delete(path)
            store.replaceState(withPage(store.state, page))
            const prefix = langcodeOf(path)
            await Promise.all(
              wanted(page).map(({ type, id }) =>
                store.dispatch('druxt/getResource', { type, id, prefix })
              )
            )
          } catch (e) {
            // The switch fetches the page's data itself, as it would have.
            asked.delete(path)
          }
        })()
      )
    }
    return asked.get(path)
  }
}
