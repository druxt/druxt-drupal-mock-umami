import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { run, script } from '../tools/run.mjs'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))

let root
let tools
/** Puts a command in the stand-in tools' own bin directory. */
const command = (name, body) => {
  mkdirSync(join(tools, 'node_modules', '.bin'), { recursive: true })
  writeFileSync(join(tools, 'node_modules', '.bin', name), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'demo-tools-'))
  tools = join(root, 'tools')
  mkdirSync(tools)
  writeFileSync(
    join(tools, 'package.json'),
    JSON.stringify({
      scripts: { check: 'checker --strict', where: 'pwd > where.txt', fail: 'exit 3' },
    })
  )
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('script', () => {
  test('says how to install the tools when they are not installed', () => {
    expect(script('check', [], tools)).toEqual({
      error: [
        '"check" needs the development tools, which are not installed.',
        'Install them with `npm run tools:install`, then try again.',
      ].join('\n'),
    })
  })

  test('names the scripts there are when asked for one there is not', () => {
    command('checker', 'true')
    for (const name of ['nope', undefined]) {
      const { error } = script(name, [], tools)
      expect(error).toContain(`No tools script is named "${name ?? ''}".`)
      expect(error).toContain('  check\n  where\n  fail')
    }
  })

  test('reads a package with no scripts', () => {
    writeFileSync(join(tools, 'package.json'), '{}')
    expect(script('check', [], tools).error).toContain('No tools script is named "check".')
  })

  test('adds arguments to the script, quoted where the shell would read them', () => {
    command('checker', 'true')
    expect(script('check', [], tools)).toEqual({ line: 'checker --strict' })
    expect(script('check', ['--from', 'origin/0.x', "it's", 'a b', '$HOME'], tools)).toEqual({
      line: "checker --strict --from origin/0.x 'it'\\''s' 'a b' '$HOME'",
    })
  })

  test("reads the demo's own tools unless given others", () => {
    expect(script('no-such-script').error).toContain('No tools script is named "no-such-script".')
  })
})

describe('run', () => {
  /** Runs with console.error recorded. */
  const quietly = (...args) => {
    const lines = []
    const original = console.error
    console.error = (line) => lines.push(line)
    try {
      return { code: run(...args), lines }
    } finally {
      console.error = original
    }
  }

  test('stops with the reason when the tools are not installed', () => {
    const { code, lines } = quietly('check', [], tools)
    expect(code).toBe(1)
    expect(lines.join('\n')).toContain('npm run tools:install')
  })

  test("runs the script at the repository's root, with the tools' commands on the path", () => {
    command('checker', 'printf "%s\\n" "$@" > "$(pwd)/args.txt"')
    expect(run('check', ['a b'], tools)).toBe(0)
    expect(execFileSync('cat', [join(root, 'args.txt')], { encoding: 'utf8' })).toBe(
      '--strict\na b\n'
    )
    expect(run('where', [], tools)).toBe(0)
    expect(execFileSync('cat', [join(root, 'where.txt')], { encoding: 'utf8' }).trim()).toMatch(
      new RegExp(`${root.split('/').pop()}$`)
    )
  })

  test("answers with the script's exit code", () => {
    command('checker', 'true')
    expect(run('fail', [], tools)).toBe(3)
  })
})

describe('from the command line', () => {
  test('a git hook stops with the reason when the tools are not installed', () => {
    cpSync(here('../tools/run.mjs'), join(tools, 'run.mjs'))
    mkdirSync(join(root, '.githooks'))
    cpSync(here('../.githooks/commit-msg'), join(root, '.githooks', 'commit-msg'))
    writeFileSync(
      join(tools, 'package.json'),
      JSON.stringify({ scripts: { 'lint:commit': 'commitlint' } })
    )
    const result = spawnSync('sh', ['.githooks/commit-msg', 'message.txt'], {
      cwd: root,
      encoding: 'utf8',
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toBe(
      '"lint:commit" needs the development tools, which are not installed.\n' +
        'Install them with `npm run tools:install`, then try again.\n'
    )
  })

  test('runs the script it is given, with the arguments after it', () => {
    cpSync(here('../tools/run.mjs'), join(tools, 'run.mjs'))
    command('checker', 'echo "$@"')
    const result = spawnSync(
      process.execPath,
      ['tools/run.mjs', 'check', '--edit', 'message.txt'],
      {
        cwd: root,
        encoding: 'utf8',
      }
    )
    expect(result).toMatchObject({ status: 0, stdout: '--strict --edit message.txt\n' })
  })
})

describe('the hooks installer', () => {
  const installer = here('../tools/hooks-install.mjs')
  const install = (cwd) => spawnSync(process.execPath, [installer], { cwd, encoding: 'utf8' })

  test('points a clone at the committed hooks', () => {
    execFileSync('git', ['-C', root, 'init', '--quiet'])
    const result = install(tools)
    expect(result).toMatchObject({ status: 0, stdout: 'Git hooks enabled from .githooks/\n' })
    expect(
      execFileSync('git', ['-C', root, 'config', 'core.hooksPath'], { encoding: 'utf8' })
    ).toBe('.githooks\n')
  })

  test('does nothing, quietly, outside a git checkout', () => {
    expect(install(tools)).toMatchObject({ status: 0, stdout: '', stderr: '' })
  })
})
