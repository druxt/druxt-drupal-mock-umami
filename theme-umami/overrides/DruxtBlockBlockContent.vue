<template>
  <div>
    <DruxtEntity v-if="propsData" v-bind="propsData" />
  </div>
</template>

<script>
import { DruxtBlocksBlockMixin } from 'druxt-blocks'

/**
 * A content block, such as the footer's promo, in place of druxt-blocks' own
 * component. That one takes the block off the page while it fetches it in a
 * new language, so a language switch made the footer flicker. This one reads
 * the block's entity from the block it is given, which names it already, and
 * the entity stays on screen until its translation is in.
 *
 * To remove once druxt-blocks does the same.
 */
export default {
  name: 'DruxtBlockBlockContent',

  mixins: [DruxtBlocksBlockMixin],

  computed: {
    propsData: ({ block, langcode }) => {
      const { content = [] } = ((block || {}).attributes || {}).dependencies || {}
      if (!content.length) return false
      const [type, bundle, uuid] = content[0].split(':')
      return { key: content[0], langcode, type: `${type}--${bundle}`, uuid }
    },
  },
}
</script>
