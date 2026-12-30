<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import TwoColumn from '../../../../components/layout/TwoColumn.vue'
import Stack from '../../../../components/layout/Stack.vue'
import Card from '../../../../components/content/Card.vue'
import CodeBlock from '../../../../components/content/CodeBlock.vue'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t } = useSlideI18n()
const example = computed(() => `<Slide title="${t('codeTitle')}">
  <TwoColumn ratio="1.2fr 0.8fr">
    <template #left>
      <BulletList :items="steps" />
    </template>
    <template #right>
      <ImageFigure src="./flow.svg" />
    </template>
  </TwoColumn>
</Slide>`)
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :footer="t('footer')"
    :duration="t('duration')"
  >
    <TwoColumn ratio="1.15fr 0.85fr" :gap="56">
      <template #left>
        <CodeBlock :code="example" language="vue" caption="slides/OrderApiSlide.vue" />
      </template>
      <template #right>
        <Stack :gap="22">
          <Card :title="t('templateTitle')" tone="accent">{{ t('templateBody') }}</Card>
          <Card :title="t('layoutTitle')">{{ t('layoutBody') }}</Card>
          <Card :title="t('contentTitle')">{{ t('contentBody') }}</Card>
        </Stack>
      </template>
    </TwoColumn>
  </Slide>
</template>
