<script setup lang="ts">
import SlideViewport from './SlideViewport.vue'
import type { SlideDefinition } from './types'
import { useI18n } from '../i18n'

defineProps<{
  slide: SlideDefinition
}>()

const { t } = useI18n()
</script>

<template>
  <main class="audience-shell" :aria-label="t('app.stageLabel')">
    <SlideViewport>
      <component :is="slide.component" :key="slide.id" />
    </SlideViewport>
  </main>
</template>

<style scoped>
.audience-shell {
  width: 100%;
  height: 100dvh;
  overflow: hidden;
  background: var(--surface-dark);
}

.audience-shell :deep(.slide-canvas) {
  border: 0;
  border-radius: 0;
  box-shadow: none;
}
</style>
