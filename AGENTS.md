# Agent instructions

A Druxt demo site on Nuxt 2 that runs against a mock Drupal, with no Drupal
site. Most people meet it on StackBlitz, which installs the root package and
runs `npm run dev` in the visitor's browser.

## Rules

- **The root `package.json` is what a visitor installs.** Never add a lint,
  test or build-time tool to it, as a dependency or a devDependency. Tools go
  in `tools/package.json`, which only contributors and the pipeline install.
  A change to the root's dependencies or its lock file changes every
  visitor's start, so make one only when the site itself needs it.
- **`npm install && npm run dev` must keep working**, here and on StackBlitz:
  the site on port 3000, the mock on 3005, Nuxt behind the loading page.
  StackBlitz cannot be tested from the pipeline, so say when a change to
  `scripts/` has not been tried there.
- **This repository is public.** Nothing that resolves only on a private
  network may reach a tracked file: no internal URLs, hostnames, repository
  names or issue links, in any file including comments and lock files.
  `npm run lint:private` enforces the URL-shaped half of this.
- **Conventional Commits**, and the same for pull request and merge request
  titles. This repository squash-merges, so the title becomes the commit
  subject, and a prose title breaks the next push to the target branch.
- **No AI tool is credited.** No co-author trailer naming an assistant, no
  generated-with footer, no session link, in commits, descriptions or tracked
  files. The work is the author's. The commit-msg hook rejects it locally, and
  `npm run lint:attribution` and the pipeline check the rest.
- **The coverage floor in `jest.config.js` goes up, never down.**
- **An advisory is accepted by a person, not by the check.** Do not run
  `npm run lint:audit -- --write` to make the audit pass without reading what
  it adds to `tools/audit-accepted.json`.
- **Never bypass the hooks.** If the tools are not installed, install them:
  `npm run tools:install`.

## Layout

| Path               | Purpose                                                                |
| ------------------ | ---------------------------------------------------------------------- |
| `nuxt.config.js`   | The site: Druxt pointed at the mock, the proxy and the theme           |
| `components/`      | The site's own components, which replace the theme's of the same name  |
| `DEMO.md`, `demo/` | The first-visit guide, and demo mode: the card of steps in the site    |
| `theme-*/`         | The Druxt theme, an npm workspace of the root package                  |
| `scripts/`         | What `npm run dev` runs: the mock, the loading page, then Nuxt         |
| `overlays/`        | Recorded answers the mock serves over its preset                       |
| `vendor/`          | A packed package the theme depends on, until it is published           |
| `test/`            | Jest tests for `scripts/`, the theme's Nuxt module and `tools/`        |
| `tools/`           | The lint and test tools, their configuration and the repository checks |
| `.githooks/`       | Committed hooks, enabled by `npm run tools:install`                    |
| `.gitlab/scripts/` | Content checks, copied from the standard                               |

The configuration files at the root that only point into `tools/`
(`eslint.config.js`, `commitlint.config.js`, `jest.config.js`) are there
because each tool, and the standard's checker, looks for them at the root.

## Commands

```sh
npm install            # the site, as a visitor gets it
npm run dev            # the mock on 3005, the site on 3000
npm run build          # the site built against the mock
npm run tools:install  # the lint and test tools, and the git hooks
npm test               # unit tests, coverage floor enforced
npm run lint           # every linter that needs no network
npm run lint:audit     # advisories, against the accepted list
```

## Toolchain

Node 22 for the tools, pinned in `.mise.toml`. The site runs on Node 18 and
later. Nuxt 2 builds with webpack 4, which needs Node's legacy OpenSSL
provider on Node 17 and later; `scripts/start.mjs` sets it. npm is pinned in
`packageManager`, and the pipeline takes it through corepack.
