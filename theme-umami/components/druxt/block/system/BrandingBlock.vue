<template>
  <UmamiBrand :tagline="$t('site.tagline')" :to="home" />
</template>

<script>
import { DruxtBlocksBlockMixin } from 'druxt-blocks'
import { homeOf } from '../../../../utils/lang'

/**
 * The Umami logo.svg is a raster-ish mark that sat awkwardly at the new
 * masthead size, so the branding block renders a type wordmark instead. The
 * block is still placed and configured in Drupal. It links to the home page
 * in the language the page is in.
 */
export default {
  mixins: [DruxtBlocksBlockMixin],

  computed: {
    home() {
      return homeOf(this.$route.path)
    },
  },
}
</script>
