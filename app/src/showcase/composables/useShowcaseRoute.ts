import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { DeckDefinition } from '@slidecraft/core'
import { componentCatalog, findComponent } from '../catalog'
import type { CatalogId } from '../catalog'

export type ShowcaseView = 'components' | 'blueprint'

export function useShowcaseRoute(blueprintDeck: DeckDefinition) {
  const idFromHash = (): CatalogId | undefined => {
    const match = window.location.hash.match(/^#\/components\/([a-z0-9-]+)$/)
    return match ? findComponent(match[1])?.id : undefined
  }

  const blueprintHashMatch = (hash: string) => hash.match(/^#\/blueprint(?:\/([a-z0-9-]+))?$/)
  const blueprintSlideFromHash = () => {
    const match = blueprintHashMatch(window.location.hash)
    return match ? blueprintDeck.slides.find((slide) => slide.id === match[1]) ?? blueprintDeck.slides[0] : undefined
  }

  const initialBlueprintSlide = blueprintSlideFromHash()
  const activeView = ref<ShowcaseView>(initialBlueprintSlide ? 'blueprint' : 'components')
  const selectedId = ref<CatalogId>(idFromHash() ?? componentCatalog[0].id)
  const selectedSlideId = ref(initialBlueprintSlide?.id ?? blueprintDeck.slides[0].id)
  const selected = computed(() => findComponent(selectedId.value) ?? componentCatalog[0])
  const selectedIndex = computed(() => componentCatalog.findIndex((item) => item.id === selected.value.id))
  const previousComponent = computed(() => componentCatalog[(selectedIndex.value - 1 + componentCatalog.length) % componentCatalog.length])
  const nextComponent = computed(() => componentCatalog[(selectedIndex.value + 1) % componentCatalog.length])

  const syncFromHash = () => {
    const blueprintSlide = blueprintSlideFromHash()
    activeView.value = blueprintSlide ? 'blueprint' : 'components'
    if (blueprintSlide) selectedSlideId.value = blueprintSlide.id
    else selectedId.value = idFromHash() ?? componentCatalog[0].id
  }

  const selectComponent = (id: CatalogId) => {
    const changed = activeView.value !== 'components' || id !== selectedId.value
    activeView.value = 'components'
    selectedId.value = id
    if (changed) window.history.pushState(null, '', `#/components/${id}`)
  }

  const selectBlueprintSlide = (id: string) => {
    const changed = activeView.value !== 'blueprint' || id !== selectedSlideId.value
    activeView.value = 'blueprint'
    selectedSlideId.value = id
    if (changed) window.history.pushState(null, '', `#/blueprint/${id}`)
  }

  const selectView = (view: ShowcaseView) => {
    if (view === activeView.value) return
    if (view === 'blueprint') selectBlueprintSlide(selectedSlideId.value)
    else selectComponent(selectedId.value)
  }

  onMounted(() => {
    const canonicalHash = activeView.value === 'blueprint'
      ? `#/blueprint/${selectedSlideId.value}`
      : `#/components/${selectedId.value}`
    window.history.replaceState(null, '', canonicalHash)
    window.addEventListener('hashchange', syncFromHash)
    window.addEventListener('popstate', syncFromHash)
  })

  onUnmounted(() => {
    window.removeEventListener('hashchange', syncFromHash)
    window.removeEventListener('popstate', syncFromHash)
  })

  return {
    activeView,
    selectedId,
    selectedSlideId,
    selected,
    previousComponent,
    nextComponent,
    syncFromHash,
    selectComponent,
    selectBlueprintSlide,
    selectView,
  }
}
