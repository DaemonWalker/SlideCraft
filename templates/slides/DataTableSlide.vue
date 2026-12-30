<script setup lang="ts">
import { computed } from 'vue'
import { Callout, DataTable, Slide, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const columns = computed(() => tm<string[]>('columns'))
const rows = computed(() => tm<string[][]>('rows'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :footer="optionalText('footer')"
    density="regular"
  >
    <DataTable :columns="columns" :rows="rows" :caption="optionalText('caption')" />
    <Callout v-if="optionalText('callout')" :title="optionalText('calloutLabel')" tone="success">
      {{ t('callout') }}
    </Callout>
  </Slide>
</template>
