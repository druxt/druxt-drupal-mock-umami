# Contributing

This demo follows the Druxt repository standard. The checks below run in the
git hooks and in CI, on GitLab and on GitHub, so a change that passes locally
passes in review.

## Two installs

The root package is the demo, and nothing else. StackBlitz installs it for
every visitor, so it holds only what the site needs to run:

```sh
npm install
npm run dev
```

The lint and test tools are a package of their own, in `tools/`, with their
own lock file. Install them when you mean to change something:

```sh
npm run tools:install
```

That also enables the committed hooks in `.githooks/`. The tools need Node 22,
which `.mise.toml` pins. The demo itself runs on Node 18 and later.

Install both before you commit. The pre-commit hook runs knip, which reads the
site's installed packages to tell a dependency from a file, and reports the
mock's command as unlisted when the site is not installed.

Never add a development tool to the root `package.json`. Add it to
`tools/package.json`, with a script there, and a root script that runs it
through `node tools/run.mjs`. A root script whose tools are not installed says
so, and so do the hooks.

## Commits

Conventional Commits, and the same for pull request and merge request titles.
This repository squash-merges, so the title becomes the commit subject, and a
prose title breaks the next push to the target branch.

No AI tool is credited. A co-author trailer naming an assistant, a
generated-with footer or a session link is rejected wherever it appears, in
commits, descriptions and tracked files. The commit-msg hook catches it first,
and `npm run lint:attribution` and the pipeline check the rest.

## Checks

| Command                    | What it checks                                                  |
| -------------------------- | --------------------------------------------------------------- |
| `npm run lint`             | Every linter below that needs no network                        |
| `npm run lint:js`          | ESLint, over the site, the theme, the scripts and the tools     |
| `npm run lint:format`      | Prettier. `npm run lint:format:fix` rewrites                    |
| `npm run lint:md`          | markdownlint                                                    |
| `npm run lint:cspell`      | Spelling. New words go in `.cspell-project-words.txt`           |
| `npm run lint:knip`        | Dependencies that are unused, or used and not declared          |
| `npm run lint:private`     | Private hosts in tracked files                                  |
| `npm run lint:attribution` | AI attribution in commits and tracked files                     |
| `npm run lint:audit`       | Advisories in what the site installs, against the accepted list |
| `npm run lint:renovate`    | The Renovate configuration. Fetches Renovate, so it is slow     |
| `npm test`                 | The unit tests, with the coverage floor                         |
| `npm run build`            | The site, built against the mock                                |

## Tests

`npm test` runs Jest over `test/`, with a coverage floor in `jest.config.js`
measured from this repository's own tests. The floor goes up, never down. If a
change drops coverage, the change needs a test.

The tests cover the scripts that start the demo, the loading page, the theme's
Nuxt module and the tools. They need only the tools installed, not the site.
The site itself is checked by building it: `npm run build`.

## Dependency advisories

`npm run lint:audit` audits what a visitor installs. Nuxt 2 is at the end of
its life and its tree carries advisories no update clears, so the ones already
read are listed in `tools/audit-accepted.json`, each with the dependency that
brings it in, and the file says why each of those dependencies stays as it is.
The check fails on a high or critical advisory that is not listed.

When it fails, update the dependency if an update clears the advisory. If none
does, read the advisory. If it is acceptable here, run `npm run lint:audit --
--write`, check the difference, and add a reason if the advisory arrives
through a dependency the file has none for.

## Private hosts

This repository is public. Nothing that resolves only on a private network may
reach a tracked file, as a URL, in a comment or in a lock file. `npm run
lint:private` checks the URL-shaped half of this and runs in the pipeline.
