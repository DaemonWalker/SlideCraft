import { createApp } from 'vue'
import App from './App.vue'
import ShowcaseApp from './showcase/ShowcaseApp.vue'
import type { DeckDefinition } from './core/types'
import { registerDeckMessages } from './i18n'
import './styles/global.css'
import './styles/themes/engineering-blueprint.css'

export interface CreateSlideCraftAppOptions {
  deck?: DeckDefinition
  mount?: string | Element
}

export function createSlideCraftApp(options: CreateSlideCraftAppOptions = {}) {
  const mountTarget = options.mount ?? '#app'

  if (import.meta.env.MODE === 'showcase') {
    return createApp(ShowcaseApp).mount(mountTarget)
  }

  if (!options.deck) {
    throw new Error('[SlideCraft] createSlideCraftApp({ deck }) requires a DeckDefinition outside showcase mode.')
  }

  registerDeckMessages(options.deck)

  return createApp(App, {
    deck: options.deck,
  }).mount(mountTarget)
}
