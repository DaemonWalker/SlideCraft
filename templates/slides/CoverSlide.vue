<script setup lang="ts">
import { computed } from 'vue'
import { Slide, TagList, TitleLayout, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const tags = computed(() => tm<string[]>('tags'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide dark :footer="optionalText('footer')">
    <TitleLayout
      :eyebrow="optionalText('eyebrow')"
      :title="t('title')"
      :accent="optionalText('accent')"
      :subtitle="optionalText('subtitle')"
      :meta="optionalText('meta')"
    >
      <template #tags><TagList :items="tags" /></template>
    </TitleLayout>
  </Slide>
</template>
