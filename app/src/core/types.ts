import type { Component } from 'vue'

export type DeckTheme = 'default' | 'engineering-blueprint'

export type SlideDensity = 'auto' | 'low' | 'regular' | 'full'

export type Locale = 'zh-CN' | 'ja' | 'en'

export type MessageValue =
  | string
  | number
  | boolean
  | MessageValue[]
  | { [key: string]: MessageValue }

export type LocaleMessages<T> = Partial<Record<Locale, T>>

export interface SlideContent {
  title: string
  section: string
  duration?: string
  notes?: string
  [key: string]: unknown
}

export interface SlideDefinition {
  id: string
  component: Component
  content: LocaleMessages<SlideContent>
}

export interface DeckMessages {
  title: string
  subtitle?: string
  [key: string]: unknown
}

export interface DeckDefinition {
  id: string
  theme?: DeckTheme
  defaultLocale?: Locale
  locales?: Locale[]
  messages: LocaleMessages<DeckMessages>
  slides: SlideDefinition[]
}
