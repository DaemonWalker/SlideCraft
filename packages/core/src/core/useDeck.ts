import { computed, onMounted, onUnmounted, ref, toValue } from 'vue'
import type { MaybeRefOrGetter } from 'vue'
import type { DeckDefinition, SlideDefinition } from './types'
import { clampSlideIndex, computeProgress, formatSlideHash, parseSlideHash } from './deckNavigation.ts'

interface UseDeckOptions {
  getDeckTitle?: () => string
  getSlideTitle?: (slide: SlideDefinition) => string
  canSyncFromHash?: () => boolean
}

export function useDeck(deck: MaybeRefOrGetter<DeckDefinition>, options: UseDeckOptions = {}) {
  const slideCount = computed(() => toValue(deck).slides.length)
  const clamp = (index: number) => clampSlideIndex(index, slideCount.value)
  const indexFromHash = () => parseSlideHash(window.location.hash, slideCount.value) ?? 0

  const currentIndex = ref(indexFromHash())
  const currentSlide = computed(() => toValue(deck).slides[currentIndex.value])
  const progress = computed(() => computeProgress(currentIndex.value, slideCount.value))
  const canGoPrevious = computed(() => currentIndex.value > 0)
  const canGoNext = computed(() => currentIndex.value < slideCount.value - 1)

  const updateLocation = () => {
    const hash = formatSlideHash(currentIndex.value)
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash)
    }
    const deckTitle = options.getDeckTitle?.() ?? ''
    const slideTitle = currentSlide.value ? options.getSlideTitle?.(currentSlide.value) ?? '' : ''
    document.title = `${String(currentIndex.value + 1).padStart(2, '0')}｜${slideTitle}｜${deckTitle}`
  }

  const goTo = (index: number) => {
    currentIndex.value = clamp(index)
    updateLocation()
  }
  const next = () => goTo(currentIndex.value + 1)
  const previous = () => goTo(currentIndex.value - 1)
  const onHashChange = () => {
    if (options.canSyncFromHash && !options.canSyncFromHash()) {
      updateLocation()
      return
    }
    currentIndex.value = indexFromHash()
    updateLocation()
  }

  onMounted(() => {
    updateLocation()
    window.addEventListener('hashchange', onHashChange)
  })
  onUnmounted(() => window.removeEventListener('hashchange', onHashChange))

  return {
    currentIndex,
    currentSlide,
    progress,
    canGoPrevious,
    canGoNext,
    goTo,
    next,
    previous,
    updateLocation,
  }
}
