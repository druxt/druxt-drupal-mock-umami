import { createServer, request } from 'node:http'
import { connect } from 'node:net'

import { address, hold, image, spare, worthShowing } from '../scripts/loading.mjs'

/** Nuxt's loading screen as it is before the build has anything to report. */
const EMPTY =
  '<script>window.$STATE = {"error":null,"states":[],"hasErrors":false}</script><div class="nuxt_loading_screen"></div>'
/** The same screen once a bundle reports progress. */
const BUILDING = EMPTY.replace('"states":[]', '"states":[{"name":"client","progress":40}]')
/** The same screen when the build failed. */
const FAILED = EMPTY.replace('"hasErrors":false', '"hasErrors":true')
/** A page the site rendered. */
const SITE =
  '<html><head><title>Home</title></head><body><script>window.__NUXT__={}</script></body></html>'

const closing = []
afterEach(async () => {
  while (closing.length) await closing.pop()()
})

/** A server on this machine, on a port of its own, closed after the test. */
const listen = (handler) =>
  new Promise((resolve, reject) => {
    const server = createServer(handler)
    // A connection that changed protocol is no longer the server's to close.
    const sockets = new Set()
    server.on('connection', (socket) => {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
    })
    let stopped
    server.stop = () =>
      (stopped ??= new Promise((done) => {
        for (const socket of sockets) socket.destroy()
        server.close(done)
      }))
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      closing.push(server.stop)
      resolve(server)
    })
  })

/** A port nothing is listening on, well away from the demo's own. */
const freePort = async () => {
  const server = await listen(() => {})
  const { port } = server.address()
  await server.stop()
  return port
}

/** The loading page on a free port, in front of a stand-in for Nuxt. */
const front = async (nuxt) => {
  const upstream = await listen(nuxt)
  const port = await freePort()
  const held = await hold({ port, host: '127.0.0.1', inner: upstream.address().port })
  closing.push(async () => held.close())
  return { ...held, port, url: `http://127.0.0.1:${port}`, stopNuxt: upstream.stop }
}

/** Waits until a check passes, for the watcher's quarter-second turns. */
const until = async (check, tries = 80) => {
  for (let attempt = 0; attempt < tries; attempt++) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error('The wait ran out.')
}

/** Silences and records console.log for one test. */
const logged = () => {
  const lines = []
  const log = console.log
  console.log = (line) => lines.push(line)
  closing.push(async () => {
    console.log = log
  })
  return lines
}

describe('image', () => {
  test('is the Druxt logo as a data address', () => {
    expect(image).toMatch(/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+=*$/)
    expect(Buffer.from(image.split(',')[1], 'base64').toString()).toContain('<svg')
  })
})

describe('worthShowing', () => {
  test('shows a page the site rendered', () => {
    expect(worthShowing(SITE)).toBe(true)
  })

  test('holds back the loading screen while it is empty', () => {
    expect(worthShowing(EMPTY)).toBe(false)
  })

  test('shows the loading screen once the build reports progress', () => {
    expect(worthShowing(BUILDING)).toBe(true)
  })

  test('shows the loading screen when the build has errors', () => {
    expect(worthShowing(FAILED)).toBe(true)
    expect(worthShowing(EMPTY.replace('"error":null', '"error":{"message":"No"}'))).toBe(true)
  })

  test('holds back a page that is neither', () => {
    expect(worthShowing('')).toBe(false)
    expect(worthShowing('<html><body>Not found</body></html>')).toBe(false)
  })
})

describe('spare', () => {
  test('gives the first port when it is free', async () => {
    const port = await freePort()
    expect(await spare(port)).toBe(port)
  })

  test('passes over a port something is listening on', async () => {
    const server = await listen(() => {})
    const { port } = server.address()
    const found = await spare(port)
    expect(found).toBeGreaterThan(port)
    expect(found).toBeLessThan(port + 20)
  })

  test('passes over a port that is spoken for', async () => {
    const port = await freePort()
    const found = await spare(port, [port])
    expect(found).toBeGreaterThan(port)
  })

  test('gives null when the next twenty are all taken', async () => {
    const taken = Array.from({ length: 20 }, (_, index) => 40000 + index)
    expect(await spare(40000, taken)).toBeNull()
  })
})

