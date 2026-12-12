/**
 * Audits the dependencies the demo installs, against the advisories this
 * repository has already read and accepted.
 *
 * Nuxt 2 is at the end of its life, and its build chain carries advisories
 * that no update within Nuxt 2 clears. A plain `npm audit` gate would be red
 * for good, and a gate that is always red is switched off. So the advisories
 * that are known are written down, each by its id, in audit-accepted.json,
 * with the dependency that brings each one in and the reason that dependency
 * stays as it is. This check fails
 * on a high or critical advisory that is not on the list: a new one has to
 * be read by a person before it is accepted, or fixed.
 *
 * An entry whose advisory no longer applies is reported, and does not fail:
 * an advisory can be withdrawn at any time, and that should not turn an
 * unrelated change red. `--write` rewrites the list from what applies now.
 *
 * Usage: node tools/audit.mjs [--write]
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TOOLS = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(TOOLS, '..')
const ACCEPTED = path.join(TOOLS, 'audit-accepted.json')

/** The severities the check gates on. */
const GATED = ['high', 'critical']

/**
 * The direct dependencies that bring in the packages at some install paths,
 * read from the lock file: npm's report names a package's dependents only in
 * part.
 *
 * @param {{ packages?: Record<string, object> }} lock - The lock file.
 * @param {string[]} nodes - Install paths, such as `node_modules/tar`.
 * @returns {string[]} The names of the direct dependencies, sorted.
 */
export function through(lock, nodes) {
  const packages = lock.packages ?? {}
  // A path with no node_modules in it is the project's own: the root, or one
  // of its workspaces.
  const own = (location) => !location.includes('node_modules')
  const named = (location) => location.slice(location.lastIndexOf('node_modules/') + 13)
  // Where a package finds a dependency: its own node_modules, then each
  // directory above it, as Node looks.
  const find = (from, name) => {
    for (let base = from; ;) {
      const candidate = `${base ? `${base}/` : ''}node_modules/${name}`
      const found = packages[candidate]
      if (found) return found.link ? found.resolved : candidate
      if (!base) return null
      const cut = base.lastIndexOf('/node_modules/')
      base = cut === -1 ? '' : base.slice(0, cut)
    }
  }
  const dependents = new Map()
  for (const [location, entry] of Object.entries(packages)) {
    if (entry.link) continue
    // A peer is asked for, and the project supplies it: not brought in.
    const needs = { ...entry.dependencies, ...entry.optionalDependencies }
    for (const name of Object.keys(needs)) {
      const target = find(location, name)
      if (target === null) continue
      if (!dependents.has(target)) dependents.set(target, new Set())
      dependents.get(target).add(location)
    }
  }
  const roots = new Set()
  const seen = new Set()
  const walk = (location) => {
    if (seen.has(location) || own(location)) return
    seen.add(location)
    for (const parent of dependents.get(location) ?? []) {
      if (own(parent)) roots.add(named(location))
      else walk(parent)
    }
  }
  nodes.forEach(walk)
  return [...roots].sort()
}

/**
 * The advisories in an `npm audit --json` report, one for each id.
 *
 * @param {{ vulnerabilities?: Record<string, object> }} report - npm's report.
 * @param {object} [lock] - The lock file, to name what brings each package in.
 * @returns {{ id: string, package: string, severity: string, title: string, through: string[] }[]}
 *   The advisories, sorted by package and id.
 */
export function advisories(report, lock = {}) {
  const vulnerabilities = report.vulnerabilities ?? {}
  const found = new Map()
  for (const [name, entry] of Object.entries(vulnerabilities)) {
    for (const via of entry.via ?? []) {
      // A string names another package in the report, whose own entry has
      // the advisory.
      if (typeof via === 'string') continue
      const id = String(via.url ?? via.source)
        .split('/')
        .pop()
      found.set(id, {
        id,
        package: via.name ?? name,
        severity: via.severity,
        title: via.title,
        through: through(lock, entry.nodes ?? []),
      })
    }
  }
  return [...found.values()].sort(
    (a, b) => a.package.localeCompare(b.package) || a.id.localeCompare(b.id)
  )
}

