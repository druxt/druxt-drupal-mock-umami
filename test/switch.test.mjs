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
