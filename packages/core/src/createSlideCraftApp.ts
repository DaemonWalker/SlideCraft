import { createApp } from 'vue'
import type { Component } from 'vue'
import App from './App.vue'
import type { DeckDefinition } from './core/types'
import { registerDeckMessages } from './i18n'
import './styles/global.css'
import './styles/themes/engineering-blueprint.css'

export interface CreateSlideCraftAppOptions {
  deck?: DeckDefinition
  mount?: string | Element
  /**
   * Optional custom root component for development shells (such as the component
   * showcase in app/src/main.ts). Keeps showcase code out of @slidecraft/core and
   * out of standalone courseware bundles.
   */
  rootComponent?: Component
}

export function createSlideCraftApp(options: CreateSlideCraftAppOptions = {}) {
  const mountTarget = options.mount ?? '#app'

  if (options.rootComponent) {
    return createApp(options.rootComponent).mount(mountTarget)
  }

  if (!options.deck) {
    throw new Error('[SlideCraft] createSlideCraftApp({ deck }) requires a DeckDefinition.')
  }

  registerDeckMessages(options.deck)

  return createApp(App, {
    deck: options.deck,
  }).mount(mountTarget)
}
