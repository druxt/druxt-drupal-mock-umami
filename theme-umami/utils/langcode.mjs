/** The languages this site serves, as Drupal prefixes them. */
export const LANGCODES = ['en', 'es']

/** The language a path is in, from its prefix; English when there is none. */
export const langcodeOf = (path) => (String(path || '').match(/^\/(en|es)(\/|$)/) || [])[1] || 'en'
