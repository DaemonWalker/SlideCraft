import { createSlideCraftApp } from './createSlideCraftApp'
import { demoDeck } from './decks/demo'
import { blueprintDeck } from './decks/blueprint'

if (import.meta.env.MODE === 'showcase') {
  createSlideCraftApp()
} else {
  const isBlueprintPreview = new URLSearchParams(window.location.search).get('deck') === 'blueprint'
  createSlideCraftApp({
    deck: isBlueprintPreview ? blueprintDeck : demoDeck,
  })
}
