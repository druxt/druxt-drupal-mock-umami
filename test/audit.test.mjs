import { advisories, compare, rewritten, through, verdict } from '../tools/audit.mjs'

/** A lock file: the site and its theme, and what each brings in. */
const lock = {
  packages: {
    '': { dependencies: { nuxt: '2', site: '1', theme: '1' } },
    theme: { dependencies: { words: '8' }, peerDependencies: { nuxt: '2' } },
    'node_modules/theme': { link: true, resolved: 'theme' },
    'node_modules/nuxt': { dependencies: { builder: '1' }, optionalDependencies: { watcher: '1' } },
    'node_modules/builder': { dependencies: { tar: '6', builder: '1' } },
    'node_modules/watcher': { dependencies: { missing: '1' } },
    'node_modules/tar': {},
    'node_modules/site': { dependencies: { http: '1' } },
    'node_modules/http': { dependencies: { client: '0.21' }, peerDependencies: { nuxt: '2' } },
    'node_modules/http/node_modules/client': {},
    'node_modules/client': {},
    'node_modules/words': {},
    'node_modules/look': { peerDependencies: { nuxt: '2' } },
  },
}

const advisory = (id, name, severity, title = `${name} does something`) => ({
  source: 1,
  name,
  title,
  severity,
  url: `https://github.com/advisories/${id}`,
})

/** A report as `npm audit --json` writes it. */
const report = {
  vulnerabilities: {
    tar: {
      nodes: ['node_modules/tar'],
      via: [advisory('GHSA-tar1', 'tar', 'high'), advisory('GHSA-tar2', 'tar', 'critical')],
    },
    builder: { nodes: ['node_modules/builder'], via: ['tar'] },
    client: {
      nodes: ['node_modules/http/node_modules/client'],
      via: [advisory('GHSA-cli1', 'client', 'high'), advisory('GHSA-cli2', 'client', 'moderate')],
    },
    words: { nodes: ['node_modules/words'], via: [advisory('GHSA-wor1', 'words', 'low')] },
  },
}

describe('through', () => {
  test('names the direct dependency that brings a package in', () => {
    expect(through(lock, ['node_modules/tar'])).toEqual(['nuxt'])
    expect(through(lock, ['node_modules/http/node_modules/client'])).toEqual(['site'])
  })

  test("names a workspace's dependency, as the workspace is the project's own", () => {
    expect(through(lock, ['node_modules/words'])).toEqual(['words'])
  })

  test('names a direct dependency as itself', () => {
    expect(through(lock, ['node_modules/nuxt'])).toEqual(['nuxt'])
  })

  test('does not follow a peer, which the project supplies', () => {
    expect(through(lock, ['node_modules/nuxt'])).not.toContain('site')
  })

  test('names every one, sorted, for several install paths', () => {
    expect(through(lock, ['node_modules/words', 'node_modules/tar', 'node_modules/site'])).toEqual([
      'nuxt',
      'site',
      'words',
    ])
  })

  test('names none for a package nothing asks for, or with no lock file', () => {
    expect(through(lock, ['node_modules/client'])).toEqual([])
    expect(through(lock, ['node_modules/look'])).toEqual([])
    expect(through({}, ['node_modules/tar'])).toEqual([])
  })
})

describe('advisories', () => {
  test('lists each advisory once, by package and id, with what brings it in', () => {
    expect(advisories(report, lock)).toEqual([
      {
        id: 'GHSA-cli1',
        package: 'client',
        severity: 'high',
        title: 'client does something',
        through: ['site'],
      },
      {
        id: 'GHSA-cli2',
        package: 'client',
        severity: 'moderate',
        title: 'client does something',
        through: ['site'],
      },
      {
        id: 'GHSA-tar1',
        package: 'tar',
        severity: 'high',
        title: 'tar does something',
        through: ['nuxt'],
      },
      {
        id: 'GHSA-tar2',
        package: 'tar',
        severity: 'critical',
        title: 'tar does something',
        through: ['nuxt'],
      },
      {
        id: 'GHSA-wor1',
        package: 'words',
        severity: 'low',
        title: 'words does something',
        through: ['words'],
      },
    ])
  })

  test('reads a report with nothing in it', () => {
    expect(advisories({})).toEqual([])
    expect(advisories({ vulnerabilities: { tar: {} } })).toEqual([])
  })

  test('reads an advisory with no address or name, and no lock file', () => {
    const bare = {
      vulnerabilities: { tar: { via: [{ source: 99, severity: 'high', title: 'T' }] } },
    }
    expect(advisories(bare)).toEqual([
      { id: '99', package: 'tar', severity: 'high', title: 'T', through: [] },
    ])
  })
})

