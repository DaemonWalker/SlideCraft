<script setup lang="ts">
import { Callout, CodeBlock, FlowDiagram, Slide, Stack, TwoColumn, useSlideI18n } from '@slidecraft/core'
import { computed } from 'vue'

const { t, tm } = useSlideI18n()
const flow = computed(() => tm<{ title: string; description: string }[]>('flow'))
const formula = `scale = min(
  1,
  availableWidth / 1920,
  availableHeight / 1080
)`
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
  >
    <Stack :gap="52">
      <FlowDiagram :items="flow" />
      <TwoColumn ratio="1fr 1fr" :gap="48">
        <template #left><CodeBlock :code="formula" language="ts" :caption="t('formulaCaption')" /></template>
        <template #right>
          <Callout :title="t('calloutTitle')" tone="success">
            {{ t('calloutBody') }}
          </Callout>
        </template>
      </TwoColumn>
    </Stack>
  </Slide>
</template>
