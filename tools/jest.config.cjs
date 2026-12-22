// Jest for the scripts that start the demo, the theme's Nuxt module and the
// tools. The root's jest.config.js adds the coverage floor to this.
//
// The scripts are ES modules, which Jest runs as they are, with no transform,
// through Node's --experimental-vm-modules. Coverage is V8's own for the same
// reason: nothing instruments the files.
module.exports = {
  testEnvironment: 'node',
  transform: {},
  moduleFileExtensions: ['mjs', 'js', 'cjs', 'json'],
  testMatch: ['<rootDir>/test/**/*.test.mjs'],
  globalSetup: require.resolve('./jest.setup.cjs'),
  collectCoverage: true,
  coverageProvider: 'v8',
  // Not measured: scripts/dev.mjs starts the demo when it is read, and
  // tools/hooks-install.mjs changes git's settings when it is read. Each is a
  // few lines, and the second is tested from outside, as a command.
  collectCoverageFrom: [
    '<rootDir>/scripts/**/*.mjs',
    '<rootDir>/theme-*/module.js',
    '<rootDir>/theme-*/utils/*.mjs',
    '<rootDir>/demo/module.js',
    '<rootDir>/demo/open.js',
    '<rootDir>/tools/*.mjs',
    '!<rootDir>/scripts/dev.mjs',
    '!<rootDir>/tools/hooks-install.mjs',
  ],
  coverageDirectory: '<rootDir>/coverage',
  // cobertura feeds GitLab's merge request coverage view, and text feeds the
  // coverage figure the pipeline reads from the log.
  coverageReporters: ['cobertura', 'lcov', 'text'],
  reporters: [
    'default',
    [require.resolve('jest-junit'), { outputDirectory: 'reports', outputName: 'junit.xml' }],
  ],
}
