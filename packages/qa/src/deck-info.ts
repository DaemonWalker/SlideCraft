import type { BrowserContext, Locator, Page } from 'playwright-core'

export interface DeckRuntimeInfo {
  slideCount: number
  locales: string[]
  defaultLocale: string
}

export const CAPTURE_CSS = `
html, body { margin: 0 !important; padding: 0 !important; background: var(--surface-app, #eef2f5) !important; overflow: hidden !important; }
.app-shell { display: block !important; width: 100vw !important; height: 100vh !important; overflow: hidden !important; }
.toolbar, .navigation, .progress-track, .fullscreen-exit { display: none !important; }
.deck-stage { width: 100vw !important; height: 100vh !important; padding: 0 !important; margin: 0 !important; overflow: hidden !important; }
.slide-viewport { width: 1920px !important; height: 1080px !important; }
.slide-frame { width: 1920px !important; height: 1080px !important; }
.slide-canvas { transform: none !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }
`

export function parseListArg(value: string | undefined): string[] | undefined {
  if (!value) return undefined
  const items = value.split(',').map((v) => v.trim()).filter(Boolean)
  return items.length ? items : undefined
}

export function resolveTargetSlides(slideCount: number, slidesArg?: string[] | string): number[] {
  const raw = Array.isArray(slidesArg) ? slidesArg : parseListArg(slidesArg)
  if (!raw || !raw.length) return Array.from({ length: slideCount }, (_, i) => i + 1)
  const pages = new Set<number>()
  for (const item of raw) {
    if (String(item).includes('-')) {
      const [a, b] = String(item).split('-').map(Number)
      if (Number.isInteger(a) && Number.isInteger(b)) {
        for (let n = a; n <= b; n += 1) if (n >= 1 && n <= slideCount) pages.add(n)
      }
    } else {
      const n = Number(item)
      if (Number.isInteger(n) && n >= 1 && n <= slideCount) pages.add(n)
    }
  }
  return [...pages].sort((a, b) => a - b)
}

export function buildPageUrl(baseUrl: string, pageNumber?: number, query = ''): string {
  const url = new URL(baseUrl)
  if (query) {
    const extra = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query)
    for (const [key, value] of extra) url.searchParams.set(key, value)
  }
  if (pageNumber !== undefined) url.hash = `/${pageNumber}`
  return url.href
}

export async function seedLocaleStorage(context: BrowserContext, locale: string) {
  await context.addInitScript((value) => {
    try {
      window.localStorage.setItem('slidecraft-locale', value)
    } catch {
      // storage may be disabled; LanguagePicker fallback handles switching.
    }
  }, locale)
}

export async function readDeckRuntimeInfo(page: Page): Promise<DeckRuntimeInfo> {
  await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
  await page.waitForFunction(() => Boolean(document.querySelector('[data-slidecraft-canvas] [data-slide-id]')), undefined, { timeout: 15_000 })
  return page.evaluate(() => {
    const shell = document.querySelector('.app-shell')
    const rawCount = shell?.getAttribute('data-slide-count')
    const count = rawCount ? Number(rawCount) : NaN
    const localesAttr = shell?.getAttribute('data-locales')
    const locales = localesAttr ? localesAttr.split(',').map((s) => s.trim()).filter(Boolean) : [document.documentElement.lang || 'zh-CN']
    const defaultLocale = shell?.getAttribute('data-default-locale') || locales[0] || 'zh-CN'
    return {
      slideCount: Number.isFinite(count) && count > 0 ? count : 0,
      locales,
      defaultLocale,
    }
  })
}

export async function applyCaptureCss(page: Page): Promise<void> {
  const hasStyle = await page.evaluate(() => Boolean(document.getElementById('slidecraft-qa-capture-style')))
  if (!hasStyle) {
    await page.addStyleTag({ content: CAPTURE_CSS }).then((handle) => {
      // tag the style element so subsequent hash navigations do not duplicate it
      return handle.evaluate((el: Element) => el.setAttribute('id', 'slidecraft-qa-capture-style')).catch(() => undefined)
    })
  }
}

export function canvasLocator(page: Page): Locator {
  return page.locator('[data-slidecraft-canvas]').first()
}

export async function readCurrentSlideId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-slidecraft-canvas]')
    const el = canvas?.querySelector('[data-slide-id]')
    return el?.getAttribute('data-slide-id') ?? ''
  })
}

export async function navigateToPage(page: Page, pageNumber: number, expectedSlideId?: string): Promise<string> {
  const prevId = await readCurrentSlideId(page).catch(() => '')
  await page.evaluate((n) => {
    window.location.hash = `/${n}`
  }, pageNumber)
  await page.waitForFunction(
    ({ n, prev, expected }) => {
      const hashMatch = window.location.hash.match(/^#\/(\d+)$/)
      if (!hashMatch || Number(hashMatch[1]) !== n) return false
      const canvas = document.querySelector('[data-slidecraft-canvas]')
      const el = canvas?.querySelector('[data-slide-id]')
      const id = el?.getAttribute('data-slide-id') ?? ''
      if (!id) return false
      if (expected) return id === expected
      const counterText = document.querySelector('[data-testid="slide-counter"] strong, .slide-counter strong')?.textContent?.trim()
      if (counterText) return Number(counterText) === n
      return id !== prev || n === 1
    },
    { n: pageNumber, prev: prevId, expected: expectedSlideId ?? '' },
    { timeout: 10_000 },
  )
  return readCurrentSlideId(page)
}

export function languageTrigger(page: Page): Locator {
  return page.locator('.language-picker__trigger').first()
}

export function languageListbox(page: Page): Locator {
  return page.locator('ul[role="listbox"][aria-label]').first()
}

export async function setLocaleViaUi(page: Page, locale: string): Promise<void> {
  const trigger = languageTrigger(page)
  await trigger.waitFor({ state: 'visible', timeout: 10_000 })
  const expanded = await trigger.getAttribute('aria-expanded')
  if (expanded !== 'true') {
    await trigger.click()
    await page.waitForFunction(() => document.querySelector('.language-picker__trigger')?.getAttribute('aria-expanded') === 'true', undefined, { timeout: 5000 })
  }
  const option = page.locator(`ul[role="listbox"] [data-locale="${locale}"]`).first()
  await option.waitFor({ state: 'visible', timeout: 5000 })
  await option.click()
  await page.waitForFunction((loc) => document.documentElement.lang === loc, locale, { timeout: 5000 })
}

export async function ensureLocale(page: Page, locale: string): Promise<void> {
  const current = await page.evaluate(() => document.documentElement.lang)
  if (current === locale) return
  await setLocaleViaUi(page, locale)
}
