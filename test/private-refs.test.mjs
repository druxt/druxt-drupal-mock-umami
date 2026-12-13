import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  findPrivateRefs,
  lintPrivateRefs,
  main,
  trackedFiles,
} from '../tools/lint-private-refs.mjs'

const hosts = (text) => findPrivateRefs(text).map(({ host }) => host)

describe('findPrivateRefs', () => {
  test.each([
    ['http://forge.local/group/project', 'forge.local'],
    ['https://build.corp/job/1', 'build.corp'],
    ['http://wiki.team.internal', 'wiki.team.internal'],
    ['ssh://git@nas.lan:2222/repo.git', 'nas.lan'],
    ['git@code.home:group/project.git', 'code.home'],
    ['http://10.0.0.12:8080/', '10.0.0.12'],
    ['http://192.168.1.20/', '192.168.1.20'],
    ['http://172.16.4.1/ and http://172.31.255.254/', '172.16.4.1'],
    ['http://[fd12:3456:789a::1]:3000/', 'fd12:3456:789a::1'],
    ['http://[fe80::1]/', 'fe80::1'],
    ['http://[fd00::]/', 'fd00::'],
    ['http://[fe80::]/', 'fe80::'],
    ['HTTPS://forge.local/path', 'forge.local'],
    ['Http://10.0.0.12/', '10.0.0.12'],
    ['http://[::ffff:10.0.0.12]/', '::ffff:10.0.0.12'],
    ['http://[::ffff:a00:c]/', '::ffff:a00:c'],
    ['http://[::FFFF:c0a8:114]/', '::FFFF:c0a8:114'],
    ['http://forge.local?contact=user@example.org', 'forge.local'],
    ['http://forge.local#user@example.org', 'forge.local'],
  ])('finds the private host in %s', (text, host) => {
    expect(hosts(text)).toContain(host)
  })

  test('finds the host behind a user and a token', () => {
    expect(hosts('https://oauth2:secret@forge.local/group/project.git')).toEqual(['forge.local'])
  })

  test('finds the host when a full stop ends the sentence', () => {
    expect(hosts('See http://forge.local.')).toEqual(['forge.local'])
  })

  test.each([
    'http://localhost:3000/en',
    'http://127.0.0.1:3005/jsonapi',
    'http://[::1]:3000/',
    'http://[::ffff:127.0.0.1]:3000/',
    'http://[::ffff:7f00:1]:3000/',
    'http://[::ffff:b00:1]/',
    'https://github.com/druxt/druxt.js',
    'https://druxtjs.org',
    'http://172.32.0.1/',
    'http://11.0.0.1/',
    'A sentence about forge.local with no address.',
    'node:path and data:image/svg+xml;base64,AAAA',
  ])('lets %s through', (text) => {
    expect(hosts(text)).toEqual([])
  })

  test('gives the line each reference is on', () => {
    expect(findPrivateRefs('one\nhttp://a.local\nthree\nhttp://b.local http://c.local')).toEqual([
      { line: 2, host: 'a.local' },
      { line: 4, host: 'b.local' },
      { line: 4, host: 'c.local' },
    ])
  })
})

test("a git hook's variables do not reach the tests", () => {
  // With GIT_DIR set, the repositories made below would be the one a hook is
  // committing to. tools/jest.setup.cjs takes the variables away.
  expect(Object.keys(process.env).filter((name) => name.startsWith('GIT_'))).toEqual([])
})

describe('in a repository', () => {
  let root
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' })
  const output = (method) => {
    const lines = []
    const original = console[method]
    console[method] = (line) => lines.push(line)
    return () => {
      console[method] = original
      return lines.join('\n')
    }
  }
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'demo-private-'))
    git('init', '--quiet')
    writeFileSync(join(root, 'clean.md'), 'See https://druxtjs.org and http://localhost:3000.\n')
    writeFileSync(join(root, 'image.bin'), Buffer.from('http://forge.local\0binary'))
    git('add', '.')
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  test('reads the tracked files', () => {
    writeFileSync(join(root, 'untracked.md'), 'http://forge.local\n')
    expect(trackedFiles(root).sort()).toEqual(['clean.md', 'image.bin'])
  })

  test('passes a repository with no private host, and says so', () => {
    const logged = output('log')
    expect(main(root)).toBe(0)
    expect(logged()).toBe('No private hosts referenced by tracked files.')
  })

  test('passes over files that are not tracked, not text or not there', () => {
    writeFileSync(join(root, 'untracked.md'), 'http://forge.local\n')
    writeFileSync(join(root, 'gone.md'), 'http://forge.local\n')
    git('add', 'gone.md')
    rmSync(join(root, 'gone.md'))
    expect(lintPrivateRefs(root)).toEqual([])
  })

  test('fails on a tracked file that names a private host, with where it is', () => {
    writeFileSync(join(root, 'notes.md'), 'First line.\nClone http://forge.local/group/project.\n')
    git('add', 'notes.md')
    expect(lintPrivateRefs(root)).toEqual(['notes.md:2: forge.local'])
    const logged = output('error')
    expect(main(root)).toBe(1)
    const message = logged()
    expect(message).toContain('  notes.md:2: forge.local')
    expect(message).toContain('This repository is public.')
  })

  test("exempts only the rule's own source and test", () => {
    execFileSync('mkdir', ['-p', join(root, 'tools'), join(root, 'test')])
    for (const file of [
      'tools/lint-private-refs.mjs',
      'test/private-refs.test.mjs',
      'tools/other.mjs',
    ]) {
      writeFileSync(join(root, file), '// http://forge.local\n')
    }
    git('add', '.')
    expect(lintPrivateRefs(root)).toEqual(['tools/other.mjs:1: forge.local'])
  })

  test('reads this repository unless given another', () => {
    expect(trackedFiles()).toContain('package.json')
    expect(lintPrivateRefs()).toEqual([])
  })
})
