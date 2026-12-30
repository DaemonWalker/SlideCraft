<script setup lang="ts">
import { BulletList, Callout, ComparisonLayout, Slide, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const before = computed(() => tm<string[]>('before'))
const after = computed(() => tm<string[]>('after'))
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
    <ComparisonLayout :before-label="t('beforeLabel')" :after-label="t('afterLabel')">
      <template #before><BulletList :items="before" /></template>
      <template #after><BulletList :items="after" /></template>
    </ComparisonLayout>
    <Callout :title="t('conclusionLabel')" tone="warning">{{ t('conclusion') }}</Callout>
  </Slide>
</template>
