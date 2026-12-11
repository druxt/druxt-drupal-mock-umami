// The page the preview shows before Nuxt is listening: Nuxt's own loading
// screen, with the Druxt logo, takes over once the build starts. StackBlitz
// previews the first port a project opens, so this holds the site's port
// while the mock starts.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'

const logo = readFileSync(new URL('../static/druxt.svg', import.meta.url))

/** The Druxt logo as an address a page can show with no request. */
export const image = `data:image/svg+xml;base64,${logo.toString('base64')}`

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Starting the demo</title>
<style>
body { margin: 0; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #fff; color: #5e6b7a; font: 16px/1.5 system-ui, sans-serif; }
img { width: 220px; height: 166px; }
</style>
</head>
<body>
<img src="${image}" alt="Druxt">
<p>Starting the mock Drupal...</p>
<script>
// Asks for this address until Nuxt answers with something to show, then
// loads it. Nothing answers while the port changes hands, a preview may
// answer for the port with a page of its own, and Nuxt's loading screen is
// blank until its build reports progress. Through all of those this page
// stays.
const ready = (html) =>
  html.includes('window.__NUXT__') ||
  (html.includes('nuxt_loading_screen') && !html.includes('"states":[]'))
setInterval(async () => {
  let html = ''
  try {
    const response = await fetch(location.href, { cache: 'no-store' })
    if (response.headers.has('x-holding')) return
    html = await response.text()
  } catch {}
  if (ready(html)) location.reload()
  else document.querySelector('p').textContent = 'Starting Nuxt...'
}, 500)
</script>
</body>
</html>
`

/**
 * Serves the loading page on a port, for every path.
 *
 * @param {number} port - The port to hold.
 * @returns {Promise<() => Promise<void>>} A function that frees the port.
 */
export const hold = (port) =>
  new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'close',
        'X-Holding': '1',
      })
      response.end(page)
    })
    // Every connection, so one that never sent a request is closed too.
    const sockets = new Set()
    server.on('connection', (socket) => {
      sockets.add(socket)
      socket.once('close', () => sockets.delete(socket))
    })
    server.once('error', reject)
    server.listen(port, () =>
      resolve(
        () =>
          new Promise((done) => {
            server.close(() => done())
            for (const socket of sockets) socket.destroy()
          })
      )
    )
  })
