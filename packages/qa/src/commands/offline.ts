import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Browser, BrowserContext } from 'playwright-core'
import { launchEdge } from '../browser.ts'
import { runSession } from '../lifecycle.ts'
import { validateQaConfig } from '../config.ts'
import {
  buildPageUrl,
  canvasLocator,
  ensureLocale,
  navigateToPage,
  readCurrentSlideId,
  readDeckRuntimeInfo,
  resolveTargetLocalesStrict,
  resolveTargetSlides,
  resolveTargetSlidesStrict,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import { measureDataOverflowInBrowser } from '../metrics.ts'
import { attachSignalCollectors } from '../page-signals.ts'
import {
  captureNavigationFailureScreenshot,
  nextNavFailureAction,
  prepareTargetPage,
  recoverTargetPage,
  reportNavigationFailure,
} from '../navigation-recovery.ts'
import type { CommandResult, QaConfig } from '../types.ts'

export interface OfflineOptions {
  cwd?: string
  outDir?: string
  config?: QaConfig
  htmlPath?: string
  html?: string
  query?: string
  headed?: boolean
  edgePath?: string
  slides?: string[] | string
  locales?: string[] | string
  settleTimeoutMs?: number
}

const HTTP_RE = /^https?:\/\//i

async function setupOfflineContext(browser: Browser, session: { trackContext: <T extends BrowserContext>(c: T) => T }, locale: string | undefined, viewport: { width: number; height: number }, externalRequests: string[]) {
  const context = session.trackContext(await browser.newContext({
    offline: true,
    acceptDownloads: true,
    viewport,
    deviceScaleFactor: 1,
  }))
  await context.route(HTTP_RE, async (route) => {
    const url = route.request().url()
    externalRequests.push(url)
    await route.abort('failed').catch(() => undefined)
  })
  if (locale) await seedLocaleStorage(context, locale)
  return context
}

export async function runOfflineCommand(options: OfflineOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const rawHtml = options.htmlPath ?? options.html ?? 'dist/index.html'
  const htmlPath = path.resolve(cwd, rawHtml)
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 3000

  return runSession(
    {
      command: 'offline',
      cwd,
      outDir,
      config,
      args: { htmlPath, slides: options.slides, locales: options.locales },
    },
    async (session) => {
      try {
        validateQaConfig(config)
      } catch (error) {
        session.reporter.addIssue({
          severity: 'error',
          rule: 'qa-config-invalid',
          phase: 'offline',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }

      session.reporter.setMeta({ htmlPath })
      if (!fsSync.existsSync(htmlPath)) {
        throw new Error(`离线 HTML 不存在：${htmlPath}。请先运行 npm run build（或 npm run build:offline）后再执行 offline。`)
      }

      const browser = await launchEdge({
        edgePath: options.edgePath ?? config.edgePath,
        headed: options.headed,
      })
      session.setBrowser(browser)

      const fileUrlObj = new URL(pathToFileURL(htmlPath).href)
      if (options.query) {
        const params = new URLSearchParams(options.query.startsWith('?') ? options.query.slice(1) : options.query)
        for (const [k, v] of params) fileUrlObj.searchParams.set(k, v)
      }
      const baseFileUrl = fileUrlObj.href
      const viewport = { width: 1920, height: 1080 }
      const externalRequests: string[] = []
      const allExternalUrls = new Set<string>()
      const reportedExternal = new Set<string>()

      const probeCtx = await setupOfflineContext(browser, session, undefined, viewport, externalRequests)
      let runtimeInfo: Awaited<ReturnType<typeof readDeckRuntimeInfo>>
      try {
        const probePage = await probeCtx.newPage()
        await probePage.goto(buildPageUrl(baseFileUrl, 1), { waitUntil: 'domcontentloaded', timeout: 30_000 })
        runtimeInfo = await readDeckRuntimeInfo(probePage)
      } finally {
        await probeCtx.close().catch(() => undefined)
      }
      if (!runtimeInfo.slideCount) throw new Error('离线页面未提供有效页数（data-slide-count）。')

      let locales: string[]
      try {
        locales = resolveTargetLocalesStrict(options.locales, config.locales, runtimeInfo.locales)
      } catch (error) {
        session.reporter.locales = []
        session.reporter.addIssue({
          rule: 'target-locales-invalid',
          severity: 'error',
          phase: 'offline',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      session.reporter.locales = locales
      let targetSlides: number[]
      try {
        targetSlides = options.slides !== undefined
          ? resolveTargetSlidesStrict(runtimeInfo.slideCount, options.slides)
          : resolveTargetSlides(runtimeInfo.slideCount)
      } catch (error) {
        session.reporter.addIssue({
          rule: 'target-slides-invalid',
          severity: 'error',
          phase: 'offline',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      const slideIds: Record<number, string> = {}
      const attachmentPages: number[] = []
      let deepLinkAndKeyboardVerified = false
      let externalCursor = 0

      for (const locale of locales) {
        if (session.signal.aborted) break
        const context = await setupOfflineContext(browser, session, locale, viewport, externalRequests)
        try {
          const page = await context.newPage()
          const signals = attachSignalCollectors(page, { warnings: false })
          await page.goto(buildPageUrl(baseFileUrl, targetSlides[0] ?? 1), { waitUntil: 'domcontentloaded', timeout: 30_000 })
          await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
          await ensureLocale(page, locale)

          let consecutiveNavFailures = 0
          let localeNavIncomplete = false
          for (let i = 0; i < targetSlides.length; i += 1) {
            const n = targetSlides[i]
            if (session.signal.aborted) break
            const prep = await prepareTargetPage(page, n, locale)
            if (!prep.ok) {
              localeNavIncomplete = true
              if (session.signal.aborted) throw prep.error
              consecutiveNavFailures += 1
              const failShotRel = path.posix.join('screenshots', 'offline', `nav-failed-${String(n).padStart(2, '0')}-${locale.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`)
              const failShot = await captureNavigationFailureScreenshot(page, outDir, failShotRel)
              reportNavigationFailure({
                reporter: session.reporter,
                rule: prep.rule,
                phase: 'offline',
                pageIndex: n,
                locale,
                error: prep.error,
                screenshot: failShot,
              })
              signals.drain()
              const action = nextNavFailureAction({
                consecutiveFailures: consecutiveNavFailures,
                hasNextPage: i + 1 < targetSlides.length,
                signalAborted: session.signal.aborted,
              })
              if (action === 'break-locale') break
              if (action === 'advance') continue
              const nextN = targetSlides[i + 1]
              if (nextN !== undefined) {
                const recovered = await recoverTargetPage(page, buildPageUrl(baseFileUrl, 1), locale, { applyCss: false })
                if (!recovered) break
              }
              continue
            }
            consecutiveNavFailures = 0
            const slideId = prep.slideId
            slideIds[n] = slideId
            const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })

            const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
            const attachmentCount = await page.locator('a[download]').count()
            if (attachmentCount > 0 && !attachmentPages.includes(n)) attachmentPages.push(n)

            const externalNow = externalRequests.slice(externalCursor)
            externalCursor = externalRequests.length
            const issuesBefore = session.reporter.issues.length
            if (overflowCount > 0) {
              const measured = await page.evaluate(measureDataOverflowInBrowser, { maxOffenders: 10 })
              const topSelectors = measured.items
                .flatMap((item) => item.offenders.slice(0, 3).map((off) => off.selector))
                .filter((sel, idx, arr) => sel && arr.indexOf(sel) === idx)
                .slice(0, 5)
              const baseMessage = `离线模式页面内容超出画布（${overflowCount} 个容器触发 data-overflow）`
              const detailSuffix = topSelectors.length ? `；主要越界元素：${topSelectors.join(', ')}` : '；未定位到具体越界元素'
              const screenshotRel = path.posix.join('screenshots', 'offline', `${String(n).padStart(2, '0')}-${slideId}-${locale}.png`)
              await fs.mkdir(path.dirname(path.join(outDir, screenshotRel)), { recursive: true })
              await canvasLocator(page).screenshot({ path: path.join(outDir, screenshotRel), type: 'png' })
              session.reporter.addIssue({
                rule: 'slide-overflow',
                phase: 'offline',
                message: `${baseMessage}${detailSuffix}`.slice(0, 280),
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
                selector: '[data-slidecraft-canvas] [data-overflow]',
                details: { count: overflowCount, items: measured.items },
              })
            }
            const drained = signals.drain()
            for (const message of drained.pageErrors) {
              session.reporter.addIssue({
                rule: 'page-error',
                phase: 'offline',
                message: `离线页面未捕获异常：${message}`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
              })
            }
            for (const message of drained.consoleErrors) {
              session.reporter.addIssue({
                severity: 'warning',
                rule: 'console-error',
                phase: 'offline',
                message: `离线控制台错误：${message}`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
              })
            }
            for (const src of settle.failedImages) {
              session.reporter.addIssue({
                rule: 'image-load-failed',
                phase: 'offline',
                message: `离线图片加载失败：${src}`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
              })
            }
            if (settle.timedOut || settle.fontsTimedOut) {
              session.reporter.addIssue({
                severity: 'warning',
                rule: 'settle-timeout',
                phase: 'offline',
                message: `离线页面 settle 超过预算或字体等待超时（duration=${settle.durationMs}ms，预算=${settleTimeoutMs}ms，fontsTimedOut=${settle.fontsTimedOut}）。`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                details: { timeoutMs: settleTimeoutMs, timedOut: settle.timedOut, fontsTimedOut: settle.fontsTimedOut },
              })
            }
            for (const url of externalNow) {
              allExternalUrls.add(url)
              if (!reportedExternal.has(url)) {
                reportedExternal.add(url)
                session.reporter.addIssue({
                  rule: 'offline-external-request',
                  phase: 'offline',
                  message: `离线模式下发起并拦截了外部 HTTP/HTTPS 请求：${url}`,
                  pageId: slideId,
                  slideId,
                  pageIndex: n,
                  locale,
                  details: { url },
                })
              }
            }

            const pageIssues = session.reporter.issues.slice(issuesBefore)
            session.reporter.addPage({
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              phase: 'offline',
              ok: !pageIssues.some((i) => i.severity === 'error'),
              issueCount: pageIssues.filter((i) => i.severity === 'error').length,
              warningCount: pageIssues.filter((i) => i.severity === 'warning').length,
              settleMs: settle.durationMs,
              checks: {
                settleTimedOut: Boolean(settle.timedOut),
                fontsTimedOut: Boolean(settle.fontsTimedOut),
              },
            })
          }

          if (!deepLinkAndKeyboardVerified && !localeNavIncomplete && !session.signal.aborted) {
            deepLinkAndKeyboardVerified = true
            const deepLinkNumber = targetSlides.length > 1 ? targetSlides[targetSlides.length - 1] : (targetSlides[0] ?? 1)
            const deepCtx = await setupOfflineContext(browser, session, locale, viewport, externalRequests)
            try {
              const deepPage = await deepCtx.newPage()
              const deepSignals = attachSignalCollectors(deepPage, { warnings: false })
              const deepUrl = buildPageUrl(baseFileUrl, deepLinkNumber)
              await deepPage.goto(deepUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 })
              await deepPage.waitForSelector('[data-slidecraft-canvas] [data-slide-id]', { timeout: 15_000 })
              await settlePage(deepPage, { timeoutMs: settleTimeoutMs })
              const expectedDeepId = slideIds[deepLinkNumber] ?? ''
              const actualDeepId = await readCurrentSlideId(deepPage)
              const counterNum = await deepPage.evaluate(() => Number(document.querySelector('[data-testid="slide-counter"] strong')?.textContent || document.querySelector('.slide-counter strong')?.textContent || 0))
              if ((expectedDeepId && actualDeepId !== expectedDeepId) || counterNum !== deepLinkNumber || !deepPage.url().endsWith(`#/${deepLinkNumber}`)) {
                session.reporter.addIssue({
                  rule: 'offline-hash-deeplink',
                  phase: 'offline',
                  message: `离线 Hash 深链接校验失败：目标 #/${deepLinkNumber}（期望 ${expectedDeepId}），实际 ${deepPage.url()}（${actualDeepId}）。`,
                  pageId: expectedDeepId || undefined,
                  pageIndex: deepLinkNumber,
                  locale,
                })
              }

              await deepPage.bringToFront()
              await deepPage.keyboard.press('Home')
              await deepPage.waitForFunction(() => window.location.hash === '#/1', undefined, { timeout: 5000 })
              if (runtimeInfo.slideCount >= 2) {
                await deepPage.keyboard.press('ArrowRight')
                await deepPage.waitForFunction(() => window.location.hash === '#/2', undefined, { timeout: 5000 })
              }
              await deepPage.keyboard.press('End')
              await deepPage.waitForFunction((n) => window.location.hash === `#/${n}`, runtimeInfo.slideCount, { timeout: 5000 })
              for (const message of deepSignals.allPageErrors()) {
                session.reporter.addIssue({
                  rule: 'page-error',
                  phase: 'offline',
                  message: `深链接校验页面异常：${message}`,
                  pageId: expectedDeepId || undefined,
                  pageIndex: deepLinkNumber,
                  locale,
                })
              }
            } finally {
              await deepCtx.close().catch(() => undefined)
            }

            for (const attachmentPage of attachmentPages) {
              await navigateToPage(page, attachmentPage)
              await settlePage(page, { timeoutMs: settleTimeoutMs })
              const link = page.locator('a[download]').first()
              if (!(await link.isVisible().catch(() => false))) continue
              try {
                const [download] = await Promise.all([
                  page.waitForEvent('download', { timeout: 10_000 }),
                  link.click(),
                ])
                const failure = await download.failure()
                const fileName = download.suggestedFilename()
                session.reporter.setMeta({
                  details: {
                    ...(session.reporter.meta.details ?? {}),
                    attachmentDownload: { ok: !failure && Boolean(fileName), fileName, failure },
                  },
                })
                if (failure || !fileName) {
                  session.reporter.addIssue({
                    rule: 'attachment-download-failed',
                    phase: 'offline',
                    message: `附件下载失败：fileName=${fileName || '(空)'} failure=${failure ?? 'none'}`,
                    pageId: slideIds[attachmentPage] || undefined,
                    pageIndex: attachmentPage,
                    locale,
                  })
                }
              } catch (error) {
                session.reporter.addIssue({
                  rule: 'attachment-download-failed',
                  phase: 'offline',
                  message: `附件点击未产生可下载文件：${error instanceof Error ? error.message : String(error)}`,
                  pageId: slideIds[attachmentPage] || undefined,
                  pageIndex: attachmentPage,
                  locale,
                })
              }
              break
            }
          }
        } finally {
          await context.close().catch(() => undefined)
        }
      }

      for (const url of externalRequests) allExternalUrls.add(url)
      session.reporter.setMeta({
        details: {
          ...(session.reporter.meta.details ?? {}),
          externalRequestCount: allExternalUrls.size,
          externalRequests: [...allExternalUrls].slice(0, 50),
        },
      })
    },
  )
}