describe('compare', () => {
  const found = advisories(report, lock)

  test('gates on high and critical alone', () => {
    expect(compare(found, []).gated.map(({ id }) => id)).toEqual([
      'GHSA-cli1',
      'GHSA-tar1',
      'GHSA-tar2',
    ])
  })

  test('finds the ones that are not accepted, and the accepted ones that are gone', () => {
    const { fresh, stale } = compare(found, [{ id: 'GHSA-tar1' }, { id: 'GHSA-old1' }])
    expect(fresh.map(({ id }) => id)).toEqual(['GHSA-cli1', 'GHSA-tar2'])
    expect(stale).toEqual([{ id: 'GHSA-old1' }])
  })

  test('does not count an accepted advisory of a lower severity as still found', () => {
    expect(compare(found, [{ id: 'GHSA-cli2' }]).stale).toEqual([{ id: 'GHSA-cli2' }])
  })
})

describe('verdict', () => {
  const accepted = [{ id: 'GHSA-cli1' }, { id: 'GHSA-tar1' }, { id: 'GHSA-tar2' }]

  test('passes when every high or critical advisory is accepted', () => {
    const { code, lines } = verdict(report, { accepted }, lock)
    expect(code).toBe(0)
    expect(lines).toEqual([
      '5 advisories apply to the installed dependencies, 3 of them high or critical.',
      '3 are accepted in tools/audit-accepted.json.',
      '',
      'No high or critical advisory outside the accepted list.',
    ])
  })

  test('fails on one that is not accepted, and names it', () => {
    const { code, lines } = verdict(report, { accepted: accepted.slice(0, 2) }, lock)
    expect(code).toBe(1)
    expect(lines).toContain('High or critical, and not accepted:')
    expect(lines).toContain('  GHSA-tar2  critical  tar: tar does something (through nuxt)')
    expect(lines.join('\n')).not.toContain('GHSA-tar1')
  })

  test('reports an accepted advisory that is gone, and still passes', () => {
    const gone = { id: 'GHSA-old1', package: 'old', severity: 'high', title: 'Old news' }
    const { code, lines } = verdict(report, { accepted: [...accepted, gone] }, lock)
    expect(code).toBe(0)
    expect(lines).toContain('  GHSA-old1  high  old: Old news')
    expect(lines.join('\n')).toContain('Accepted, and no longer found.')
  })

  test('passes a report with no advisories', () => {
    expect(verdict({ vulnerabilities: {} }, { accepted: [] }).code).toBe(0)
  })

  test.each([
    [{ error: { summary: 'request to the registry failed' } }, 'request to the registry failed'],
    [{ message: 'ENOLOCK' }, 'ENOLOCK'],
    [{}, 'no report'],
  ])('cannot run without a report', (broken, reason) => {
    expect(verdict(broken, { accepted: [] })).toEqual({
      code: 2,
      lines: [`The audit could not run: ${reason}`],
    })
  })
})

describe('rewritten', () => {
  test('lists what is high or critical now, and keeps the reasons', () => {
    const reasons = { nuxt: 'Nuxt 2 is at the end of its life.' }
    const list = rewritten(
      report,
      { about: 'A demo.', reasons, accepted: [{ id: 'GHSA-old1' }] },
      lock
    )
    expect(list.about).toBe('A demo.')
    expect(list.reasons).toBe(reasons)
    expect(list.accepted.map(({ id }) => id)).toEqual(['GHSA-cli1', 'GHSA-tar1', 'GHSA-tar2'])
  })

  test('starts a list that has no reasons yet', () => {
    expect(rewritten({ vulnerabilities: {} }, {})).toEqual({ reasons: {}, accepted: [] })
  })
})
