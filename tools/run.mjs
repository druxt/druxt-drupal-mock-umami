// Runs one of the scripts in tools/package.json from the repository root,
// with the tools' own commands on the path: `node tools/run.mjs lint:js`.
//
// The lint and test tools are a package of their own, in tools/, so that the
// demo's install stays the demo: StackBlitz installs the root package for
// every visitor, and none of them needs a linter. The root's scripts and the
// git hooks come through here, which says what to do when the tools have not
// been installed.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { delimiter, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLS = dirname(fileURLToPath(import.meta.url))

/** Quotes an argument for the shell that runs the script. */
const quoted = (arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`)

/**
 * The command line for a script, or the reason it cannot run.
 *
 * @param {string} name - The script's name in tools/package.json.
 * @param {string[]} [args] - Arguments to add to it.
 * @param {string} [tools] - The tools directory.
 * @returns {{ line: string } | { error: string }} The line to run, or what to tell the person.
 */
export const script = (name, args = [], tools = TOOLS) => {
  const { scripts = {} } = JSON.parse(readFileSync(resolve(tools, 'package.json'), 'utf8'))
  if (!name || !scripts[name]) {
    return {
      error: [
        `No tools script is named "${name ?? ''}". The scripts are:`,
        ...Object.keys(scripts).map((key) => `  ${key}`),
      ].join('\n'),
    }
  }
  if (!existsSync(resolve(tools, 'node_modules', '.bin'))) {
    return {
      error: [
        `"${name}" needs the development tools, which are not installed.`,
        'Install them with `npm run tools:install`, then try again.',
      ].join('\n'),
    }
  }
  return { line: [scripts[name], ...args.map(quoted)].join(' ') }
}

/**
 * Runs a script and answers with its exit code.
 *
 * @param {string} name - The script's name.
 * @param {string[]} [args] - Arguments to add to it.
 * @param {string} [tools] - The tools directory.
 * @returns {number} The exit code.
 */
export const run = (name, args = [], tools = TOOLS) => {
  const found = script(name, args, tools)
  if (found.error) {
    console.error(found.error)
    return 1
  }
  const result = spawnSync(found.line, {
    cwd: resolve(tools, '..'),
    shell: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      PATH: [resolve(tools, 'node_modules', '.bin'), process.env.PATH].join(delimiter),
    },
  })
  return result.status ?? 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(run(process.argv[2], process.argv.slice(3)))
}
