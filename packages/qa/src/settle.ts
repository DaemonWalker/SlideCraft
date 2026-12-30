import type { Page } from 'playwright-core'

export interface SettleOptions {
  timeoutMs?: number
  scopeSelector?: string
}

export interface SettleResult {
  durationMs: number
  timedOut: boolean
  fontsTimedOut: boolean
  failedImages: string[]
  timedOutAnimations: number
  skippedInfinite: number
}

export function settleInBrowser(opts: { timeoutMs: number; scopeSelector: string }) {
  const start = performance.now()
  const budgetMs = Math.max(500, opts.timeoutMs || 3000)
  const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const withTimeout = <T>(promise: Promise<T> | PromiseLike<T>, ms: number): Promise<string> =>
    Promise.race([
      Promise.resolve(promise).then(() => 'done', () => 'rejected'),
      new Promise<string>((resolve) => setTimeout(() => resolve('timeout'), Math.max(1, ms))),
    ])

  return (async (): Promise<SettleResult> => {
    await nextFrame()
    await nextFrame()

    let fontsTimedOut = false
    const fontFaceSet = (document as Document).fonts
    if (fontFaceSet && fontFaceSet.ready) {
      fontsTimedOut = (await withTimeout(fontFaceSet.ready, 1000)) === 'timeout'
    }

    const root = document.querySelector(opts.scopeSelector) ?? document
    const imgs = Array.from(root.querySelectorAll('img'))
    const failedImages: string[] = []
    await Promise.all(imgs.map(async (img) => {
      if (img.complete && img.naturalWidth > 0) return
      if (typeof img.decode === 'function') {
        const result = await withTimeout(img.decode(), 1200)
        if (result !== 'done' && !(img.complete && img.naturalWidth > 0)) {
          failedImages.push(img.currentSrc || img.src)
        }
      } else {
        const result = await withTimeout(new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true })
          img.addEventListener('error', () => resolve(), { once: true })
        }), 1200)
        if (result !== 'done' || !(img.complete && img.naturalWidth > 0)) {
          failedImages.push(img.currentSrc || img.src)
        }
      }
    }))
    for (const img of imgs) {
      const src = img.currentSrc || img.src
      if (img.complete && img.naturalWidth === 0 && !failedImages.includes(src)) failedImages.push(src)
    }

    let timedOutAnimations = 0
    let skippedInfinite = 0
    if (typeof document.getAnimations === 'function') {
      const animations = document.getAnimations()
      const finite: Animation[] = []
      for (const anim of animations) {
        const effect = anim.effect
        const timing = effect && typeof effect.getComputedTiming === 'function' ? effect.getComputedTiming() : undefined
        const iterations = timing && 'iterations' in timing ? (timing as ComputedEffectTiming).iterations : undefined
        if (iterations === Infinity) {
          skippedInfinite += 1
          continue
        }
        if (anim.playState === 'finished') continue
        finite.push(anim)
      }
      if (finite.length > 0) {
        await Promise.all(finite.map(async (anim) => {
          const result = await withTimeout(anim.finished.catch(() => undefined), 1000)
          if (result === 'timeout') timedOutAnimations += 1
        }))
      }
    }

    await nextFrame()
    await nextFrame()

    const durationMs = Math.round((performance.now() - start) * 100) / 100
    return {
      durationMs,
      timedOut: durationMs > budgetMs + 500,
      fontsTimedOut,
      failedImages: [...new Set(failedImages)],
      timedOutAnimations,
      skippedInfinite,
    }
  })()
}

export async function settlePage(page: Page, options: SettleOptions = {}): Promise<SettleResult> {
  return page.evaluate(settleInBrowser, {
    timeoutMs: options.timeoutMs ?? 3000,
    scopeSelector: options.scopeSelector ?? '[data-slidecraft-canvas]',
  })
}
