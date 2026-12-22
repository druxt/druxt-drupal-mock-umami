import { fetchAhead, fill, stateOf, wanted, withPage } from '../theme-umami/utils/ahead.mjs'

const { jest } = import.meta

const recipe = (title, extra) => ({ data: { attributes: { title } }, ...extra })
const html = (state) =>
  `<html><script>window.__NUXT__=(function(a){return {state:${JSON.stringify(state)},a:a}}(1));</script></html>`

const PAGE = {
  druxt: {
    collections: {},
    resources: {
      'node--recipe': { r1: { es: recipe('Receta') } },
      'file--file': { f1: { es: {} } },
      'taxonomy_term--tags': { t1: { es: {} } },
    },
  },
  druxtRouter: { route: { label: 'Receta' }, routes: { '/es/r': { label: 'Receta' } } },
}

const fakeStore = (state) => ({
  state,
  replaceState: jest.fn(function (next) {
    this.state = next
  }),
  dispatch: jest.fn(async () => ({})),
})

const HELD = () => ({
  druxt: { collections: {}, resources: { 'node--recipe': { r1: { en: recipe('Recipe') } } } },
  druxtRouter: { route: { label: 'Recipe' }, routes: {} },
  demo: { open: true },
})

describe("filling the store with another page's data", () => {
  test('adds what is missing, and leaves what is held as the same object', () => {
    const held = { en: recipe('Recipe'), list: [1] }
    const filled = fill(held, { en: recipe('Other'), es: recipe('Receta'), list: [2] })
    expect(filled.es.data.attributes.title).toBe('Receta')
    expect(filled.en).toBe(held.en)
    expect(filled.list).toBe(held.list)
    expect(held.es).toBeUndefined()
    expect(fill(held, { en: recipe('Other') })).toBe(held)
  })

  test('takes a whole resource over one with only some fields, and not the reverse', () => {
    const some = recipe('Some', { _druxt_partial: 1 })
    const whole = recipe('Whole', { _druxt_full: 1 })
    expect(fill(some, whole)).toBe(whole)
    expect(fill(whole, some).data).toBe(whole.data)
  })

  test("keeps the page showing: the active route, and the site's own state", () => {
    const state = HELD()
    const next = withPage(state, PAGE)
    expect(next.druxtRouter.route).toBe(state.druxtRouter.route)
    expect(next.druxtRouter.routes['/es/r']).toEqual({ label: 'Receta' })
    expect(next.demo).toBe(state.demo)
    expect(Object.keys(next.druxt.resources['node--recipe'].r1)).toEqual(['en', 'es'])
  })
})

describe("reading a page's data", () => {
  test('finds the state Nuxt wrote into the HTML', () => {
    expect(stateOf(html(PAGE))).toEqual(PAGE)
  })

  test('is undefined for a page without one', () => {
    expect(stateOf('<html><script>var a = 1</script></html>')).toBeUndefined()
  })

  test('names the content and images to fetch whole', () => {
    expect(wanted(PAGE)).toEqual([
      { type: 'node--recipe', id: 'r1' },
      { type: 'file--file', id: 'f1' },
    ])
    expect(wanted(undefined)).toEqual([])
  })
})

describe('fetching a page ahead', () => {
  test('fills the store, then fetches its content whole, once', async () => {
    const store = fakeStore(HELD())
    const fetch = jest.fn(async () => ({ ok: true, text: async () => html(PAGE) }))
    const ahead = fetchAhead({ store, fetch })
    await Promise.all([ahead('/es/r'), ahead('/es/r')])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(store.state.druxt.resources['node--recipe'].r1.es).toEqual(recipe('Receta'))
    expect(store.dispatch.mock.calls).toEqual([
      ['druxt/getResource', { type: 'node--recipe', id: 'r1', prefix: 'es' }],
      ['druxt/getResource', { type: 'file--file', id: 'f1', prefix: 'es' }],
    ])
  })

  test('leaves the store alone when the page has an error or no data', async () => {
    const store = fakeStore(HELD())
    await fetchAhead({ store, fetch: async () => ({ ok: false }) })('/es/r')
    await fetchAhead({ store, fetch: async () => ({ ok: true, text: async () => '' }) })('/es/r')
    expect(store.replaceState).not.toHaveBeenCalled()
  })

  test.each([
    ['failed', () => Promise.reject(new Error('offline'))],
    ['got an error', async () => ({ ok: false })],
    ['got a page with no data', async () => ({ ok: true, text: async () => '' })],
  ])('asks again after a request that %s', async (_, answer) => {
    const fetch = jest.fn(answer)
    const ahead = fetchAhead({ store: fakeStore(HELD()), fetch })
    await ahead('/es/r')
    await ahead('/es/r')
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
