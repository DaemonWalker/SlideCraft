<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import DataTable from '../../../../components/content/DataTable.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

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
