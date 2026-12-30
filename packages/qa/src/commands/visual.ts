import fs from 'node:fs/promises'
import path from 'node:path'
import type { Page } from 'playwright-core'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import {
  applyCaptureCss,
  buildPageUrl,
  canvasLocator,
  ensureLocale,
  navigateToPage,
  readDeckRuntimeInfo,
  resolveTargetSlides,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import { measureDomOverflowInBrowser } from '../metrics.ts'
import {
  collectTypographyFindingsInBrowser,
  isTypographyEnabled,
  resolveTypographyOptions,
  shouldSkipTypographySlide,
} from '../typography.ts'
import {
  DEFAULT_PROBE_FIELDS,
  DEFAULT_PROBE_TOLERANCE_PX,
  evaluateProbesAndBaseline,
  isProbeApplicableToPage,
  measureProbeInBrowser,
  normalizeProbeSpacings,
  probeEntryKey,
  resolveBaselineFilePath,
  validateProbesConfig,
  type ProbeMeasurementRecord,
} from '../probes.ts'
import type { CommandResult, QaConfig, Severity } from '../types.ts'

export function collectHiddenReducedMotionText(options: { excludeSelectors: string[] }) {
  const canvas = document.querySelector('[data-slidecraft-canvas]')
  if (!canvas) return []
  const results: Array<{ selector: string; text: string }> = []
  const elements = Array.from(canvas.querySelectorAll('*'))
  for (const el of elements) {
    if (!(el instanceof HTMLElement)) continue
    if (el.closest('[data-qa-ignore]') || el.hasAttribute('data-qa-ignore')) continue
    if (el.getAttribute('aria-hidden') === 'true') continue
    if (options.excludeSelectors.some((sel) => {
      try { return el.matches(sel) } catch { return false }
    })) continue
    const directText = Array.from(el.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent || '')
      .join('')
      .trim()
    if (!directText) continue

    let node: HTMLElement | null = el
    let hiddenByDisplay = false
    let minOpacity = 1
    while (node && node !== canvas) {
      const style = window.getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden') {
        hiddenByDisplay = true
        break
      }
      const opacity = Number.parseFloat(style.opacity)
      if (Number.isFinite(opacity)) minOpacity = Math.min(minOpacity, opacity)
      node = node.parentElement
    }
    if (hiddenByDisplay || minOpacity >= 0.05) continue
    const tag = el.tagName.toLowerCase()
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : ''
    results.push({ selector: `${tag}${cls}`, text: directText.slice(0, 80) })
  }
  return results
}

export interface VisualOptions {
  cwd?: string
  outDir?: string
  config?: QaConfig
  root?: string
  configFile?: string
  baseUrl?: string
  query?: string
  headed?: boolean
  edgePath?: string
  slides?: string[] | string
  locales?: string[] | string
  reducedMotion?: boolean
  typography?: boolean
  probes?: boolean
  updateBaseline?: boolean
  baselineFile?: string
  tolerancePx?: number
  settleTimeoutMs?: number
}

interface PageConsoleBag {
  pageErrors: string[]
  overflowWarnings: string[]
  otherSlideCraftWarnings: string[]
  consoleErrors: string[]
}

function attachConsoleCollectors(page: Page): PageConsoleBag {
  const bag: PageConsoleBag = { pageErrors: [], overflowWarnings: [], otherSlideCraftWarnings: [], consoleErrors: [] }
  page.on('pageerror', (error) => {
    bag.pageErrors.push(error.message)
  })
  page.on('console', (msg) => {
    const text = msg.text()
    if (text.includes('[SlideCraft]')) {
      if (text.includes('超出') || text.includes('溢出')) bag.overflowWarnings.push(text)
      else bag.otherSlideCraftWarnings.push(text)
    } else if (msg.type() === 'error') {
      bag.consoleErrors.push(text)
    }
  })
  return bag
}

const safeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_')

