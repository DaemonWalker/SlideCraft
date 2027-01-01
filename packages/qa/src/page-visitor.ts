import fs from 'node:fs/promises'
import path from 'node:path'
import type { Browser, BrowserContext, BrowserContextOptions, Page } from 'playwright-core'
import {
  applyCaptureCss,
  buildPageUrl,
  canvasLocator,
  ensureLocale,
  readDeckRuntimeInfo,
  seedLocaleStorage,
  type DeckRuntimeInfo,
} from './deck-info.ts'
import { attachSignalCollectors, type SignalCollectors } from './page-signals.ts'
import {
  captureNavigationFailureScreenshot,
  nextNavFailureAction,
  recoverTargetPage,
  reportNavigationFailure,
  type PagePreparationResult,
} from './navigation-recovery.ts'
import type { QaReporter } from './reporter.ts'

const DEFAULT_VIEWPORT = { width: 1920, height: 1080 }
const HTTP_RE = /^https?:\/\//i

export const safeFilePart = (value: string): string => value.replace(/[^a-zA-Z0-9_-]/g, '_')

export async function installOfflineRouteGuard(
  context: BrowserContext,
  externalRequests: string[],
): Promise<void> {
  await context.route(HTTP_RE, async (route) => {
    const url = route.request().url()
    externalRequests.push(url)
    await route.abort('failed').catch(() => undefined)
  })
}

interface TrackContext {
  trackContext?: <T extends BrowserContext>(context: T) => T
}

const track = <T extends BrowserContext>(context: T, tracker?: TrackContext['trackContext']): T => (
  tracker ? tracker(context) : context
)

export async function probeDeckRuntimeInfo(args: {
  browser: Browser
  baseUrl: string
  query?: string
  viewport?: { width: number; height: number }
  contextOptions?: BrowserContextOptions
  trackContext?: <T extends BrowserContext>(context: T) => T
  setupContext?: (context: BrowserContext) => Promise<void>
}): Promise<DeckRuntimeInfo> {
  const context = track(
    await args.browser.newContext({
      viewport: args.viewport ?? DEFAULT_VIEWPORT,
      deviceScaleFactor: 1,
      ...args.contextOptions,
    }),
    args.trackContext,
  )
  try {
    if (args.setupContext) await args.setupContext(context)
    const page = await context.newPage()
    await page.goto(buildPageUrl(args.baseUrl, 1, args.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
    return await readDeckRuntimeInfo(page)
  } finally {
    await context.close().catch(() => undefined)
  }
}

interface LocaleSessionCommon {
  browser: Browser
  locale: string
  baseUrl: string
  firstSlide?: number
  query?: string
  viewport?: { width: number; height: number }
  reducedMotion?: 'no-preference' | 'reduce'
  emulateReducedMotion?: boolean
  applyCss?: boolean
  contextOptions?: BrowserContextOptions
  trackContext?: <T extends BrowserContext>(context: T) => T
  setupContext?: (context: BrowserContext) => Promise<void>
}

interface LocaleSessionWithoutSignals extends LocaleSessionCommon {
  signalOptions?: undefined
}

interface LocaleSessionWithSignals extends LocaleSessionCommon {
  signalOptions: { warnings?: boolean }
}

interface LocaleSessionBaseValue {
  context: BrowserContext
  page: Page
}

interface LocaleSessionSignalsValue extends LocaleSessionBaseValue {
  signals: SignalCollectors
}

export function withLocalePageSession<T>(
  args: LocaleSessionWithSignals & { run: (session: LocaleSessionSignalsValue) => Promise<T> },
): Promise<T>
export function withLocalePageSession<T>(
  args: LocaleSessionWithoutSignals & { run: (session: LocaleSessionBaseValue) => Promise<T> },
): Promise<T>
export async function withLocalePageSession<T>(
  args: LocaleSessionCommon & {
    signalOptions?: { warnings?: boolean }
    run: (session: any) => Promise<T>
  },
): Promise<T> {
  const context = track(
    await args.browser.newContext({
      viewport: args.viewport ?? DEFAULT_VIEWPORT,
      deviceScaleFactor: 1,
      ...(args.reducedMotion ? { reducedMotion: args.reducedMotion } : {}),
      ...args.contextOptions,
    }),
    args.trackContext,
  )
  try {
    if (args.setupContext) await args.setupContext(context)
    await seedLocaleStorage(context, args.locale)
    const page = await context.newPage()
    const signals = args.signalOptions ? attachSignalCollectors(page, args.signalOptions) : undefined
    await page.goto(buildPageUrl(args.baseUrl, args.firstSlide ?? 1, args.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
    await ensureLocale(page, args.locale)
    if (args.applyCss !== false) await applyCaptureCss(page)
    if (args.emulateReducedMotion) await page.emulateMedia({ reducedMotion: 'reduce' })
    if (signals) return await args.run({ context, page, signals })
    return await args.run({ context, page })
  } finally {
    await context.close().catch(() => undefined)
  }
}

export async function handleSlideNavigationFailure(args: {
  page: Page
  prep: Extract<PagePreparationResult, { ok: false }>
  reporter: QaReporter
  phase: 'visual' | 'offline' | 'probes' | 'reduced-motion'
  pageIndex: number
  pageId?: string
  locale: string
  consecutiveFailures: number
  hasNextPage: boolean
  nextPageNumber?: number
  signal: AbortSignal
  outDir: string
  baseUrl: string
  query?: string
  applyCssOnRecover?: boolean
  signals?: SignalCollectors
}): Promise<'break' | 'continue'> {
  const { page, prep, locale } = args
  if (args.signal.aborted) throw prep.error
  const failShotRel = path.posix.join(
    'screenshots',
    args.phase,
    `nav-failed-${String(args.pageIndex).padStart(2, '0')}-${safeFilePart(locale)}.png`,
  )
  const failShot = await captureNavigationFailureScreenshot(page, args.outDir, failShotRel)
  const drained = args.signals?.drain()
  reportNavigationFailure({
    reporter: args.reporter,
    rule: prep.rule,
    phase: args.phase,
    pageIndex: args.pageIndex,
    pageId: args.pageId,
    locale,
    error: prep.error,
    screenshot: failShot,
    pageErrors: drained?.pageErrors ?? [],
    pageErrorStacks: drained?.pageErrorStacks ?? [],
  })
  const action = nextNavFailureAction({
    consecutiveFailures: args.consecutiveFailures,
    hasNextPage: args.hasNextPage,
    signalAborted: args.signal.aborted,
  })
  if (action === 'break-locale') return 'break'
  if (action === 'advance') return 'continue'
  if (args.nextPageNumber !== undefined) {
    const recovered = await recoverTargetPage(
      page,
      buildPageUrl(args.baseUrl, 1, args.query),
      locale,
      { applyCss: args.applyCssOnRecover },
    )
    if (!recovered) return 'break'
  }
  return 'continue'
}

export function createPageScreenshotter(
  page: Page,
  outDir: string,
): (screenshotRel: string) => Promise<string> {
  const cache = new Map<string, Promise<string>>()
  return (screenshotRel: string) => {
    let pending = cache.get(screenshotRel)
    if (!pending) {
      pending = (async () => {
        const abs = path.join(outDir, screenshotRel)
        await fs.mkdir(path.dirname(abs), { recursive: true })
        await canvasLocator(page).screenshot({ path: abs, type: 'png' })
        return screenshotRel
      })()
      cache.set(screenshotRel, pending)
    }
    return pending
  }
}