/**
 * Sets what the audit found against what has been accepted.
 *
 * @param {{ id: string, severity: string }[]} found - The report's advisories.
 * @param {{ id: string }[]} accepted - The accepted list.
 * @returns {{ gated: object[], fresh: object[], stale: object[] }}
 *   `gated` is every high or critical advisory found, `fresh` the ones not
 *   accepted, and `stale` the accepted ones that were not found.
 */
export function compare(found, accepted) {
  const gated = found.filter(({ severity }) => GATED.includes(severity))
  const known = new Set(accepted.map(({ id }) => id))
  const present = new Set(gated.map(({ id }) => id))
  return {
    gated,
    fresh: gated.filter(({ id }) => !known.has(id)),
    stale: accepted.filter(({ id }) => !present.has(id)),
  }
}

const line = ({ id, package: name, severity, title, through: roots }) =>
  `  ${id}  ${severity}  ${name}: ${title}${roots?.length ? ` (through ${roots.join(', ')})` : ''}`

/**
 * What the command says and the code it exits with.
 *
 * @param {object} report - npm's report.
 * @param {{ reasons?: object, accepted: object[] }} list - The accepted list.
 * @param {object} [lock] - The lock file.
 * @returns {{ code: number, lines: string[] }} The exit code and the output.
 */
export function verdict(report, list, lock = {}) {
  if (report.error || !report.vulnerabilities) {
    const reason = report.error?.summary ?? report.message ?? 'no report'
    return { code: 2, lines: [`The audit could not run: ${reason}`] }
  }
  const found = advisories(report, lock)
  const { gated, fresh, stale } = compare(found, list.accepted)
  const lines = [
    `${found.length} advisories apply to the installed dependencies, ${gated.length} of them high or critical.`,
    `${list.accepted.length} are accepted in tools/audit-accepted.json.`,
  ]
  if (stale.length) {
    lines.push(
      '',
      'Accepted, and no longer found. Take them off the list with `npm run lint:audit -- --write`:',
      ...stale.map(line)
    )
  }
  if (fresh.length) {
    lines.push(
      '',
      'High or critical, and not accepted:',
      ...fresh.map(line),
      '',
      'Update the dependency if an update clears the advisory. If none does, read',
      'the advisory, and when it is acceptable for a demo that serves recorded',
      'content, add it with `npm run lint:audit -- --write` and say why in the',
      "list's reasons."
    )
    return { code: 1, lines }
  }
  lines.push('', 'No high or critical advisory outside the accepted list.')
  return { code: 0, lines }
}

/**
 * The accepted list, rewritten from a report. What it says about itself and
 * the reasons are kept.
 *
 * @param {object} report - npm's report.
 * @param {{ reasons?: object }} list - The list as it is.
 * @param {object} [lock] - The lock file.
 * @returns {{ reasons: object, accepted: object[] }} The list as it should be.
 */
export function rewritten(report, list, lock = {}) {
  return {
    ...list,
    reasons: list.reasons ?? {},
    accepted: compare(advisories(report, lock), []).gated,
  }
}

/** Runs npm's audit of what a visitor installs: no development dependencies. */
function audit(root = ROOT) {
  const result = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
  })
  try {
    return JSON.parse(result.stdout)
  } catch {
    return { error: { summary: (result.stderr || 'npm audit printed no report').trim() } }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = audit()
  const list = JSON.parse(fs.readFileSync(ACCEPTED, 'utf8'))
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'))
  if (process.argv.includes('--write') && report.vulnerabilities) {
    fs.writeFileSync(ACCEPTED, `${JSON.stringify(rewritten(report, list, lock), null, 2)}\n`)
    console.log('Rewrote tools/audit-accepted.json. Read the difference before you commit it.')
    process.exit(0)
  }
  const { code, lines } = verdict(report, list, lock)
  console.log(lines.join('\n'))
  process.exit(code)
}
