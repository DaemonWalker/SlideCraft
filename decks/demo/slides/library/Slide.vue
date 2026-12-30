<script setup lang="ts">
import { DataTable, Slide, Stack, TagList, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const columns = computed(() => tm<string[]>('columns'))
const rows = computed(() => tm<string[][]>('rows'))
const tags = computed(() => tm<string[]>('tags'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
  >
    <Stack :gap="30">
      <DataTable :columns="columns" :rows="rows" />
      <TagList :items="tags" />
    </Stack>
  </Slide>
</template>
