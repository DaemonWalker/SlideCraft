<script setup lang="ts">
import { BulletList, ImageFigure, Metric, Slide, Stack, TwoColumn, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'
import viewportDiagram from '../../assets/viewport-diagram.svg'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
  >
    <TwoColumn ratio="0.85fr 1.15fr" :gap="64">
      <template #left>
        <Stack :gap="34">
          <Metric value="1920 × 1080" label="DESIGN CANVAS" :description="t('metricDescription')" />
          <BulletList :items="bullets" />
        </Stack>
      </template>
      <template #right>
        <ImageFigure :src="viewportDiagram" :alt="t('imageAlt')" :caption="t('imageCaption')" />
      </template>
    </TwoColumn>
  </Slide>
</template>
