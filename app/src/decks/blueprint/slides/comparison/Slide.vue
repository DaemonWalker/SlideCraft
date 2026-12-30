<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import ComparisonLayout from '../../../../components/layout/ComparisonLayout.vue'
import BulletList from '../../../../components/content/BulletList.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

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
