<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import Grid from '../../../../components/layout/Grid.vue'
import FlowDiagram from '../../../../components/content/FlowDiagram.vue'
import Card from '../../../../components/content/Card.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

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
