import assert from 'node:assert/strict'
import {
  browserFlags,
  defaultFlags,
  flagFor,
  DEFAULT_REGION,
  SVG_REGIONS,
} from '../theme-umami/utils/flag.mjs'

const region = (...args) => flagFor(...args).region

test('a regional tag for the language picks its flag', () => {
  assert.equal(region('en', ['en-AU', 'en']), 'AU')
  assert.equal(region('en', ['en-GB']), 'GB')
  assert.equal(region('en', ['en-US']), 'US')
  assert.equal(region('en', ['en-NZ']), 'NZ')
  assert.equal(region('es', ['es-MX']), 'MX')
  assert.equal(region('es', ['es-AR']), 'AR')
})

test('a script subtag before the region is skipped', () => {
  assert.equal(region('en', ['en-Latn-US']), 'US')
  assert.equal(region('es', ['es-Latn-MX']), 'MX')
  assert.equal(region('es', ['es-419']), 'ES')
})

test('an extension is not read as a region', () => {
  assert.equal(region('en', ['en-u-ca-gregory']), 'GB')
  assert.equal(region('en', ['en-Latn-u-ca-gregory']), 'GB')
  assert.equal(region('en', ['en-AU-u-ca-gregory']), 'AU')
})

test('every country with Spanish as its language has its time zones', () => {
  const zones = {
    'America/Guatemala': 'GT',
    'America/El_Salvador': 'SV',
    'America/Tegucigalpa': 'HN',
    'America/Managua': 'NI',
    'America/Costa_Rica': 'CR',
    'America/Panama': 'PA',
    'America/Havana': 'CU',
    'America/Santo_Domingo': 'DO',
    'America/Puerto_Rico': 'PR',
    'America/Caracas': 'VE',
    'America/Guayaquil': 'EC',
    'America/La_Paz': 'BO',
    'America/Asuncion': 'PY',
    'America/Montevideo': 'UY',
    'Africa/Malabo': 'GQ',
  }
  for (const [timeZone, code] of Object.entries(zones)) {
    assert.equal(region('es', ['es-MX'], { timeZone }), code)
  }
})

test('the first regional tag for the language wins', () => {
  assert.equal(region('en', ['es-MX', 'en-AU']), 'AU')
  assert.equal(region('es', ['es-MX', 'en-AU']), 'MX')
})

test('no region falls back to the language home country', () => {
  assert.equal(region('en', ['en']), 'GB')
  assert.equal(region('es', ['es']), 'ES')
  assert.equal(region('en', []), 'GB')
  assert.equal(region('en', undefined), 'GB')
  assert.deepEqual(DEFAULT_REGION, { en: 'GB', es: 'ES' })
})

test('a region with no flag falls back to the default', () => {
  assert.equal(region('en', ['en-ZZ']), 'GB')
  assert.equal(region('en', ['en-419']), 'GB')
})

test('the emoji is the regional indicator pair', () => {
  assert.equal(flagFor('en', ['en-AU']).emoji, '🇦🇺')
  assert.equal(flagFor('es', ['es']).emoji, '🇪🇸')
})

test('Windows gets an SVG where one ships, and the code otherwise', () => {
  assert.ok(SVG_REGIONS.includes('AU'))
  const au = flagFor('en', ['en-AU'], { windows: true })
  assert.equal(au.svg, true)
  assert.equal(au.fallback, false)
  const india = flagFor('en', ['en-IN'], { windows: true })
  assert.equal(india.region, 'IN')
  assert.equal(india.svg, false)
  assert.equal(india.fallback, true)
  const elsewhere = flagFor('en', ['en-IN'])
  assert.equal(elsewhere.svg, false)
  assert.equal(elsewhere.fallback, false)
})

test('the time zone names the country before the browser language does', () => {
  // Chrome in Australia commonly reports en-US.
  assert.equal(region('en', ['en-US'], { timeZone: 'Australia/Sydney' }), 'AU')
  assert.equal(region('en', ['en'], { timeZone: 'Australia/Perth' }), 'AU')
  assert.equal(region('en', ['en-US'], { timeZone: 'Pacific/Auckland' }), 'NZ')
  assert.equal(region('en', ['en-US'], { timeZone: 'Europe/London' }), 'GB')
  assert.equal(region('es', ['es'], { timeZone: 'America/Mexico_City' }), 'MX')
  assert.equal(region('es', ['es'], { timeZone: 'America/Argentina/Buenos_Aires' }), 'AR')
})

test('a time zone where the language is not spoken leaves the browser to decide', () => {
  // In Australia, Spanish keeps the browser's region or the default.
  assert.equal(region('es', ['es-MX'], { timeZone: 'Australia/Sydney' }), 'MX')
  assert.equal(region('es', ['en-AU'], { timeZone: 'Australia/Sydney' }), 'ES')
  assert.equal(region('en', ['en-AU'], { timeZone: 'Europe/Madrid' }), 'AU')
  assert.equal(region('en', ['en-AU'], { timeZone: 'Etc/UTC' }), 'AU')
  assert.equal(region('en', ['en-AU'], { timeZone: undefined }), 'AU')
})

describe('the flags for the switch', () => {
  test('before the browser is asked, each language has its home country', () => {
    expect(defaultFlags(['en', 'es'])).toEqual({
      en: { region: 'GB', emoji: '🇬🇧', svg: false },
      es: { region: 'ES', emoji: '🇪🇸', svg: false },
    })
  })

  test("the browser's languages, clock and platform decide the visitor's", () => {
    const win = {
      navigator: { languages: ['en-US', 'es-MX'], userAgentData: { platform: 'Windows' } },
      Intl: {
        DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: 'Australia/Sydney' }) }),
      },
    }
    expect(browserFlags(['en', 'es'], win)).toEqual({
      en: { region: 'AU', emoji: '🇦🇺', svg: true },
      es: { region: 'MX', emoji: '🇲🇽', svg: true },
    })
  })

  test('a country that would show as letters gets no flag', () => {
    const win = {
      navigator: { language: 'es-UY', platform: 'Win32' },
      Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({}) }) },
    }
    expect(browserFlags(['es'], win)).toEqual({ es: null })
  })

  test('a browser that names no time zone leaves its languages to decide', () => {
    const win = {
      navigator: { languages: ['en-NZ'] },
      Intl: {
        DateTimeFormat: () => {
          throw new Error('no Intl')
        },
      },
    }
    expect(browserFlags(['en'], win).en.region).toBe('NZ')
  })
})
