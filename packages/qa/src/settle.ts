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
  const budgetMs = opts.timeoutMs ?? 3000
  const deadline = start + budgetMs
  const remainingBudget = () => Math.max(0, deadline - performance.now())
  const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const withTimeout = <T>(promise: Promise<T> | PromiseLike<T>, ms: number): Promise<'done' | 'rejected' | 'timeout'> => {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve('timeout'), Math.max(0, ms))
      Promise.resolve(promise).then(
        () => { clearTimeout(timer); resolve('done') },
        () => { clearTimeout(timer); resolve('rejected') },
      )
    })
  }

  return (async (): Promise<SettleResult> => {
    let budgetExhausted = false
    if (remainingBudget() > 0) await nextFrame()
    if (remainingBudget() > 0) await nextFrame()

    let fontsTimedOut = false
    const fontFaceSet = (document as Document).fonts
    if (fontFaceSet && fontFaceSet.ready) {
      const fontBudget = Math.min(1000, remainingBudget())
      if (fontBudget <= 0) {
        fontsTimedOut = true
        budgetExhausted = true
      } else {
        fontsTimedOut = (await withTimeout(fontFaceSet.ready, fontBudget)) === 'timeout'
        if (fontsTimedOut && remainingBudget() <= 0) budgetExhausted = true
      }
    }

    const root = document.querySelector(opts.scopeSelector) ?? document
    const imgs = Array.from(root.querySelectorAll('img'))
    const failedImages: string[] = []
    await Promise.all(imgs.map(async (img) => {
      if (img.complete && img.naturalWidth > 0) return
      const imageBudget = Math.min(1200, remainingBudget())
      if (imageBudget <= 0) {
        budgetExhausted = true
        if (!failedImages.includes(img.currentSrc || img.src)) failedImages.push(img.currentSrc || img.src)
        return
      }
      if (typeof img.decode === 'function') {
        const result = await withTimeout(img.decode(), imageBudget)
        if (result !== 'done' && !(img.complete && img.naturalWidth > 0)) {
          failedImages.push(img.currentSrc || img.src)
        }
      } else {
        const result = await withTimeout(new Promise<void>((resolve) => {
          img.addEventListener('load', () => resolve(), { once: true })
          img.addEventListener('error', () => resolve(), { once: true })
        }), imageBudget)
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
          const animBudget = Math.min(1000, remainingBudget())
          if (animBudget <= 0) {
            timedOutAnimations += 1
            budgetExhausted = true
            return
          }
          const result = await withTimeout(anim.finished.catch(() => undefined), animBudget)
          if (result === 'timeout') timedOutAnimations += 1
        }))
      }
    }

    if (remainingBudget() > 0) {
      await nextFrame()
      await nextFrame()
    }

    const elapsed = performance.now() - start
    const durationMs = Math.round(elapsed * 100) / 100
    return {
      durationMs,
      timedOut: budgetExhausted || elapsed - budgetMs > Math.min(50, budgetMs * 0.2),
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