describe('hold', () => {
  test('answers every path with the loading page until Nuxt has something to show', async () => {
    const site = await front((request, response) => response.end(SITE))
    for (const path of ['/', '/en/recipes', '/_nuxt/app.js']) {
      const response = await fetch(`${site.url}${path}`)
      const html = await response.text()
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8')
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(response.headers.get('x-holding')).toBe(
        encodeURIComponent('Starting the mock Drupal...')
      )
      expect(html).toContain('<title>Starting the demo</title>')
      expect(html).toContain('<p>Starting the mock Drupal...</p>')
      expect(html).toContain(image)
    }
  })

  test('says the line it is given, in the page and in the header', async () => {
    const site = await front((request, response) => response.end(SITE))
    site.say('Starting Nuxt...')
    const response = await fetch(site.url)
    expect(decodeURIComponent(response.headers.get('x-holding'))).toBe('Starting Nuxt...')
    expect(await response.text()).toContain('<p>Starting Nuxt...</p>')
  })

  test('keeps the loading page while Nuxt answers with an empty loading screen', async () => {
    let asked = 0
    const site = await front((request, response) => {
      asked++
      response.end(EMPTY)
    })
    site.watch()
    await until(() => asked >= 2)
    const response = await fetch(site.url)
    expect(response.headers.get('x-holding')).not.toBeNull()
    expect(await response.text()).toContain('<title>Starting the demo</title>')
  })

  test('keeps the loading page while Nuxt is not listening', async () => {
    const port = await freePort()
    const inner = await freePort()
    const held = await hold({ port, host: '127.0.0.1', inner })
    closing.push(async () => held.close())
    held.watch()
    await new Promise((resolve) => setTimeout(resolve, 600))
    const response = await fetch(`http://127.0.0.1:${port}/`)
    expect(response.headers.get('x-holding')).not.toBeNull()
  })

  test('passes requests to Nuxt once it has a page worth showing', async () => {
    const lines = logged()
    const seen = []
    const site = await front((request, response) => {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => {
        seen.push({ method: request.method, url: request.url, headers: request.headers, body })
        if (request.url === '/missing') {
          response.writeHead(404, { 'Content-Type': 'text/plain', 'X-From': 'nuxt' })
          return response.end('Not here')
        }
        response.writeHead(200, { 'Content-Type': 'text/html' })
        response.end(SITE)
      })
    })
    site.watch()
    await until(async () => (await fetch(site.url)).headers.get('x-holding') === null)

    const home = await fetch(`${site.url}/en?page=2`)
    expect(await home.text()).toBe(SITE)
    expect(seen.at(-1)).toMatchObject({ method: 'GET', url: '/en?page=2' })

    const missing = await fetch(`${site.url}/missing`)
    expect(missing.status).toBe(404)
    expect(missing.headers.get('x-from')).toBe('nuxt')
    expect(await missing.text()).toBe('Not here')

    const posted = await fetch(`${site.url}/en/jsonapi`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Asked': 'yes' },
      body: '{"a":1}',
    })
    expect(posted.status).toBe(200)
    expect(seen.at(-1)).toMatchObject({ method: 'POST', url: '/en/jsonapi', body: '{"a":1}' })
    expect(seen.at(-1).headers['x-asked']).toBe('yes')

    expect(lines).toEqual([`The demo is at http://127.0.0.1:${site.port}/`])
  })

  test('hands over to the loading screen of a build that failed', async () => {
    logged()
    const site = await front((request, response) => response.end(FAILED))
    site.watch()
    await until(async () => (await fetch(site.url)).headers.get('x-holding') === null)
    expect(await (await fetch(site.url)).text()).toBe(FAILED)
  })

  test('names localhost when it listens on every address', async () => {
    const lines = logged()
    const upstream = await listen((request, response) => response.end(SITE))
    const port = await freePort()
    const held = await hold({ port, host: '0.0.0.0', inner: upstream.address().port })
    closing.push(async () => held.close())
    held.watch()
    await until(() => lines.length > 0)
    expect(lines).toEqual([`The demo is at http://localhost:${port}/`])
  })

  test('puts an IPv6 host in brackets, so its address opens', () => {
    expect(address({ host: '::1', port: 3000 })).toBe('http://[::1]:3000/')
    expect(address({ host: '::', port: 3000 })).toBe('http://localhost:3000/')
  })

  test('answers 502 when Nuxt has gone', async () => {
    logged()
    const site = await front((request, response) => response.end(SITE))
    site.watch()
    await until(async () => (await fetch(site.url)).headers.get('x-holding') === null)
    await site.stopNuxt()
    const response = await fetch(site.url)
    expect(response.status).toBe(502)
    expect(await response.text()).toBe('')
  })

  test('fails the request when Nuxt cuts its answer short', async () => {
    logged()
    let live = false
    const site = await front((request, response) => {
      if (!live) return response.end(SITE)
      response.writeHead(200, { 'Content-Length': '1000' })
      response.write('part')
      setTimeout(() => response.destroy(), 20)
    })
    site.watch()
    await until(async () => (await fetch(site.url)).headers.get('x-holding') === null)
    live = true
    await expect(fetch(site.url).then((response) => response.text())).rejects.toThrow()
  })

  /** Opens a connection that asks to change protocol, as a WebSocket does. */
  const upgrade = (port) =>
    new Promise((resolve) => {
      const asked = request({
        host: '127.0.0.1',
        port,
        path: '/_loading/ws',
        headers: { Connection: 'Upgrade', Upgrade: 'websocket' },
      })
      asked.on('upgrade', (response, socket) => resolve({ response, socket }))
      asked.on('error', (error) => resolve({ error }))
      asked.end()
    })

  test('refuses a connection that changes protocol while it holds the port', async () => {
    const site = await front((request, response) => response.end(SITE))
    const { error } = await upgrade(site.port)
    expect(error).toBeDefined()
  })

  test('passes a connection that changes protocol to Nuxt, byte for byte', async () => {
    logged()
    const upstream = await listen((request, response) => response.end(SITE))
    upstream.on('upgrade', (request, socket) => {
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nX-Path: ${request.url}\r\n\r\n`
      )
      socket.on('data', (data) => socket.write(`echo:${data}`))
    })
    const port = await freePort()
    const held = await hold({ port, host: '127.0.0.1', inner: upstream.address().port })
    closing.push(async () => held.close())
    held.watch()
    await until(
      async () => (await fetch(`http://127.0.0.1:${port}/`)).headers.get('x-holding') === null
    )

    const { response, socket } = await upgrade(port)
    expect(response.statusCode).toBe(101)
    expect(response.headers['x-path']).toBe('/_loading/ws')
    const answer = new Promise((resolve) => socket.once('data', (data) => resolve(String(data))))
    socket.write('ping')
    expect(await answer).toBe('echo:ping')
    socket.destroy()
  })

  test('drops a connection that changes protocol when Nuxt has gone', async () => {
    logged()
    const site = await front((request, response) => response.end(SITE))
    site.watch()
    await until(async () => (await fetch(site.url)).headers.get('x-holding') === null)
    await site.stopNuxt()
    const { error } = await upgrade(site.port)
    expect(error).toBeDefined()
  })

  test('rejects when the port is taken', async () => {
    const server = await listen(() => {})
    await expect(
      hold({ port: server.address().port, host: '127.0.0.1', inner: 1 })
    ).rejects.toThrow(/EADDRINUSE/)
  })

  test('closes before it was asked to watch', async () => {
    const port = await freePort()
    const held = await hold({ port, host: '127.0.0.1', inner: 1 })
    held.close()
    await until(async () => {
      try {
        await new Promise((resolve, reject) => {
          const socket = connect(port, '127.0.0.1', () => {
            socket.destroy()
            resolve()
          })
          socket.on('error', reject)
        })
        return false
      } catch {
        return true
      }
    })
  })
})
