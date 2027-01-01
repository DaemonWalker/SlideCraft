import { inject } from 'vue'
import type { MessageValue } from '../core/types'
import { getDeckMessageRoot, readMessage, useI18n } from '../i18n'
import { interpolateMessage, resolveStringWithFallback } from '../i18n/messageUtils.ts'
import { slideContextKey } from './slideContext'

export function useSlideI18n() {
  const context = inject(slideContextKey, null)
  if (!context) {
    throw new Error(
      '[SlideCraft] useSlideI18n() 必须在 <DeckSlide> 包裹的页面组件（或其子组件）的 setup 中调用；'
      + '普通演示、演讲者当前页／下一页和观众视图均已自动使用 DeckSlide 包装。',
    )
  }

  const { locale } = useI18n()
  const warnedKeys = new Set<string>()
  const rootPath = () => `${getDeckMessageRoot(context.deckId)}.slides.${context.slideId}`

  const resolve = (path: string): MessageValue | undefined => {
    const fullPath = path ? `${rootPath()}.${path}` : rootPath()
    return readMessage(fullPath, locale.value) ?? readMessage(fullPath, context.defaultLocale)
  }

  const resolveString = (path: string): string | undefined => {
    const fullPath = path ? `${rootPath()}.${path}` : rootPath()
    return resolveStringWithFallback([
      readMessage(fullPath, locale.value),
      readMessage(fullPath, context.defaultLocale),
    ])
  }

  const t = (path: string, params: Record<string, string | number> = {}): string => {
    const value = resolveString(path)
    if (value === undefined) {
      if (import.meta.env.DEV) {
        const warningKey = `${locale.value}:${path}`
        if (!warnedKeys.has(warningKey)) {
          warnedKeys.add(warningKey)
          console.warn(
            `[SlideCraft] 页面 ${context.deckId}/${context.slideId} 在语言 ${locale.value} 与 defaultLocale `
            + `${context.defaultLocale} 下均缺少字符串字段 "${path}"。`,
          )
        }
      }
      return path
    }
    return interpolateMessage(value, params)
  }

  const tm = <T>(path: string): T => {
    const value = resolve(path)
    if ((value === undefined || value === null) && import.meta.env.DEV) {
      const warningKey = `tm:${locale.value}:${path}`
      if (!warnedKeys.has(warningKey)) {
        warnedKeys.add(warningKey)
        console.warn(
          `[SlideCraft] 页面 ${context.deckId}/${context.slideId} 在语言 ${locale.value} 与 defaultLocale `
          + `${context.defaultLocale} 下均缺少字段 "${path}"（tm）。`,
        )
      }
    }
    return value as T
  }

  return { t, tm }
}
