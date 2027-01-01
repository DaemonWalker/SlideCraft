<script setup lang="ts">
import { provide } from 'vue'
import type { DeckDefinition, SlideDefinition } from '../core/types'
import { getDeckDefaultLocale } from '../i18n'
import { slideContextKey } from './slideContext'

const props = defineProps<{
  deck: DeckDefinition
  slide: SlideDefinition
}>()

let tabGroupSeq = 0

provide(slideContextKey, {
  get deckId() { return props.deck.id },
  get slideId() { return props.slide.id },
  get defaultLocale() { return getDeckDefaultLocale(props.deck) },
  allocateTabGroupKey: () => String(tabGroupSeq++),
})
</script>

<template>
  <component :is="slide.component" :key="slide.id" :data-slide-id="slide.id" />
</template>
