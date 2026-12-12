// Points git at the committed hooks in .githooks/, when the tools are
// installed. `core.hooksPath` is a setting of each clone, not something the
// repository carries, so without this a clone has the hooks on disk and none
// of them running.
//
// Quiet on failure: a CI install runs this too, in a container that will
// never make a commit, and an install from a copy with no git has no hooks to
// enable.
import { execFileSync } from 'node:child_process'

const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'] })

try {
  git('rev-parse', '--git-dir')
} catch {
  process.exit(0)
}

try {
  git('config', 'core.hooksPath', '.githooks')
  console.log('Git hooks enabled from .githooks/')
} catch (error) {
  console.warn(`Could not enable the git hooks: ${error.message}`)
  console.warn('Run `npm run hooks:install` by hand before you commit.')
}
