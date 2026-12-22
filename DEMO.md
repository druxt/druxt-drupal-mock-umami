# Welcome to the Druxt demo

This is a whole website, and you are looking at it in your browser. You
install nothing on your computer, and your changes stay inside this demo.
Break it as much as you like. To start again, reload the page in StackBlitz,
or run `git checkout . && git clean -fd` in the terminal in GitHub Codespaces.

The site is the Umami food magazine, Drupal's own demo. Druxt draws every
page from what Drupal sends, using Vue components you can edit.

Reading tip: this file reads fine as it is. For a formatted view, press the
"Open Preview to the Side" button at the top right of the editor.

## How the screen is laid out

- On the left, the files. This is the code of the site.
- On the right, the site itself, live.
- At the bottom, the terminal, where the site was started.

The first start takes a few minutes. In GitHub Codespaces, GitHub first shows
a warning page about a development port in its place: choose Continue. When the food magazine appears on the
right, you are ready. A green "Try this demo" card sits in its corner with
the same steps as below.

## Five things to try

Each step names a file. Click it in the file list on the left to open it,
or press "Open in the editor" on the card. Save with Ctrl+S, or Cmd+S on a
Mac. The site on the right follows.

A change is shown as a diff: the line to take out starts with -, and the
line to put in starts with +. Type the line without its sign.

### 1. Change every card at once

Open: theme-umami/components/druxt/entity/Teaser.vue

Near the top, swap this line:

    - :title="entity.attributes.title"
    + :title="'Fresh: ' + entity.attributes.title"

Save. Every card on the front page now starts with "Fresh:". One component
draws them all, and the page did not reload.

### 2. Change the recipe page

In the site on the right, click any recipe.

Open: components/druxt/entity/node/recipe/Full.vue

Delete this line:

    - <UmamiStatGrid :stats="stats" />

Save. The cooking times are gone from every recipe. Undo to bring them back.

This file is the site's own version of the recipe page. The theme has one
too, and the site's wins.

### 3. Switch to Spanish

In the site on the right, use the language switch at the top of the page.
Or, in the site's address bar, replace everything after the site's address
with:

    /es

The components are the same ones. Only what Drupal sends has changed.

### 4. See what Drupal sends

There is no Drupal site here. A mock replays the answers a real Drupal gave,
and Druxt cannot tell the difference.

Open: nuxt.config.js

The "druxt" section points Druxt at the mock with this line, and Druxt sends
each language's requests there through the site's own address:

    baseUrl: backend

To see one of those answers, replace everything after the site's address
with:

    /en/jsonapi/node/recipe

### 5. Replace any part of the theme

Everything on the page comes from a file in theme-umami/components.

To change a part, copy its file to the same path under components, then edit
the copy. For example, copy

    theme-umami/components/druxt/menu/Main.vue

to

    components/druxt/menu/Main.vue

and the site uses your copy for the main menu. The recipe page in step 2 was
made the same way.

## Turning the guide off

The green card is "demo mode". To hide it for now, press Hide on the card.

To turn it off, open nuxt.config.js and change this line:

    - demo: true,
    + demo: false,

To remove it for good, delete that line, remove '~/demo/module' from the
modules line above it, and delete the demo folder.

## Where to go next

- The Druxt documentation: <https://druxtjs.org>
- This demo's code: <https://github.com/druxt/druxt-drupal-mock-umami>
- README.md, in the file list, explains how the demo is built.
