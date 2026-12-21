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

  // `devcontainer up` runs postAttachCommand and waits for it, and that starts
  // the dev server, which never exits: CI has to skip it and start the site
  // with the smoke check instead, with a timeout in case anything else waits.
  test('CI builds it without waiting on the dev server', () => {
    const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')
    const job = workflow.slice(workflow.indexOf('\n  devcontainer:\n'))
    expect(job).toMatch(/^ {4}timeout-minutes: \d+$/m)
    expect(job).toContain('devcontainer up --workspace-folder . --skip-post-attach')
    expect(job).toContain('devcontainer exec --workspace-folder . bash .devcontainer/smoke.sh')
    expect(job).not.toContain('devcontainers/ci@')
  })

  test('adds no contributor tooling', () => {
    const { customizations, hostRequirements } = config()
    expect(customizations.vscode.extensions).toEqual(['Vue.volar'])
    // The Vue extension opens a welcome page of its own on first start, over
    // the guide, saying no Vue project is open.
    expect(customizations.vscode.settings['vue.welcome.show']).toBe(false)
    expect(hostRequirements).toBeUndefined()
  })
})
