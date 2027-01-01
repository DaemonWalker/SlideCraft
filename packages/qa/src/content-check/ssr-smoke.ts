import path from 'node:path'
import type { ViteDevServer } from 'vite'
import { SUPPORTED_LOCALES } from './constants.ts'
import { pushIssue, type ContentIssue } from './types.ts'

const SSR_SMOKE_TIMEOUT_MS = 10_000
const MAX_SSR_HTML_LENGTH = 16 * 1024 * 1024

const resolveSlideLocales = (deck: Record<string, any>): string[] => {
  const defaultLocale = typeof deck.defaultLocale === 'string' ? deck.defaultLocale : 'zh-CN'
  const rawLocales: unknown[] = Array.isArray(deck.locales) && deck.locales.length > 0 ? deck.locales : [defaultLocale]
  const locales: string[] = []
  for (const item of rawLocales) {
    if (typeof item === 'string' && (SUPPORTED_LOCALES as string[]).includes(item) && !locales.includes(item)) {
      locales.push(item)
    }
  }
  return locales.length > 0 ? locales : ['zh-CN']
}

export async function runSsrSmokeCheck(
  server: ViteDevServer,
  deck: Record<string, any>,
  context: { entry: string; cwd: string; signal?: AbortSignal },
  errors: ContentIssue[],
): Promise<void> {
  if (!Array.isArray(deck.slides)) return
  const [coreMod, vueMod, serverRendererMod] = await Promise.all([
    server.ssrLoadModule('@slidecraft/core'),
    import('vue'),
    import('@vue/server-renderer'),
  ])
  const DeckSlideComponent = coreMod.DeckSlide
  if (!DeckSlideComponent || typeof coreMod.registerDeckMessages !== 'function') return

  const { createSSRApp, h } = vueMod
  const { renderToString } = serverRendererMod
  coreMod.registerDeckMessages(deck)
  const i18n = coreMod.useI18n()
  const previousLocale = i18n.locale?.value ?? deck.defaultLocale ?? 'zh-CN'
  const locales = resolveSlideLocales(deck)

  try {
    for (const locale of locales) {
      if (context.signal?.aborted) return
      i18n.setLocale(locale)
      for (const slide of deck.slides) {
        if (context.signal?.aborted) return
        if (!slide || typeof slide !== 'object') continue
        const slideId = typeof slide.id === 'string' && slide.id ? slide.id : '-'
        const rawFile = slide.component && typeof slide.component === 'object'
          ? (slide.component as { __file?: unknown }).__file
          : undefined
        const file = typeof rawFile === 'string'
          ? path.resolve(context.cwd, rawFile.split('?')[0])
          : context.entry

        const vueWarnings: string[] = []
        const app = createSSRApp({
          render: () => h(DeckSlideComponent, { deck, slide }),
        })
        app.config.warnHandler = (msg: string) => {
          if (vueWarnings.length < 10) vueWarnings.push(msg)
        }
        let timer: ReturnType<typeof setTimeout> | undefined
        try {
          const html = await Promise.race([
            renderToString(app),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                reject(new Error(`SSR 渲染超过 ${SSR_SMOKE_TIMEOUT_MS}ms 未完成（可能存在死循环或超长同步计算）`))
              }, SSR_SMOKE_TIMEOUT_MS)
            }),
          ])
          if (html.length > MAX_SSR_HTML_LENGTH) {
            throw new Error(`SSR 渲染输出 HTML 长度 ${html.length} 超过上限 ${MAX_SSR_HTML_LENGTH}（可能存在异常循环渲染）`)
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const stack = error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined
          pushIssue(errors, {
            rule: 'slide-render-failed',
            severity: 'error',
            file,
            slideId,
            locale,
            path: 'component.render',
            message: `页面 ${slideId} 在语言 ${locale} 下 SSR 渲染烟测失败：${message}`,
            suggestion: '根据第一手报错修复 setup/模板渲染异常（常见原因：Slide.vue 漏 import 外壳导致自递归栈溢出、CodeDiff 的 lines 传错类型、tm() 缺字段返回 undefined 后调用 .map）；排查组件渲染问题不要只看 vue-tsc / vite build，并记得 SSR 烟测不执行 onMounted 与 DOM 尺寸测量，仍需运行 visual 实看截图。',
            ...(stack || vueWarnings.length > 0
              ? { details: { ...(stack ? { stack } : {}), ...(vueWarnings.length > 0 ? { vueWarnings } : {}) } }
              : {}),
          })
        } finally {
          if (timer) clearTimeout(timer)
        }
      }
    }
  } finally {
    i18n.setLocale(previousLocale)
  }
}
