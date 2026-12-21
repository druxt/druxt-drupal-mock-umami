import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * Reads the devcontainer GitHub Codespaces opens from the badge.
 *
 * @returns {object} The parsed devcontainer.json.
 */
const config = () => JSON.parse(readFileSync(join(root, '.devcontainer/devcontainer.json'), 'utf8'))

// The codespace is for trying the demo: a reader clicks the badge and gets the
// site and the guide, with nothing to set up and no contributor tooling.
describe('the Codespaces devcontainer', () => {
  test('uses the stock Node 22 image', () => {
    expect(config().image).toBe('mcr.microsoft.com/devcontainers/javascript-node:22')
  })

  test('installs the demo, not the tools', () => {
    expect(config().postCreateCommand).toBe('npm ci')
  })

  test('starts the site where the reader can see it', () => {
    expect(config().postAttachCommand).toBe('npm run dev')
  })

  test('opens the guide', () => {
    expect(config().customizations.codespaces.openFiles).toEqual(['DEMO.md'])
  })

  test('previews the site and hides the mock', () => {
    const { forwardPorts, portsAttributes } = config()
    expect(forwardPorts).toEqual([3000])
    expect(portsAttributes['3000']).toEqual({ label: 'Umami demo', onAutoForward: 'openPreview' })
    expect(portsAttributes['3005'].onAutoForward).toBe('silent')
  })

  test('adds no contributor tooling', () => {
    const { customizations, hostRequirements } = config()
    expect(customizations.vscode.extensions).toEqual(['Vue.volar'])
    expect(hostRequirements).toBeUndefined()
  })
})
