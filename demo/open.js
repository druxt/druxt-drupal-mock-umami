const { spawn } = require('child_process')
const steps = require('./steps.json')

// The files a step names, and no others: the card can open these, and a
// request for anything else is refused.
const FILES = new Set(steps.map((step) => step.file).filter(Boolean))

// An editor's command and its own arguments, as in `code --wait`. A part with
// a space in it is in quotes, as in `--user-data-dir="/tmp/My Profile"`.
const words = (command) =>
  (command.match(/(?:"[^"]*"|'[^']*'|\S)+/g) || []).map((word) =>
    word.replace(/"([^"]*)"|'([^']*)'/g, '$1$2')
  )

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
 * @param {string} [options.platform] - The system the site runs on.
 * @param {number} [options.wait] - How long, in ms, Windows has to say there is
 *   no such editor.
 * @returns {Function} The handler, for Nuxt's server middleware.
 */
const opener =
  ({
    cwd,
    run = spawn,
    editor = process.env.EDITOR || 'code',
    platform = process.platform,
    wait = 1000,
  }) =>
  (req, res) => {
    const file = new URL(req.url, 'http://localhost').searchParams.get('file')
    let replied = false
    const reply = (status) => {
      if (replied) return
      replied = true
      res.statusCode = status
      res.end()
    }
    if (req.method !== 'POST') return reply(405)
    if (!FILES.has(file)) return reply(404)
    const windows = platform === 'win32'
    const options = { cwd, stdio: 'ignore' }
    let child
    try {
      if (windows) {
        // VS Code's launcher there is code.cmd, which only cmd can run. The
        // file is one a step names, so there is nothing in it to escape.
        child = run(`${editor} "${file}"`, [], { ...options, shell: true, windowsHide: true })
      } else {
        const [command, ...args] = words(editor)
        child = run(command, [...args, file], { ...options, detached: true })
      }
    } catch {
      return reply(501)
    }
    child.once('error', () => reply(501))
    // cmd itself always starts, and ends at once with an error when there is
    // no such editor.
    if (windows) child.once('exit', (code) => reply(code ? 501 : 204))
    child.once('spawn', () => {
      child.unref()
      if (windows) setTimeout(() => reply(204), wait)
      else reply(204)
    })
  }

module.exports = { opener, FILES }
