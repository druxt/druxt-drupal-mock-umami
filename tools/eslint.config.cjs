// ESLint for the site, the theme, the scripts and the tools themselves.
// The root's eslint.config.js is this file: the plugins resolve from here,
// where they are installed.
const js = require('@eslint/js')
const prettier = require('eslint-config-prettier')
const vue = require('eslint-plugin-vue')
const globals = require('globals')

module.exports = [
  {
    ignores: ['**/node_modules/', '.nuxt/', 'dist/', 'coverage/', 'reports/', 'vendor/'],
  },
  js.configs.recommended,
  ...vue.configs['flat/vue2-essential'],
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      // A catch that carries on is written `catch {}`, with a comment where
      // the reason is not plain, and a caught error may go unread.
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { caughtErrors: 'none' }],
    },
  },
  {
    // What webpack builds for the browser as well as the server.
    files: ['**/*.vue', 'theme-*/{locales,plugins,templates,utils}/**/*.js', 'demo/plugin.js'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: [
      '**/*.cjs',
      'commitlint.config.js',
      'eslint.config.js',
      'jest.config.js',
      'theme-*/module.js',
    ],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    files: ['test/**'],
    languageOptions: { globals: globals.jest },
  },
  {
    // Druxt names a wrapper by its path, so components/druxt/menu/Main.vue is
    // DruxtMenuMain, and Nuxt names a layout by its file. Neither is the
    // one-word name the rule sees.
    files: ['**/*.vue'],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
  // Formatting is Prettier's, so the rules that argue with it are off.
  prettier,
]