export async function runVisualCommand(options: VisualOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 3000

  return runSession(
    {
      command: 'visual',
      cwd,
      outDir,
      config,
      args: { slides: options.slides, locales: options.locales, baseUrl: options.baseUrl, root: options.root },
    },
    async (session) => {
      const { baseUrl } = await prepareHttpTarget(session, options)
      const browser = session.browser!
      const viewport = { width: 1920, height: 1080 }

      const probeContext = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }))
      const probePage = await probeContext.newPage()
      await probePage.goto(buildPageUrl(baseUrl, 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
      const runtimeInfo = await readDeckRuntimeInfo(probePage)
      if (!runtimeInfo.slideCount) {
        throw new Error('无法从运行时外壳读取课件页数（.app-shell[data-slide-count] 缺失或为 0）。')
      }
      await probeContext.close()

      const locales = (options.locales
        ? (Array.isArray(options.locales) ? options.locales : options.locales.split(',').map((s) => s.trim()).filter(Boolean))
        : undefined) ?? config.locales ?? runtimeInfo.locales
      session.reporter.locales = locales
      const targetSlides = resolveTargetSlides(runtimeInfo.slideCount, options.slides)
      session.reporter.options = { ...session.reporter.options, slideCount: runtimeInfo.slideCount, targetSlides }

      const probesEnabled = (config.probes?.length ?? 0) > 0 && options.probes !== false
      const updateBaseline = Boolean(options.updateBaseline)
      const baselineFile = resolveBaselineFilePath(cwd, config.baselineFile, options.baselineFile)
      const tolerancePx = options.tolerancePx ?? config.probeTolerancePx ?? DEFAULT_PROBE_TOLERANCE_PX
      if (probesEnabled) {
        const probeConfigErrors = validateProbesConfig(config.probes ?? [])
        if (!Number.isFinite(tolerancePx) || tolerancePx < 0) probeConfigErrors.push(`容差 probeTolerancePx 必须是非负有限数值，当前为 ${tolerancePx}。`)
        for (const msg of probeConfigErrors) {
          session.reporter.addIssue({ rule: 'probes-config-invalid', phase: 'probes', message: msg })
        }
        if (probeConfigErrors.length) return
      }
      const measuredProbes = new Map<string, ProbeMeasurementRecord>()
      const typographyEnabled = isTypographyEnabled(config.typography, options.typography)
      const typographyOptions = resolveTypographyOptions(config.typography)

      for (const locale of locales) {
        if (session.signal.aborted) break
        const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' }))
        await seedLocaleStorage(context, locale)
        const page = await context.newPage()
        const bag = attachConsoleCollectors(page)
        await page.goto(buildPageUrl(baseUrl, targetSlides[0] ?? 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
        await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
        await ensureLocale(page, locale)
        await applyCaptureCss(page)

        let errCursor = 0
        let ovWarnCursor = 0
        let otherWarnCursor = 0
        let consoleErrCursor = 0
        for (const n of targetSlides) {
          if (session.signal.aborted) break

          const slideId = await navigateToPage(page, n)
          const pageErrorsNow = bag.pageErrors.slice(errCursor)
          const ovWarningsNow = bag.overflowWarnings.slice(ovWarnCursor)
          const otherWarningsNow = bag.otherSlideCraftWarnings.slice(otherWarnCursor)
          const consoleErrorsNow = bag.consoleErrors.slice(consoleErrCursor)
          errCursor = bag.pageErrors.length
          ovWarnCursor = bag.overflowWarnings.length
          otherWarnCursor = bag.otherSlideCraftWarnings.length
          consoleErrCursor = bag.consoleErrors.length
          const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })

          const screenshotRel = path.posix.join('screenshots', 'visual', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
          const screenshotAbs = path.join(outDir, screenshotRel)
          await fs.mkdir(path.dirname(screenshotAbs), { recursive: true })
          await canvasLocator(page).screenshot({ path: screenshotAbs, type: 'png' })
          const canvasBox = await canvasLocator(page).boundingBox()

          const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
          const issuesBefore = session.reporter.issues.length

          if (overflowCount > 0) {
            session.reporter.addIssue({
              rule: 'slide-overflow',
              phase: 'visual',
              message: `检测到 data-overflow：${overflowCount} 个元素超出逻辑画布。`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
              selector: '[data-slidecraft-canvas] [data-overflow]',
            })
          }
          for (const message of pageErrorsNow) {
            session.reporter.addIssue({
              rule: 'page-error',
              phase: 'visual',
              message: `页面未捕获异常：${message}`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
            })
          }
          for (const message of ovWarningsNow) {
            session.reporter.addIssue({
              rule: 'slidecraft-overflow-warning',
              phase: 'visual',
              message: `框架溢出警告：${message}`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
            })
          }
          for (const message of otherWarningsNow) {
            session.reporter.addIssue({
              severity: 'warning',
              rule: 'slidecraft-warning',
              phase: 'visual',
              message: `SlideCraft 警告：${message}`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
            })
          }
          for (const src of settle.failedImages) {
            session.reporter.addIssue({
              rule: 'image-load-failed',
              phase: 'visual',
              message: `图片加载失败或未完成：${src}`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
            })
          }
          for (const message of consoleErrorsNow) {
            session.reporter.addIssue({
              severity: 'warning',
              rule: 'console-error',
              phase: 'visual',
              message: `控制台错误：${message}`,
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              screenshot: screenshotRel,
            })
          }

          if (config.domOverflow?.enabled !== false) {
            const domOverflow = await page.evaluate(measureDomOverflowInBrowser, {
              excludeSelectors: config.domOverflow?.excludeSelectors ?? [],
            })
            for (const item of domOverflow) {
              session.reporter.addIssue({
                severity: config.domOverflow?.severity ?? 'warning',
                rule: 'dom-overflow',
                phase: 'visual',
                message: `DOM 元素超出画布边界：${item.selector} "${item.text}"`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
                selector: item.selector,
                details: { logicalRect: item.logicalRect, overflowPx: item.overflowPx },
              })
            }
          }

          let typographyCount = 0
          if (typographyEnabled && !shouldSkipTypographySlide(config.typography?.excludeSlides, slideId, n)) {
            const typoIssuesBefore = session.reporter.issues.length
            const findings = await page.evaluate(collectTypographyFindingsInBrowser, typographyOptions)
            for (const item of findings) {
              session.reporter.addIssue({
                severity: typographyOptions.severity,
                rule: item.rule,
                phase: 'typography',
                message: item.rule === 'typography-font-weight'
                  ? `字重 ${item.fontWeight} 不在允许列表 [${(item.expectedFontWeights ?? []).join(', ')}]：${item.selector} "${item.text}"`
                  : `字号 ${item.fontSize}px 小于最小允许值 ${item.expectedMinFontSize}px：${item.selector} "${item.text}"（字重 ${item.fontWeight}）`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
                selector: item.selector,
                details: {
                  fontWeight: item.fontWeight,
                  fontSize: item.fontSize,
                  allowedFontWeights: item.expectedFontWeights,
                  minFontSize: item.expectedMinFontSize,
                  text: item.text,
                },
              })
            }
            const typoPageIssues = session.reporter.issues.slice(typoIssuesBefore)
            typographyCount = typoPageIssues.filter((i) => i.severity === 'error').length
            session.reporter.addPage({
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              phase: 'typography',
              ok: typographyCount === 0,
              issueCount: typographyCount,
              warningCount: typoPageIssues.filter((i) => i.severity === 'warning').length,
              screenshot: screenshotRel,
            })
          }

          if (probesEnabled) {
            for (const probe of (config.probes ?? []).filter((p) => isProbeApplicableToPage(p, n, slideId))) {
              const result = await page.evaluate(measureProbeInBrowser, {
                probeName: probe.name,
                selector: probe.selector,
                fields: probe.fields?.length ? probe.fields : DEFAULT_PROBE_FIELDS,
                spacings: normalizeProbeSpacings(probe),
              })
              const record: ProbeMeasurementRecord = {
                probe: probe.name,
                selector: probe.selector,
                pageId: slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
                values: result.values,
              }
              if (!result.found) {
                record.errorKind = 'selector-not-found'
                record.missingSelector = probe.selector
              } else if (result.spacingMissing?.length) {
                record.errorKind = 'spacing-not-found'
                record.missingSelector = result.spacingMissing[0]
              }
              measuredProbes.set(probeEntryKey(record), record)
            }
          }

          const pageIssues = session.reporter.issues.slice(issuesBefore)
          session.reporter.addPage({
            pageId: slideId,
            slideId,
            pageIndex: n,
            locale,
            phase: 'visual',
            ok: !pageIssues.some((i) => i.severity === 'error'),
            issueCount: pageIssues.filter((i) => i.severity === 'error').length,
            warningCount: pageIssues.filter((i) => i.severity === 'warning').length,
            screenshot: screenshotRel,
            settleMs: settle.durationMs,
            checks: {
              canvasWidth: canvasBox ? Math.round(canvasBox.width * 100) / 100 : null,
              canvasHeight: canvasBox ? Math.round(canvasBox.height * 100) / 100 : null,
              skippedInfiniteAnimations: settle.skippedInfinite,
              timedOutAnimations: settle.timedOutAnimations,
              typographyChecked: typographyEnabled && !shouldSkipTypographySlide(config.typography?.excludeSlides, slideId, n),
              typographyErrors: typographyCount,
            },
          })
        }
        await context.close().catch(() => undefined)
      }

      if (probesEnabled && !session.signal.aborted) {
        await evaluateProbesAndBaseline({
          reporter: session.reporter,
          cwd,
          baselineFile,
          tolerancePx,
          updateBaseline,
          measured: [...measuredProbes.values()],
          probeCount: (config.probes ?? []).length,
          targetLocales: locales,
          targetSlideNumbers: targetSlides,
          partialScope: Boolean(options.slides) || Boolean(options.locales) || targetSlides.length !== runtimeInfo.slideCount,
        })
      }

      const rmEnabled = options.reducedMotion !== false && config.reducedMotion?.enabled !== false
      if (rmEnabled && !session.signal.aborted) {
        const excludeSelectors = config.reducedMotion?.excludeSelectors ?? []
        const excludeSlides = config.reducedMotion?.excludeSlides ?? []
        const rmSeverity: Severity = config.reducedMotion?.severity ?? 'error'

        for (const locale of locales) {
          if (session.signal.aborted) break
          const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' }))
          await seedLocaleStorage(context, locale)
          const page = await context.newPage()
          const bag = attachConsoleCollectors(page)
          await page.goto(buildPageUrl(baseUrl, targetSlides[0] ?? 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
          await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
          await ensureLocale(page, locale)
          await applyCaptureCss(page)
          await page.emulateMedia({ reducedMotion: 'reduce' })

          let rmErrCursor = 0
          for (const n of targetSlides) {
            if (session.signal.aborted) break
            const slideId = await navigateToPage(page, n)
            if (excludeSlides.some((s) => s === slideId || String(s) === String(n))) { rmErrCursor = bag.pageErrors.length; continue }
            const pageErrorsRmNow = bag.pageErrors.slice(rmErrCursor)
            rmErrCursor = bag.pageErrors.length
            const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })
            const issuesBefore = session.reporter.issues.length

            const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
            if (overflowCount > 0) {
              const screenshotRel = path.posix.join('screenshots', 'reduced-motion', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
              await fs.mkdir(path.dirname(path.join(outDir, screenshotRel)), { recursive: true })
              await canvasLocator(page).screenshot({ path: path.join(outDir, screenshotRel), type: 'png' })
              session.reporter.addIssue({
                severity: rmSeverity,
                rule: 'reduced-motion-overflow',
                phase: 'reduced-motion',
                message: `reduced-motion 模式下出现 data-overflow（${overflowCount} 个元素）。`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
              })
            }

            const hiddenTexts = await page.evaluate(collectHiddenReducedMotionText, { excludeSelectors })
            if (hiddenTexts.length > 0) {
              const screenshotRel = path.posix.join('screenshots', 'reduced-motion', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
              await fs.mkdir(path.dirname(path.join(outDir, screenshotRel)), { recursive: true })
              await canvasLocator(page).screenshot({ path: path.join(outDir, screenshotRel), type: 'png' })
              for (const item of hiddenTexts.slice(0, 10)) {
                session.reporter.addIssue({
                  severity: rmSeverity,
                  rule: 'reduced-motion-hidden-text',
                  phase: 'reduced-motion',
                  message: `reduced-motion 下应可见文字 opacity 为 0：${item.selector} "${item.text}"`,
                  pageId: slideId,
                  slideId,
                  pageIndex: n,
                  locale,
                  screenshot: screenshotRel,
                  selector: item.selector,
                })
              }
            }

            for (const message of pageErrorsRmNow) {
              session.reporter.addIssue({
                rule: 'page-error',
                phase: 'reduced-motion',
                message: `reduced-motion 模式页面异常：${message}`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
              })
            }

            const pageIssues = session.reporter.issues.slice(issuesBefore)
            session.reporter.addPage({
              pageId: slideId,
              slideId,
              pageIndex: n,
              locale,
              phase: 'reduced-motion',
              ok: !pageIssues.some((i) => i.severity === 'error'),
              issueCount: pageIssues.filter((i) => i.severity === 'error').length,
              warningCount: pageIssues.filter((i) => i.severity === 'warning').length,
              settleMs: settle.durationMs,
            })
          }
          await context.close().catch(() => undefined)
        }
      }
    },
  )
}
