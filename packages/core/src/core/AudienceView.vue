<script setup lang="ts">
import { Maximize2, X } from '@lucide/vue'
import SlideViewport from './SlideViewport.vue'
import DeckSlide from '../runtime/DeckSlide.vue'
import type { DeckDefinition, DeckTheme, SlideDefinition } from './types'
import { useI18n } from '../i18n'

withDefaults(defineProps<{
  deck: DeckDefinition
  slide: SlideDefinition
  showControls?: boolean
  theme?: DeckTheme
}>(), {
  theme: 'default',
})

const emit = defineEmits<{
  fullscreen: []
  exit: []
}>()

const { t } = useI18n()
</script>

<template>
  <main class="audience-shell" :aria-label="t('app.stageLabel')">
    <SlideViewport :theme="theme">
      <DeckSlide :deck="deck" :slide="slide" />
    </SlideViewport>
    <div v-if="showControls" class="audience-controls">
      <span>{{ t('app.presenter.manualHint') }}</span>
      <button type="button" @click="emit('fullscreen')">
        <Maximize2 :size="18" aria-hidden="true" />
        {{ t('app.fullscreen') }}
      </button>
      <button type="button" :aria-label="t('app.presenter.exit')" @click="emit('exit')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>
  </main>
</template>

<style scoped>
.audience-shell {
  position: relative;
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

.audience-controls {
  position: absolute;
  z-index: 10;
  right: 20px;
  bottom: 20px;
  left: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-panel);
  color: var(--ink);
  background: var(--surface-slide);
  box-shadow: var(--shadow-slide);
  font-size: 13px;
}

.audience-controls button {
  display: inline-flex;
  flex: none;
  min-height: 40px;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-control);
  color: var(--ink);
  font-weight: 600;
}

.audience-controls button:first-of-type {
  border-color: var(--accent);
  color: var(--on-dark);
  background: var(--accent);
}

.audience-controls button:last-of-type {
  width: 40px;
  padding: 6px;
}
</style>
