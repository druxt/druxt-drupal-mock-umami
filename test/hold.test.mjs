import { holdOnSwitch } from '../theme-umami/utils/hold.mjs'
import { languageSwitch } from '../theme-umami/utils/switch.mjs'

const EN = '/en/recipes/crema-catalana'
const ES = '/es/recetas/crema-catalana'

/** A router that runs its guards the way Vue Router 3 does, one at a time. */
const fakeRouter = () => {
  const hooks = { before: [], after: [], error: [] }
  const history = { pending: null }
  return {
    hooks,
    history,
    beforeEach: (fn) => hooks.before.push(fn),
    afterEach: (fn) => hooks.after.push(fn),
    onError: (fn) => hooks.error.push(fn),
    /** Runs the guard, and resolves with what it passed to next. */
    guard: (to, from) =>
      new Promise((resolve) => {
        history.pending = { path: to }
        hooks.before[0](history.pending, { path: from }, resolve)
      }),
    /**
     * A link to the page that is showing: Vue Router makes it the pending
     * navigation, then rejects it as a duplicate before any guard runs.
     */
    duplicate: (path) => (history.pending = { path }),
    after: (to) => Promise.all(hooks.after.map((fn) => fn({ path: to }))),
  }
}

const setup = ({ dispatch = async () => ({}), app = { offsetHeight: 4000 }, max } = {}) => {
  const body = { style: { minHeight: '', overflowAnchor: '' } }
  const doc = {
    body,
    documentElement: { scrollHeight: 4000 },
    getElementById: () => app,
  }
  const win = { scrollY: 1200, innerHeight: 800, requestAnimationFrame: (fn) => setTimeout(fn, 0) }
  const router = fakeRouter()
  holdOnSwitch({
    router,
    store: { dispatch },
    nextTick: async () => {},
    doc,
    win,
    quiet: 0,
    max,
  })
  return { router, body }
}

beforeEach(() => {
  languageSwitch.offer({ en: EN, es: ES })
})

describe('a language switch', () => {
  test('holds the page at its height until the new page has settled', async () => {
    const { router, body } = setup()
    const next = router.guard(ES, EN)
    expect(body.style.minHeight).toBe('4000px')
    expect(body.style.overflowAnchor).toBe('none')
    expect(await next).toBeUndefined()
    await router.after(ES)
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
  })

  test('fills the store with the routed entity in the new language first', async () => {
    const calls = []
    const dispatch = async (action, arg) => {
      calls.push([action, arg])
      return action === 'druxtRouter/getRoute'
        ? { entity: {}, props: { type: 'node--recipe', uuid: 'u1' } }
        : {}
    }
    const { router } = setup({ dispatch })
    await router.guard(ES, EN)
    expect(calls).toEqual([
      ['druxtRouter/getRoute', ES],
      ['druxt/getResource', { type: 'node--recipe', id: 'u1', prefix: 'es' }],
    ])
  })

  test('lets go when another navigation takes over while it fetches', async () => {
    let release
    const dispatch = () => new Promise((resolve) => (release = resolve))
    const { router, body } = setup({ dispatch })
    const pending = router.guard(ES, EN)
    expect(body.style.minHeight).toBe('4000px')
    await router.guard('/es/articles', ES)
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
    release({})
    expect(await pending).toBe(false)
  })

  test('lets go when a link to the page showing cancels it while it fetches', async () => {
    let release
    const dispatch = () => new Promise((resolve) => (release = resolve))
    const { router, body } = setup({ dispatch })
    const pending = router.guard(ES, EN)
    router.duplicate(EN)
    release({})
    expect(await pending).toBe(false)
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
  })

  test('lets go when the navigation fails', async () => {
    const { router, body } = setup({ dispatch: () => new Promise(() => {}) })
    router.guard(ES, EN)
    router.hooks.error[0](new Error('aborted'))
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
  })

  test('leaves any other navigation alone', async () => {
    const { router, body } = setup()
    expect(await router.guard('/en/articles', EN)).toBeUndefined()
    expect(body.style.minHeight).toBe('')
  })
})

describe('a switch that cannot fill the store', () => {
  test('goes ahead, and the page fetches its own content', async () => {
    const { router } = setup({
      dispatch: async () => {
        throw new Error('offline')
      },
    })
    expect(await router.guard(ES, EN)).toBeUndefined()
  })

  test('goes ahead for a page that is not an entity, such as a listing', async () => {
    const calls = []
    const { router } = setup({ dispatch: async (action) => calls.push(action) && null })
    expect(await router.guard(ES, EN)).toBeUndefined()
    expect(calls).toEqual(['druxtRouter/getRoute'])
  })
})

describe('the hold', () => {
  test('lets go after the longest wait when the page stays too short', async () => {
    const { router, body } = setup({ app: { offsetHeight: 100 }, max: 20 })
    await router.guard(ES, EN)
    await router.after(ES)
    expect(body.style.minHeight).toBe('')
  })

  test('covers the wait for the store, and the page then fetches its own content', async () => {
    const { router, body } = setup({
      dispatch: () => new Promise(() => {}),
      app: { offsetHeight: 100 },
      max: 20,
    })
    expect(await router.guard(ES, EN)).toBeUndefined()
    await router.after(ES)
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
  })

  test('ends by itself when the navigation stops after the wait for the store', async () => {
    const { router, body } = setup({ max: 20 })
    // A later guard calls next(false): neither afterEach nor onError runs.
    expect(await router.guard(ES, EN)).toBeUndefined()
    expect(body.style.minHeight).toBe('4000px')
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(body.style).toEqual({ minHeight: '', overflowAnchor: '' })
  })

  test('is not touched when another page finishes loading', async () => {
    const { router, body } = setup({ dispatch: () => new Promise(() => {}) })
    router.guard(ES, EN)
    await router.after('/en/articles')
    expect(body.style.minHeight).toBe('4000px')
  })
})
