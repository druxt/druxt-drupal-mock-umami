import { langcodeOf } from './langcode.mjs'
import { languageSwitch } from './switch.mjs'

/**
 * A language switch fills Druxt's stores before its navigation goes ahead,
 * so the page in the new language renders from them, and the router keeps
 * the scroll position (templates/router.scrollBehavior.js).
 *
 * Nuxt still replaces the page component, and between taking the old one
 * out and putting the new one in, the document is only as tall as the
 * header and footer. The browser would clamp the scroll position to that,
 * so the body holds its height until the new page is tall enough to keep
 * the reader where they were. A store that fails to fill, or takes longer
 * than the hold, only means the page fetches as it always has.
 *
 * @param {object} context
 * @param {object} context.router - The app's Vue Router 3.
 * @param {object} context.store - The app's Vuex store.
 * @param {Function} context.nextTick - Resolves after Vue's next update.
 * @param {Document} context.doc - The document.
 * @param {Window} context.win - The window.
 * @param {number} [context.quiet] - How long, in ms, the page's height must
 *   stay the same before it counts as settled.
 * @param {number} [context.max] - The longest, in ms, the height is held.
 */
export function holdOnSwitch({ router, store, nextTick, doc, win, quiet = 250, max = 3000 }) {
  /** The next painted frame, after Vue's own update. */
  const frame = () => new Promise((resolve) => win.requestAnimationFrame(resolve))

  /**
   * Resolves once the app is tall enough to keep the reader at `y` and has
   * stayed the same height for `quiet` ms, or at `until`. The page's fields
   * and blocks fetch their own data after it comes in, so it grows, and can
   * shrink for a moment, before it settles. The app's own height, not the
   * body's, which is held.
   */
  const settled = async ({ y, until }) => {
    const app = doc.getElementById('__nuxt') || doc.body
    let height = -1
    let since = performance.now()
    while (performance.now() < until) {
      if (app.offsetHeight !== height) {
        height = app.offsetHeight
        since = performance.now()
      } else if (height >= y + win.innerHeight && performance.now() - since >= quiet) {
        return
      }
      await frame()
    }
  }

  /** Resolves with the work, or at `until`, whichever is first. */
  const by = (until, work) => {
    let timer
    const late = new Promise((resolve) => {
      timer = setTimeout(resolve, until - performance.now())
    })
    return Promise.race([work, late]).finally(() => clearTimeout(timer))
  }

  /**
   * Fills the store with the routed entity in the new language: a recipe or
   * an article. A listing, such as the front page, renders from its view.
   */
  const fill = async (path) => {
    const route = await store.dispatch('druxtRouter/getRoute', path)
    const { type, uuid } = (route || {}).props || {}
    if (!(route || {}).entity || !type || !uuid) return
    // Druxt keeps each language's copy under its langcode.
    await store.dispatch('druxt/getResource', { type, id: uuid, prefix: langcodeOf(path) })
  }

  // The switch in progress. One at a time: any other navigation lets go of
  // it, and a second switch takes its own.
  let hold = null
  const body = doc.body

  const letGo = (which = hold) => {
    if (!which || which !== hold) return
    clearTimeout(which.timer)
    body.style.minHeight = which.minHeight
    body.style.overflowAnchor = ''
    hold = null
  }

  router.beforeEach(async (to, from, next) => {
    letGo()
    if (!languageSwitch.claim(to.path, from.path)) return next()
    const mine = {
      path: to.path,
      minHeight: body.style.minHeight,
      y: win.scrollY,
      until: performance.now() + max,
    }
    hold = mine
    body.style.minHeight = `${doc.documentElement.scrollHeight}px`
    // The browser's scroll anchoring would follow whatever is left while the
    // page is swapped, such as the footer, and move the page by the new
    // content's height when it comes in.
    body.style.overflowAnchor = 'none'
    try {
      await by(mine.until, fill(to.path))
    } catch (e) {
      // The page fetches its own content, as after any navigation.
    }
    // Another navigation may have started while this one fetched. A link to
    // the page showing never reaches this guard: Vue Router makes it the
    // pending navigation, rejects it as a duplicate, and this switch is
    // cancelled with no afterEach or onError to let go.
    if (hold !== mine || router.history.pending !== to) {
      letGo(mine)
      return next(false)
    }
    // Another guard can still stop the navigation, with no afterEach or onError.
    mine.timer = setTimeout(() => letGo(mine), mine.until - performance.now())
    next()
  })

  router.afterEach(async (to) => {
    const mine = hold
    if (!mine || mine.path !== to.path) return
    await nextTick()
    await frame()
    // Hold on until the new page reaches the reader.
    await settled(mine)
    letGo(mine)
  })

  // A navigation that doesn't complete lets go too.
  router.onError(() => letGo())
}
