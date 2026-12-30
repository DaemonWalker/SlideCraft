import { createSlideCraftApp, registerMessages } from '@slidecraft/core'
import { demoDeck } from '../../decks/demo'
import { blueprintDeck } from '../../decks/blueprint'

if (import.meta.env.MODE === 'showcase') {
  void Promise.all([
    import('./showcase/ShowcaseApp.vue'),
    import('./showcase/messages'),
  ]).then(([{ default: ShowcaseApp }, { showcaseMessages }]) => {
    registerMessages('showcase', showcaseMessages)
    createSlideCraftApp({ rootComponent: ShowcaseApp })
  }).catch((error: unknown) => {
    console.error('[SlideCraft] 加载展示站失败。', error)
  })
} else {
  const isBlueprintPreview = new URLSearchParams(window.location.search).get('deck') === 'blueprint'
  createSlideCraftApp({
    deck: isBlueprintPreview ? blueprintDeck : demoDeck,
  })
}
