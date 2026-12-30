<script setup lang="ts">
import { computed } from 'vue'
import { Card, Slide, Stack, TwoColumn, useSlideI18n } from '@slidecraft/core'

interface ColumnCard {
  title: string
  body: string
}

const { t, tm } = useSlideI18n()
const leftCards = computed(() => tm<ColumnCard[]>('leftCards'))
const rightCards = computed(() => tm<ColumnCard[]>('rightCards'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :footer="optionalText('footer')"
    density="regular"
  >
    <TwoColumn ratio="1fr 1fr" :gap="48" align="start">
      <template #left>
        <Stack :gap="24">
          <Card v-for="card in leftCards" :key="card.title" :title="card.title">{{ card.body }}</Card>
        </Stack>
      </template>
      <template #right>
        <Stack :gap="24">
          <Card v-for="card in rightCards" :key="card.title" :title="card.title" tone="accent">{{ card.body }}</Card>
        </Stack>
      </template>
    </TwoColumn>
  </Slide>
</template>
