<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import Stack from '../../../../components/layout/Stack.vue'
import TwoColumn from '../../../../components/layout/TwoColumn.vue'
import FlowDiagram from '../../../../components/content/FlowDiagram.vue'
import CodeBlock from '../../../../components/content/CodeBlock.vue'
import Callout from '../../../../components/content/Callout.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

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
