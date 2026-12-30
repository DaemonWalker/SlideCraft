<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, Callout, CodeBlock, Slide, TwoColumn, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const points = computed(() => tm<string[]>('points'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :duration="optionalText('duration')"
    :footer="optionalText('footer')"
    density="regular"
  >
    <TwoColumn ratio="7fr 5fr" align="start">
      <template #left>
        <CodeBlock :code="t('code')" :language="optionalText('language')" :caption="optionalText('codeCaption')" />
      </template>
      <template #right>
        <BulletList :items="points" />
      </template>
    </TwoColumn>
    <Callout v-if="optionalText('callout')" :title="optionalText('calloutLabel')">{{ t('callout') }}</Callout>
  </Slide>
</template>
