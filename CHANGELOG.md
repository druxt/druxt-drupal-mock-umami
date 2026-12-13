# Changelog

Changes to this demo are recorded here. The format is
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- A guide for a first visit. `DEMO.md` welcomes a reader and gives five things
  to try, in plain text that reads well unrendered, and StackBlitz opens on it.
  Demo mode puts the same steps on a "Try this demo" card in the corner of the
  site, and `demo: false` in `nuxt.config.js` turns it off. The two components
  the steps start with say what to try in a comment at the top.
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

### Fixed

- Stopping the demo stops the mock and Nuxt. Each was started through `npx`,
  which does not pass a signal on, so the mock kept port 3005 after Nuxt exited
  or after `npm run dev` was sent an interrupt or a terminate signal. Outside
  StackBlitz each is now started directly, and the script stops both when it
  is told to stop.
- A mock that exits while the demo starts ends the demo at once, in place of a
  minute's wait for an answer.
