<script setup lang="ts">
import { computed } from 'vue'
import { Card, Slide, TwoColumn, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
const left = computed(() => ({ title: t('leftTitle'), body: t('leftBody') }))
</script>

<template>
  <Slide :eyebrow="t('section')" :title="t('title')">
    <TwoColumn>
      <template #left>
        <Card :title="left.title">{{ left.body }}</Card>
      </template>
      <template #right>
        <p class="fixed-en">Fixed code identifier: createSlideCraftApp</p>
      </template>
    </TwoColumn>
  </Slide>
</template>

<style scoped>
.fixed-en {
  font-size: 28px;
}
</style>
