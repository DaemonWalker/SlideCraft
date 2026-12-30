<script setup lang="ts">
import { Callout, Card, FlowDiagram, Grid, Slide, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

interface FlowItem {
  title: string
  description?: string
}

interface PointItem {
  title: string
  description: string
}

const { t, tm } = useSlideI18n()
const flow = computed(() => tm<FlowItem[]>('flow'))
const points = computed(() => tm<PointItem[]>('points'))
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
    <FlowDiagram :items="flow" />
    <Grid :columns="3" :gap="24">
      <Card v-for="point in points" :key="point.title" :title="point.title">
        {{ point.description }}
      </Card>
    </Grid>
    <Callout :title="t('conclusionLabel')">{{ t('conclusion') }}</Callout>
  </Slide>
</template>
