import { langcodeOf } from './langcode.mjs'

/**
 * The language links of the page that is showing, and the switch under way:
 * a navigation to one of those links in another language is the same page
 * in that language. The router fills the store before it goes, and keeps
 * the scroll position (plugins/lang-switch.client.js and
 * templates/router.scrollBehavior.js).
 */
export const languageSwitch = {
  paths: {},
  path: null,
  /** Told of the links whenever they change. */
  onOffer: null,

  /** The page's language links, from the switch that shows them. */
  offer(paths) {
    this.paths = { ...paths }
    if (this.onOffer) this.onOffer(this.paths)
  },

  /** Whether a navigation is a language switch, which it then is until taken. */
  claim(to, from) {
    const code = langcodeOf(to)
    const hit = code !== langcodeOf(from) && this.paths[code] === to
    this.path = hit ? to : null
    return hit
  },

  /** Whether the navigation to `path` is the switch claimed. Answers once. */
  take(path) {
    const hit = this.path === path
    this.path = null
    return hit
  },

  /**
   * Whether the router keeps the scroll position for the navigation to
   * `path`: a language switch does, unless the browser has a position saved
   * for it, as on Back and Forward.
   */
  keeps(path, savedPosition) {
    return this.take(path) && !savedPosition
  },
}
