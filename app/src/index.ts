export { createSlideCraftApp } from './createSlideCraftApp'
export type { CreateSlideCraftAppOptions } from './createSlideCraftApp'
export { defineDeck, defineSlide } from './core/define'
export type { SlideInput } from './core/define'
export { useI18n, registerDeckMessages, getDeckDefaultLocale, getDeckLocales } from './i18n'
export { useSlideI18n } from './runtime/useSlideI18n'
export { default as DeckSlide } from './runtime/DeckSlide.vue'
export type {
  DeckDefinition,
  DeckMessages,
  DeckTheme,
  Locale,
  LocaleMessages,
  MessageValue,
  SlideContent,
  SlideDefinition,
  SlideDensity,
} from './core/types'
