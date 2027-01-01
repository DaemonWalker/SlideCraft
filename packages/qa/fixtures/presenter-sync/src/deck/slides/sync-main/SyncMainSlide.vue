<script setup lang="ts">
import { computed } from 'vue'
import { ImageFigure, Slide, StepReveal, TabPanel, useSlideI18n } from '@slidecraft/core'
import diagramUrl from '../../assets/diagram.svg'

const { t } = useSlideI18n()
const steps = computed(() => [
  { title: t('s1'), description: 'Step one detail' },
  { title: t('s2'), description: 'Step two detail' },
  { title: t('s3'), description: 'Step three detail' },
])
const alphaTabs = [
  { id: 'alpha-1', label: 'Alpha One' },
  { id: 'alpha-2', label: 'Alpha Two' },
]
const betaTabs = [
  { id: 'beta-1', label: 'Beta One' },
  { id: 'beta-2', label: 'Beta Two' },
]
</script>

<template>
  <Slide :title="t('title')" :subtitle="t('subtitle')" :duration="t('duration')">
    <div class="sync-layout">
      <TabPanel :items="alphaTabs" tabGroupKey="alpha" ariaLabel="Alpha tabs">
        <template #alpha-1><p class="alpha-panel-one">Alpha panel one</p></template>
        <template #alpha-2><p class="alpha-panel-two">Alpha panel two</p></template>
      </TabPanel>
      <TabPanel :items="betaTabs" tabGroupKey="beta" ariaLabel="Beta tabs">
        <template #beta-1><p class="beta-panel-one">Beta panel one</p></template>
        <template #beta-2><p class="beta-panel-two">Beta panel two</p></template>
      </TabPanel>
    </div>
    <div class="sync-step">
      <StepReveal :steps="steps" :keyboard="true" />
    </div>
    <div class="sync-figure">
      <ImageFigure :src="diagramUrl" alt="Sync diagram" data-testid="sync-preview-fig" />
    </div>
  </Slide>
</template>

<style scoped>
.sync-layout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 32px;
  margin-bottom: 24px;
}

.sync-figure {
  width: 420px;
  margin-top: 20px;
}

.sync-figure :deep(.image-figure__canvas img) {
  max-height: 160px;
}
</style>
