<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, Slide, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <Slide :title="t('title')" :subtitle="t('subtitle')" :eyebrow="t('eyebrow')" :footer="t('footer')">
    <BulletList :items="bullets" />
  </Slide>
</template>
