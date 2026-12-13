// Starts the mock's Umami preset, waits for it to answer, then starts the Nuxt
// dev server: Druxt reads Drupal's schemas as it starts. Stops both when
// either exits. A loading page answers on the site's port until Nuxt has
// something to show. The work is in start.mjs, where tests can reach it.
import { main } from './start.mjs'

await main(process.argv.slice(2))
