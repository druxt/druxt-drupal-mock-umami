// The configuration is with the tools, in tools/jest.config.cjs. The coverage
// floor is here, at the root, where the Druxt repository standard reads it.
const base = require('./tools/jest.config.cjs')

module.exports = {
  ...base,
  rootDir: __dirname,
  // A floor, set from what the tests measured when it was written. It goes
  // up, never down: a change that drops coverage needs a test.
  coverageThreshold: {
    global: {
      statements: 95,
      branches: 95,
      functions: 95,
      lines: 95,
    },
  },
}
