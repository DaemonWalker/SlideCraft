<script setup lang="ts">
import { computed } from 'vue'
import { ArchitectureDiagram, Callout, Slide, useSlideI18n } from '@slidecraft/core'
import type { ArchitectureEdge, ArchitectureNode } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const nodes = computed(() => tm<ArchitectureNode[]>('nodes'))
const edges = computed(() => tm<ArchitectureEdge[]>('edges'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <!-- density 支持 auto / low / regular / full；此处用 low 演示主图成组居中 -->
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :footer="optionalText('footer')"
    density="low"
  >
    <ArchitectureDiagram
      :nodes="nodes"
      :edges="edges"
      :caption="optionalText('caption')"
      :width="1600"
      :height="380"
    />
    <Callout v-if="optionalText('callout')" :title="optionalText('calloutLabel')">{{ t('callout') }}</Callout>
  </Slide>
</template>
