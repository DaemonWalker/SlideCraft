<script setup lang="ts">
import { ImageFigure, Slide, useSlideI18n } from '@slidecraft/core'
import diagramUrl from '../../assets/diagram.svg'
import EdgeProbe from '../../components/EdgeProbe.vue'

const { t } = useSlideI18n()
</script>

<template>
  <Slide eyebrow="FIXED ENGLISH EYEBROW" :title="t('title')" :subtitle="t('subtitle')" :duration="t('duration')">
    <p class="fixed-en">Fixed English body text: stays identical across locales.</p>
    <div style="width: 680px; margin-top: 20px;">
      <ImageFigure :src="diagramUrl" alt="本地 SVG 流程图" />
    </div>
    <EdgeProbe />
  </Slide>
</template>

<style scoped>
.fixed-en {
  font-size: 28px;
  color: var(--ink-muted);
}
</style>
