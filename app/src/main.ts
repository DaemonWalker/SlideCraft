import { createSlideCraftApp } from '@slidecraft/core'
import { demoDeck } from '../../decks/demo'
import { blueprintDeck } from '../../decks/blueprint'

if (import.meta.env.MODE === 'showcase') {
  import('./showcase/ShowcaseApp.vue').then(({ default: ShowcaseApp }) => {
    createSlideCraftApp({ rootComponent: ShowcaseApp })
  })
} else {
  const isBlueprintPreview = new URLSearchParams(window.location.search).get('deck') === 'blueprint'
  createSlideCraftApp({
    deck: isBlueprintPreview ? blueprintDeck : demoDeck,
  })
}
