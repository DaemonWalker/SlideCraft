<script setup lang="ts">
import { computed } from 'vue'
import { Callout, Slide, useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const metrics = computed(() => tm<Array<{ value: string; label: string }>>('metrics'))
const optionalText = (field: string) => tm<string | undefined>(field) ?? ''
</script>

<template>
  <Slide
    :eyebrow="optionalText('eyebrow')"
    :title="t('title')"
    :subtitle="optionalText('subtitle')"
    :footer="optionalText('footer')"
    density="auto"
  >
    <div class="custom-hero">
      <div v-for="item in metrics" :key="item.label" class="custom-hero__item">
        <strong>{{ item.value }}</strong>
        <span>{{ item.label }}</span>
      </div>
    </div>
    <Callout v-if="optionalText('callout')" :title="optionalText('calloutLabel')">{{ t('callout') }}</Callout>
  </Slide>
</template>

<style scoped>
.custom-hero {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 40px;
  width: 100%;
}

.custom-hero__item {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 40px;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface-card, #ffffff);
}

.custom-hero__item strong {
  color: var(--accent);
  font-size: 72px;
  line-height: 1.1;
}

.custom-hero__item span {
  color: var(--ink-muted);
  font-size: 24px;
}
</style>
