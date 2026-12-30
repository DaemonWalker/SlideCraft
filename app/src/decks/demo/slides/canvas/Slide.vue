<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import TwoColumn from '../../../../components/layout/TwoColumn.vue'
import Stack from '../../../../components/layout/Stack.vue'
import Metric from '../../../../components/content/Metric.vue'
import BulletList from '../../../../components/content/BulletList.vue'
import ImageFigure from '../../../../components/content/ImageFigure.vue'
import viewportDiagram from '../../../../assets/viewport-diagram.svg'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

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
