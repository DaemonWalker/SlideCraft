import type { InjectionKey } from 'vue'
import type { Locale } from '../core/types'

export interface SlideContext {
  readonly deckId: string
  readonly slideId: string
  readonly defaultLocale: Locale
  readonly allocateTabGroupKey?: () => string
}

export const slideContextKey: InjectionKey<SlideContext> = Symbol('slidecraft-slide-context')
