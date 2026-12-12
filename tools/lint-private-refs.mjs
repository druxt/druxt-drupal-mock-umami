/**
 * Fails if a tracked file points at a host only the author can reach.
 *
 * This repository is public, and it is what people open to see Druxt run, so
 * a private URL in it is in front of everyone: in a comment, a lock file or a
 * pipeline as much as in the README.
 *
 * The rule is the shape of the host, not a list of known hostnames: anything
 * that resolves only inside a private network. localhost and the loopback
 * addresses are how the demo runs, so they are the exceptions.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** Development hosts that are meant to be here. */
const ALLOWED = [/^localhost$/i, /^127\./, /^::1$/]

/** Hosts nobody outside the author's network can resolve. */
const PRIVATE_HOST = [
  /^[a-z0-9-]+(\.[a-z0-9-]+)*\.(local|internal|lan|home|corp|intranet)$/i,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/,
  /^f[cd][0-9a-f]{2}:/i,
  /^fe[89ab][0-9a-f]:/i,
]

/**
 * Scheme, then the authority's host.
 *
 * Userinfo is stepped over rather than captured, because a git remote often
 * carries it, as in `https://user:token@host/path`, and capturing the user
 * instead of the host would let the whole URL through. It ends before a path,
 * a query or a fragment, so an address in those is never read as the host.
 */
const URL_HOST =
  /(?:[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@\s]*@)?|\bgit@)(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9._-]+)/gi

/**
 * The IPv4 address an IPv4-mapped IPv6 address carries, in either of its
 * written forms, `::ffff:10.0.0.12` or `::ffff:a00:c`, so that it is judged
 * as that address. Any other host is returned as it is.
 *
 * @param {string} host - The host.
 * @returns {string} The IPv4 address, or the host.
 */
function unmapped(host) {
  const dotted = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(host)
  if (dotted) return dotted[1]
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(host)
  if (!hex) return host
  const [high, low] = [parseInt(hex[1], 16), parseInt(hex[2], 16)]
  return [high >> 8, high & 255, low >> 8, low & 255].join('.')
}

/**
 * Every private host a text refers to, with the line it is on.
 *
 * @param {string} text - The text.
 * @returns {{ line: number, host: string }[]} The references.
 */
export function findPrivateRefs(text) {
  const found = []
  text.split('\n').forEach((line, index) => {
    for (const match of line.matchAll(URL_HOST)) {
      // A bracketed address is whole as written, colons at its end included.
      // Any other host may have the sentence's punctuation after it.
      const host = match[1].startsWith('[') ? match[1].slice(1, -1) : match[1].replace(/[.:]+$/, '')
      const judged = unmapped(host)
      if (ALLOWED.some((pattern) => pattern.test(judged))) continue
      if (PRIVATE_HOST.some((pattern) => pattern.test(judged))) {
        found.push({ line: index + 1, host })
      }
    }
  })
  return found
}

/** The tracked files, which are the ones that get published. */
export function trackedFiles(root = ROOT) {
  return execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
}

/**
 * The rule's own source and test name private hosts on purpose: the patterns
 * here, the examples there. Nothing else is exempt. A marker anyone could
 * paste to opt a line out would in time be pasted over a real leak.
 */
const SELF = ['tools/lint-private-refs.mjs', 'test/private-refs.test.mjs']

/**
 * Reads every tracked text file for private hosts.
 *
 * @param {string} [root] - The repository.
 * @returns {string[]} One `file:line: host` for each reference.
 */
export function lintPrivateRefs(root = ROOT) {
  const problems = []
  for (const file of trackedFiles(root)) {
    if (SELF.includes(file)) continue
    let text
    try {
      text = fs.readFileSync(path.join(root, file), 'utf8')
    } catch {
      continue
    }
    if (text.includes('\0')) continue
    for (const hit of findPrivateRefs(text)) {
      problems.push(`${file}:${hit.line}: ${hit.host}`)
    }
  }
  return problems
}

/**
 * What the command does, apart from the entry guard so a test can call it.
 *
 * @param {string} [root] - The repository.
 * @returns {number} The exit code.
 */
export function main(root = ROOT) {
  const problems = lintPrivateRefs(root)
  if (problems.length > 0) {
    console.error(
      [
        'These tracked files reference a host that only resolves on a private network:',
        '',
        ...problems.map((problem) => `  ${problem}`),
        '',
        'This repository is public. Replace the reference with a public one,',
        'or describe the thing without a URL.',
      ].join('\n')
    )
    return 1
  }
  console.log('No private hosts referenced by tracked files.')
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main())
}
