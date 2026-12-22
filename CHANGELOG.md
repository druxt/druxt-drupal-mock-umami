# Changelog

Changes to this demo are recorded here. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- A flag beside each language in the language switch, for the visitor's own
  country: the clock's time zone, then the browser's languages, decide it, so
  a reader in Australia sees Australia's flag beside English. Nothing leaves
  the browser to find this out. On Windows, which draws a flag emoji as two
  letters, the flag is an image.
- Changing language keeps the reader where they were on the page. The
  recipe or article in the other language is fetched before the page
  changes, and the page holds its height until the new one is in.
- The page in the other language is fetched once the page showing has
  settled, so changing language is instant. A generated Nuxt site does this
  with its payload files, which a site served live does not have.
- From tablet width the language switch is in the masthead, so changing
  language doesn't need the menu.
- A guide for a first visit. `DEMO.md` welcomes a reader and gives five things
  to try, in plain text that reads well unrendered, and StackBlitz opens on it.
  Demo mode puts the same steps on a "Try this demo" card in the corner of the
  site, and `demo: false` in `nuxt.config.js` turns it off. The two components
  the steps start with say what to try in a comment at the top.
- Nuxt's own badge in the terminal on StackBlitz, once the site is built, with
  the Nuxt and Druxt versions. Nuxt leaves it out there. The badge gives the
  address to open, on a computer too, where it gave the port behind the
  loading page.
- An "Open in the editor" button on each step of the demo card that names a
  file. It opens the file in StackBlitz's editor, or in the editor on
  `EDITOR` on a computer, so a reader does not have to find it in the file
  list. The server opens only the files the steps name, and only while the
  site runs for editing.
- The Druxt repository standard: committed git hooks, Conventional Commits
  checked by hook and over the merge request range, an attribution check,
  ESLint, Prettier, cspell, markdownlint, yamllint, knip, a private-host lint
  and a Renovate policy.
- A GitLab pipeline running those checks, with gitleaks secret scanning and a
  canary that proves the scanner still detects, the unit tests with their
  coverage, and a build of the site from a clean install.
- A GitHub Actions workflow running the same checks on pull requests, with
  actionlint over it in the GitLab pipeline. Secret scanning on GitHub is
  GitHub's own.
- Unit tests, with an enforced coverage floor, for the scripts that start the
  demo, the loading page and the theme's Nuxt module.
- A dependency audit that fails on a high or critical advisory which is not in
  the committed list of accepted ones, `tools/audit-accepted.json`.
- `tools/`, a package of its own for the lint and test tools. The root package
  stays what a visitor needs, so the demo's install on StackBlitz is unchanged.

### Changed

- The site runs on Druxt 0.26.0, through `druxt-site` 0.16.0, and on
  decoupled-drupal-mock 1.0.0-alpha.5, which records Drupal
  11.5 with Decoupled Router 2.1.0. Druxt reads each language's URL prefix
  from the mock at build and proxies JSON:API and the Decoupled Router under
  it, so `nuxt.config.js` proxies only Drupal's files. Step 4 of the guide
  points at the `baseUrl` line. `axios` moves to 0.35.0, which Druxt 0.26.0
  needs.

### Fixed

- The footer's content blocks stay on screen while the language changes. The
  theme has its own `DruxtBlockBlockContent` for this, until `druxt-blocks`
  does the same.
- Pages with a code sample hydrate in the browser. The sample's `<pre>` in
  druxt-ui-mami held whitespace the server and the browser counted
  differently, so Vue rendered each of those pages again, and logged a
  mismatch in development. druxt-ui-mami is now packed from `b6c382f`, which
  also sets body text in Archivo and keeps the language links in the
  masthead at tablet width.
- Stopping the demo stops the mock and Nuxt. Each was started through `npx`,
  which does not pass a signal on, so the mock kept port 3005 after Nuxt exited
  or after `npm run dev` was sent an interrupt or a terminate signal. Outside
  StackBlitz each is now started directly, and the script stops both when it
  is told to stop.
- A mock that exits while the demo starts ends the demo at once, in place of a
  minute's wait for an answer.
