<!-- vale off -->
<!-- The alt text describes what the banner shows: the druxt-drupal-mock-umami mark, name and description. The name-colon-description form trips ColonUsage. -->
<a href="https://druxtjs.org">
  <img src="https://raw.githubusercontent.com/druxt/druxt-drupal-mock-umami/0.x/.github/banner.svg" alt="druxt-drupal-mock-umami: A Druxt site on decoupled-drupal-mock&#x27;s Umami preset, with no Drupal site">
</a>
<!-- vale on -->

# Druxt on decoupled-drupal-mock: Umami

[![CI](https://github.com/druxt/druxt-drupal-mock-umami/actions/workflows/ci.yml/badge.svg?branch=0.x)](https://github.com/druxt/druxt-drupal-mock-umami/actions/workflows/ci.yml)
[![Open in StackBlitz](https://developer.stackblitz.com/img/open_in_stackblitz_small.svg)](https://stackblitz.com/github/druxt/druxt-drupal-mock-umami?file=DEMO.md)
[![Open in GitHub Codespaces](https://img.shields.io/badge/Open_in_GitHub_Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/druxt/druxt-drupal-mock-umami?quickstart=1)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A [Druxt](https://druxtjs.org) site with Drupal's Umami demo content and no Drupal site, in the look of the [Umami demo](https://umami.demo.druxtjs.org). The backend is the Umami preset of [decoupled-drupal-mock](https://github.com/Decipher/decoupled-drupal-mock): Drupal 11's JSON:API, Decoupled Router and menu responses, recorded from a real install and served by the mock.

[![The Umami demo's vegan brownies recipe, with a flag beside each language, rendered by Druxt from the mock](.github/poster.png)](https://stackblitz.com/github/druxt/druxt-drupal-mock-umami?file=DEMO.md)

## Try it in StackBlitz

[Open it in StackBlitz](https://stackblitz.com/github/druxt/druxt-drupal-mock-umami?file=DEMO.md). The first start takes a couple of minutes: StackBlitz installs the packages, starts the mock and builds the site in your browser. It opens on [DEMO.md](DEMO.md), a short guide with five things to try, and the site shows the same steps on a "Try this demo" card in its corner.

## Try it in GitHub Codespaces

[Open it in GitHub Codespaces](https://codespaces.new/druxt/druxt-drupal-mock-umami?quickstart=1) for the same demo in VS Code in your browser, with a full terminal. The codespace sets everything up and opens DEMO.md beside the running site. It runs on your own GitHub account's monthly Codespaces allowance: an hour on the default machine uses 2 of the 120 core-hours the free plan includes. Following the link again reopens the same codespace.

## Run it locally

```sh
npm install
npm run dev
```

Open <http://localhost:3000/recipes/borscht-with-pork-ribs>. The Spanish site is at `/es`.

`npm run dev` starts the mock on port 3005, then Nuxt. Port 3000 shows a loading page until Nuxt is ready. The browser never calls the mock directly: `nuxt.config.js` proxies every Drupal request through the site's own origin, so the same setup works in StackBlitz, where the preview can't reach another port.

## Make it yours

Start in `components/druxt/entity/node/recipe/Full.vue`. Druxt names a component by its path, so this file is `DruxtEntityNodeRecipeFull`, the recipe page. The theme has a file with the same name, and the site's file wins. Delete it and the theme's version renders again.

To change any other part, copy the file from `theme-umami/components/` to the same path under `components/` and edit the copy.

## What's in it

The site has three layers. Each one builds on the one before it.

| Layer                                                     | What it does                                                                                                                                                                                                      |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`druxt-ui-mami`](https://github.com/druxt/druxt-ui-mami) | The look: the Umami styles on Bootstrap 4, and the `Umami*` components. They take props and slots, and know nothing of Drupal.                                                                                    |
| [`druxt-theme-umami`](theme-umami), in `theme-umami/`     | The Druxt theme: wrapper components that take each Drupal entity, field, block, menu and view from Druxt and render it with the `Umami*` components, plus the layouts and the site's text in English and Spanish. |
| The site                                                  | `nuxt.config.js` and one component of its own, the recipe page.                                                                                                                                                   |

Themes are the design in [druxt/druxt.js#121](https://github.com/druxt/druxt.js/issues/121). [The theme's README](theme-umami/README.md) covers what it provides and how to override it.

| Path                                        | Purpose                                                                                                                                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nuxt.config.js`                            | Druxt pointed at the mock, the proxy for Drupal's files, and the theme. Druxt proxies JSON:API and the Decoupled Router under each language's prefix.                                                 |
| `components/`                               | The site's overrides of the theme's components.                                                                                                                                                       |
| `DEMO.md` and `demo/`                       | The guide for a first visit. `demo/` is demo mode, a small Nuxt module that adds the "Try this demo" card, with its steps in `demo/steps.json`. Set `demo: false` in `nuxt.config.js` to turn it off. |
| `theme-umami/`                              | The theme, as an npm workspace, so its files are plain files here and in StackBlitz's editor.                                                                                                         |
| `scripts/dev.mjs`                           | Starts the mock and Nuxt together, and stops both when either stops.                                                                                                                                  |
| `vendor/druxt-ui-mami-0.1.0-b6c382f.tgz`    | `druxt-ui-mami`, packed from commit `b6c382f` on its `0.x` branch. It isn't on npm yet, and StackBlitz can't install a GitHub tarball.                                                                |
| `overlays/language-routing-patches.json.gz` | Recorded responses for two patches Druxt needs to resolve `/es` paths, which the preset doesn't include.                                                                                              |

To update `druxt-ui-mami`, run `npm pack --ignore-scripts` in a checkout of it, replace the file in `vendor/` and point `theme-umami/package.json` at the new file.

The overlay records [Decoupled Router #3111456](https://www.drupal.org/i/3111456) and [Druxt #3273228](https://www.drupal.org/i/3273228). It comes from the mock's repository.

The site is read-only. The mock's control routes, for signing in and resetting writes in tests, are turned off.

## Versions

This branch, `0.x`, runs Druxt 0.x on Nuxt 2. On Node 17 and later, Nuxt 2's webpack 4 needs Node's legacy OpenSSL provider, which `scripts/dev.mjs` turns on. A Druxt 2.x version follows the 2.0.0 release.

## Contributing

The lint and test tools are a separate package in `tools/`, so StackBlitz doesn't install them and the demo starts faster. Run `npm run tools:install` to get them and the git hooks, then `npm test` and `npm run lint`. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## Links

- [Druxt documentation](https://druxtjs.org)
- [Druxt Discord](https://discord.druxtjs.org)
- [decoupled-drupal-mock](https://github.com/Decipher/decoupled-drupal-mock)
