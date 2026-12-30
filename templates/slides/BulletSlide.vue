<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, Callout, Slide, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :duration="optionalText('duration')"
    :footer="optionalText('footer')"
    density="auto"
  >
    <BulletList :items="bullets" />
    <Callout v-if="optionalText('callout')" :title="optionalText('calloutLabel')">
      {{ t('callout') }}
    </Callout>
  </Slide>
</template>
