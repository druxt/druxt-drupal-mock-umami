const { spawn } = require('child_process')
const steps = require('./steps.json')

// The files a step names, and no others: the card can open these, and a
// request for anything else is refused.
const FILES = new Set(steps.map((step) => step.file).filter(Boolean))

// An editor's command and its own arguments, as in `code --wait`. A path with
// a space in it is in quotes.
const words = (command) =>
  (command.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((word) => word.replace(/^(["'])(.*)\1$/, '$2'))

/**
 * Opens a step's file in the editor: the card's "Open in the editor" button.
 *
 * StackBlitz has a `code` command that opens a file in its editor, and sets
 * EDITOR to it. On a computer, EDITOR or `code` is the editor there. The
 * request names the file; the reply is 204 when the editor was started, 404
 * for a file no step names, and 501 when there is no editor to start.
 *
 * @param {object} options - Where the site is, and how to start a command.
 * @param {string} options.cwd - The site's directory, which the files are named from.
 * @param {Function} [options.run] - Starts a command, as child_process.spawn does.
 * @param {string} [options.editor] - The editor's command, with any arguments.
 * @returns {Function} The handler, for Nuxt's server middleware.
 */
const opener =
  ({ cwd, run = spawn, editor = process.env.EDITOR || 'code' }) =>
  (req, res) => {
    const file = new URL(req.url, 'http://localhost').searchParams.get('file')
    const reply = (status) => {
      res.statusCode = status
      res.end()
    }
    if (req.method !== 'POST') return reply(405)
    if (!FILES.has(file)) return reply(404)
    const [command, ...args] = words(editor)
    let child
    try {
      child = run(command, [...args, file], { cwd, detached: true, stdio: 'ignore' })
    } catch {
      return reply(501)
    }
    child.once('error', () => !res.writableEnded && reply(501))
    child.once('spawn', () => {
      child.unref()
      reply(204)
    })
  }

module.exports = { opener, FILES }
