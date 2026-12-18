import { languageSwitch } from '../utils/switch.mjs'

/** The next painted frame, after Vue's own update. */
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))

/**
 * Resolves once the app is tall enough to keep the reader at `y` and has
 * stayed the same height for `quiet` ms, or after `ms`. The page's fields
 * and blocks fetch their own data after it comes in, so it grows, and can
 * shrink for a moment, before it settles. The app's own height, not the
 * body's, which is held.
 */
const settled = async (y, ms, quiet = 250) => {
  const app = document.getElementById('__nuxt') || document.body
  const until = performance.now() + ms
  let height = -1
  let since = performance.now()
  while (performance.now() < until) {
    if (app.offsetHeight !== height) {
      height = app.offsetHeight
      since = performance.now()
    } else if (height >= y + window.innerHeight && performance.now() - since >= quiet) {
      return
    }
    await frame()
  }
}

/**
 * A language switch fills Druxt's stores before its navigation goes ahead,
 * so the page in the new language renders from them, and the router keeps
 * the scroll position (templates/router.scrollBehavior.js).
 *
 * Nuxt still replaces the page component, and between taking the old one
 * out and putting the new one in, the document is only as tall as the
 * header and footer. The browser would clamp the scroll position to that,
 * so the body holds its height until the new page is tall enough to keep
 * the reader where they were. A failure to fill
 * the store only means the page fetches as it always has.
 */
export default ({ app, store }) => {
  // The switch in progress. One at a time: a second switch lets go of the
  // first before it takes its own.
  let hold = null
  const body = document.body

  const letGo = (which = hold) => {
    if (!which || which !== hold) return
    body.style.minHeight = which.minHeight
    body.style.overflowAnchor = ''
    hold = null
  }

  app.router.beforeEach(async (to, from, next) => {
    if (!languageSwitch.claim(to.path, from.path)) return next()
    letGo()
    const mine = { path: to.path, minHeight: body.style.minHeight, y: window.scrollY }
    hold = mine
    body.style.minHeight = `${document.documentElement.scrollHeight}px`
    // The browser's scroll anchoring would follow whatever is left while the
    // page is swapped, such as the footer, and move the page by the new
    // content's height when it comes in.
    body.style.overflowAnchor = 'none'
    try {
      // The routed entity in the new language: a recipe or an article. A
      // listing, such as the front page, renders from its view as it is.
      const route = await store.dispatch('druxtRouter/getRoute', to.path)
      const { type, uuid } = (route || {}).props || {}
      if ((route || {}).entity && type && uuid) {
        const prefix = `/${to.path.split('/')[1]}`
        await store.dispatch('druxt/getResource', { type, id: uuid, prefix })
      }
    } catch (e) {
      // The page fetches its own content, as after any navigation.
    }
    // Another switch may have started while this one fetched.
    if (hold !== mine) return next(false)
    next()
  })

  app.router.afterEach(async (to) => {
    const mine = hold
    if (!mine || mine.path !== to.path) return
    await app.router.app.$nextTick()
    await frame()
    // Hold on until the new page reaches the reader, for three seconds at
    // most.
    await settled(mine.y, 3000)
    letGo(mine)
  })

  // A navigation that doesn't complete lets go too.
  app.router.onError(() => letGo())
}
