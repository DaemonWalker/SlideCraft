import type { Component } from 'vue'
import type { DeckDefinition, DeckMessages, Locale, LocaleMessages, SlideContent, SlideDefinition } from './types'

export interface SlideInput<TContent extends SlideContent = SlideContent> {
  id: string
  component: Component
  content: LocaleMessages<TContent>
}

export function defineSlide<TContent extends SlideContent>(
  definition: SlideInput<TContent>,
): SlideDefinition & { content: LocaleMessages<TContent> } {
  return definition
}

export function defineDeck<TDeck extends DeckDefinition>(deck: TDeck): TDeck {
  return deck
}

export type { DeckMessages, Locale, LocaleMessages, SlideContent }
