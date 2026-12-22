import { languageSwitch } from '../theme-umami/utils/switch.mjs'

beforeEach(() => {
  languageSwitch.offer({ en: '/en/recipes/crema-catalana', es: '/es/recetas/crema-catalana' })
  languageSwitch.path = null
})

describe('a language switch', () => {
  test("is a navigation to the page's own link in another language", () => {
    expect(languageSwitch.claim('/es/recetas/crema-catalana', '/en/recipes/crema-catalana')).toBe(
      true
    )
    expect(languageSwitch.take('/es/recetas/crema-catalana')).toBe(true)
  })

  test('is taken once, by the navigation it names', () => {
    languageSwitch.claim('/es/recetas/crema-catalana', '/en/recipes/crema-catalana')
    expect(languageSwitch.take('/en/articles')).toBe(false)
    expect(languageSwitch.take('/es/recetas/crema-catalana')).toBe(false)
  })

  test('is not a link to another page, in the same language or another', () => {
    expect(languageSwitch.claim('/en/articles', '/en/recipes/crema-catalana')).toBe(false)
    expect(languageSwitch.claim('/es/articles', '/en/recipes/crema-catalana')).toBe(false)
    expect(languageSwitch.take('/es/articles')).toBe(false)
  })

  test('is not a visit to the link in the language already showing', () => {
    expect(languageSwitch.claim('/en/recipes/crema-catalana', '/en/recipes/crema-catalana')).toBe(
      false
    )
  })

  test('follows the links the page offers', () => {
    languageSwitch.offer({ en: '/en', es: '/es' })
    expect(languageSwitch.claim('/en', '/es')).toBe(true)
    expect(languageSwitch.claim('/es/recetas/crema-catalana', '/en/recipes/crema-catalana')).toBe(
      false
    )
  })
})

describe('the language links', () => {
  afterEach(() => {
    languageSwitch.onOffer = null
  })

  test('are told to whoever listens for them', () => {
    const heard = []
    languageSwitch.onOffer = (paths) => heard.push(paths)
    languageSwitch.offer({ en: '/en', es: '/es' })
    expect(heard).toEqual([{ en: '/en', es: '/es' }])
  })
})

describe('the scroll position', () => {
  test('stays where it is for a language switch', () => {
    languageSwitch.claim('/es/recetas/crema-catalana', '/en/recipes/crema-catalana')
    expect(languageSwitch.keeps('/es/recetas/crema-catalana')).toBe(true)
  })

  test('is the saved one on Back or Forward, even to the other language', () => {
    languageSwitch.claim('/es/recetas/crema-catalana', '/en/recipes/crema-catalana')
    expect(languageSwitch.keeps('/es/recetas/crema-catalana', { x: 0, y: 1200 })).toBe(false)
    expect(languageSwitch.path).toBeNull()
  })

  test('is left to the router for any other navigation', () => {
    expect(languageSwitch.keeps('/en/articles')).toBe(false)
  })
})
