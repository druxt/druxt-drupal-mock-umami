import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const config = require('../tools/commitlint.config.cjs')
const script = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '.gitlab',
  'scripts',
  'check-attribution.sh'
)

// The trailer's key, in pieces, so that this file passes the scan it tests.
const KEY = 'Co-authored' + '-by:'
const assistants = [
  `${KEY} Claude <noreply@example.org>`,
  `${KEY} Claude Code <code@example.org>`,
  `${KEY} Claude Opus 4.1 <model@example.org>`,
  `${KEY} Devin AI <bot@example.org>`,
  `${KEY} devin-ai-integration[bot] <bot@example.org>`,
  `${KEY} Copilot <copilot@example.org>`,
  `${KEY} Someone <bot@openai.com>`,
  `${KEY} Cursor Agent <agent@example.org>`,
]
const people = [
  `${KEY} Devin Smith <devin@example.org>`,
  `${KEY} Claude Dupont <claude.dupont@example.org>`,
  `${KEY} Alice Jones <alice@example.org>`,
]

describe('the commit message rule', () => {
  const rule = config.plugins[0].rules['no-ai-attribution']
  const allowed = (raw) => rule({ raw })[0]
  const ignored = (message) => config.ignores.some((ignore) => ignore(message))

  test.each(assistants)('rejects %s', (trailer) => {
    expect(allowed(`fix: a thing\n\n${trailer}\n`)).toBe(false)
  })

  test.each(people)('accepts %s', (trailer) => {
    expect(allowed(`fix: a thing\n\n${trailer}\n`)).toBe(true)
  })

  test('leaves a merge, a revert and a fixup unchecked for their format', () => {
    expect(config.defaultIgnores).toBe(false)
    expect(ignored('Merge branch feature into 0.x')).toBe(true)
    expect(ignored('Revert "fix: a thing"')).toBe(true)
    expect(ignored('fixup! fix: a thing')).toBe(true)
    expect(ignored('fix: a thing')).toBe(false)
  })

  test('checks a merge that has an attribution', () => {
    expect(ignored(`Merge branch feature into 0.x\n\n${assistants[5]}\n`)).toBe(false)
    expect(ignored(`Merge branch feature into 0.x\n\n${people[0]}\n`)).toBe(true)
  })
})

describe('the script the pipeline runs', () => {
  let repo
  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), 'attribution-'))
    const git = (...args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' })
    git('init', '-q')
    git('config', 'user.name', 'A Person')
    git('config', 'user.email', 'person@example.org')
    git('config', 'commit.gpgsign', 'false')
    git('config', 'core.hooksPath', '/dev/null')
    writeFileSync(join(repo, 'file.txt'), 'text\n')
    git('add', '.')
    git('commit', '-q', '-m', 'chore: a start')
  })
  afterAll(() => rmSync(repo, { recursive: true, force: true }))

  /** Runs the script over a merge request description. */
  const check = (variables) =>
    spawnSync('bash', [script], {
      cwd: repo,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: process.env.HOME, ...variables },
    })

  test.each(assistants)('rejects a description with %s', (trailer) => {
    expect(check({ MERGE_REQUEST_DESCRIPTION: `A change.\n\n${trailer}` }).status).toBe(1)
  })

  test.each(people)('accepts a description with %s', (trailer) => {
    expect(check({ MERGE_REQUEST_DESCRIPTION: `A change.\n\n${trailer}` }).status).toBe(0)
  })

  test('refuses a description GitLab cut short, which it cannot read to the end', () => {
    const cut = check({ CI_MERGE_REQUEST_DESCRIPTION: 'a'.repeat(2700), CI_MERGE_REQUEST_IID: '1' })
    expect(cut.status).toBe(2)
    expect(cut.stderr).toMatch(/cut at 2700 characters/)
    const whole = check({ CI_MERGE_REQUEST_DESCRIPTION: 'A change.', CI_MERGE_REQUEST_IID: '1' })
    expect(whole.status).toBe(0)
  })

  describe('with the API', () => {
    let bin
    beforeAll(() => {
      bin = mkdtempSync(join(tmpdir(), 'attribution-bin-'))
    })
    afterAll(() => rmSync(bin, { recursive: true, force: true }))

    /** Runs the script with a curl that answers the merge request with this body. */
    const answered = (body, variables = {}) => {
      writeFileSync(join(bin, 'answer'), body)
      writeFileSync(join(bin, 'curl'), `#!/bin/sh\ncat '${join(bin, 'answer')}'\n`, { mode: 0o755 })
      return check({
        PATH: `${bin}:${process.env.PATH}`,
        GITLAB_API_TOKEN: 'token',
        CI_API_V4_URL: 'http://gitlab.example.org/api/v4',
        CI_PROJECT_ID: '1',
        CI_MERGE_REQUEST_IID: '1',
        ...variables,
      })
    }

    test('reads the description from the answer, an empty one included', () => {
      expect(
        answered(JSON.stringify({ description: `A change.\n\n${assistants[0]}` })).status
      ).toBe(1)
      expect(answered(JSON.stringify({ description: null })).status).toBe(0)
    })

    test('takes an answer that does not parse as no description, and reads the variables', () => {
      const refused = answered('<html>Bad gateway</html>')
      expect(refused.status).toBe(2)
      expect(refused.stderr).toMatch(/description is not available/)
      const fallback = answered('<html>Bad gateway</html>', {
        MERGE_REQUEST_DESCRIPTION: `A change.\n\n${assistants[0]}`,
      })
      expect(fallback.status).toBe(1)
    })
  })
})
