<template>
  <component :is="wrapper.component" v-bind="wrapper.props">
    <!-- Label: Above -->
    <div v-if="$scopedSlots['label-above']">
      <slot name="label-above" />
    </div>

    <!-- Label: Inline -->
    <slot v-if="$scopedSlots['label-inline']" name="label-inline" />

    <!-- Items -->
    <div v-for="tag of tags" :key="tag.id" class="d-inline-block">
      <UmamiTag :label="tag.label" :to="tag.to" />
    </div>
  </component>
</template>

<script>
import { DruxtFieldMixin } from 'druxt-entity'
import { mapActions } from 'vuex'
import { langMixin } from '../../../../utils/lang'

export default {
  mixins: [langMixin, DruxtFieldMixin],

  data: () => ({
    tags: [],
  }),

  /**
   * Each referenced term's name and path, asked for by name. A DruxtEntity
   * here would ask for the fields of the term's display, which has neither.
   */
  async fetch() {
    const tags = await Promise.all(
      this.items.map(async ({ type, uuid }) => {
        const resource = await this.getResource({
          id: uuid,
          type,
          prefix: this.lang,
          query: { fields: { [type]: 'name,path' } },
        })
        const attributes = ((resource || {}).data || {}).attributes || {}
        const alias = (attributes.path || {}).alias
        return attributes.name && alias
          ? { id: uuid, label: attributes.name, to: `${this.prefix}${alias}` }
          : null
      })
    )
    this.tags = tags.filter(Boolean)
  },

  methods: {
    ...mapActions({ getResource: 'druxt/getResource' }),
  },
}
</script>
