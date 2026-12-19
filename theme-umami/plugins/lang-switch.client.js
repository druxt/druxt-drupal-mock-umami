import { holdOnSwitch } from '../utils/hold.mjs'

// Changing language keeps the reader's place: see utils/hold.mjs.
export default ({ app, store }) =>
  holdOnSwitch({
    router: app.router,
    store,
    nextTick: () => app.router.app.$nextTick(),
    doc: document,
    win: window,
  })
