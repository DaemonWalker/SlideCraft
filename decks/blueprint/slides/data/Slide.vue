<script setup lang="ts">
import { Callout, DataTable, Slide, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const columns = computed(() => tm<string[]>('columns'))
const rows = computed(() => tm<string[][]>('rows'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    :footer="t('footer')"
    footer-right="Engineering Blueprint"
  >
    <DataTable :columns="columns" :rows="rows" :caption="t('caption')" />
    <Callout :title="t('conclusionLabel')" tone="success">{{ t('conclusion') }}</Callout>
  </Slide>
</template>
