import fs from 'node:fs/promises'
import path from 'node:path'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import { validateQaConfig } from '../config.ts'
import {
  applyCaptureCss,
  buildPageUrl,
  canvasLocator,
  ensureLocale,
  navigateToPage,
  readDeckRuntimeInfo,
  resolveTargetLocalesStrict,
  resolveTargetSlides,
  resolveTargetSlidesStrict,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import { attachSignalCollectors } from '../page-signals.ts'
import { measureDataOverflowInBrowser, measureDomOverflowInBrowser } from '../metrics.ts'
import {
  collectTypographyFindingsInBrowser,
  isTypographyEnabled,
  resolveTypographyOptions,
  shouldSkipTypographySlide,
} from '../typography.ts'
import {
  DEFAULT_PROBE_FIELDS,
  DEFAULT_PROBE_TOLERANCE_PX,
  applyProbeIssuesToVisualPages,
  applyProbeMeasurementResult,
  evaluateProbesAndBaseline,
  findOutOfRangeProbePages,
  findUnmatchedProbePageIds,
  isProbeApplicableToPage,
  measureProbeInBrowser,
  normalizeProbeSpacings,
  probeEntryKey,
  resolveBaselineFilePath,
  validateProbesConfig,
  type ProbeMeasurementRecord,
} from '../probes.ts'
import {
  captureNavigationFailureScreenshot,
  nextNavFailureAction,
  prepareTargetPage,
  recoverTargetPage,
  reportNavigationFailure,
} from '../navigation-recovery.ts'
import type { CommandResult, QaConfig, Severity } from '../types.ts'

function collectHiddenReducedMotionText(options: { excludeSelectors: string[] }) {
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
  viteConfigFile?: string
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

const safeFilePart = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_')

export async function runVisualCommand(options: VisualOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 3000
  const probesEnabled = (config.probes?.length ?? 0) > 0 && options.probes !== false
  const updateBaseline = Boolean(options.updateBaseline)
  const baselineFile = resolveBaselineFilePath(cwd, config.baselineFile, options.baselineFile)
  const tolerancePx = options.tolerancePx ?? config.probeTolerancePx ?? DEFAULT_PROBE_TOLERANCE_PX

  return runSession(
    {
      command: 'visual',
      cwd,
      outDir,
      config,
      args: { slides: options.slides, locales: options.locales, baseUrl: options.baseUrl, root: options.root },
    },
    async (session) => {
      try {
        validateQaConfig(config)
      } catch (error) {
        session.reporter.addIssue({
          severity: 'error',
          rule: 'qa-config-invalid',
          phase: 'visual',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }

      const probeConfigErrors: string[] = []
      if (probesEnabled) {
        probeConfigErrors.push(...validateProbesConfig(config.probes ?? []))
      }
      if (probesEnabled || updateBaseline) {
        if (!Number.isFinite(tolerancePx) || tolerancePx < 0) {
          probeConfigErrors.push(`容差 probeTolerancePx 必须是非负有限数值，当前为 ${tolerancePx}。`)
        }
      }
      if (updateBaseline && !probesEnabled) {
        probeConfigErrors.push('--update-baseline 需要已配置并启用的 probes（config.probes 非空且未传 --no-probes）。')
      }
      if (probeConfigErrors.length) {
        for (const msg of probeConfigErrors) {
          session.reporter.addIssue({ rule: 'probes-config-invalid', severity: 'error', phase: 'probes', message: msg }, { bypassRules: true })
        }
        return
      }

      const { baseUrl } = await prepareHttpTarget(session, options)
      const browser = session.browser!
      const viewport = { width: 1920, height: 1080 }

      const probeContext = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }))
      let runtimeInfo: Awaited<ReturnType<typeof readDeckRuntimeInfo>>
      try {
        const probePage = await probeContext.newPage()
        await probePage.goto(buildPageUrl(baseUrl, 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
        runtimeInfo = await readDeckRuntimeInfo(probePage)
      } finally {
        await probeContext.close().catch(() => undefined)
      }
      if (!runtimeInfo.slideCount) {
        throw new Error('无法从运行时外壳读取课件页数（.app-shell[data-slide-count] 缺失或为 0）。')
      }

      let locales: string[]
      try {
        locales = resolveTargetLocalesStrict(options.locales, config.locales, runtimeInfo.locales)
      } catch (error) {
        session.reporter.locales = []
        session.reporter.addIssue({
          rule: 'target-locales-invalid',
          severity: 'error',
          phase: 'visual',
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
          phase: 'visual',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      session.reporter.options = { ...session.reporter.options, slideCount: runtimeInfo.slideCount, targetSlides }

      if (probesEnabled) {
        const outOfRange = findOutOfRangeProbePages(config.probes ?? [], runtimeInfo.slideCount)
        if (outOfRange.length) {
          for (const item of outOfRange) {
            session.reporter.addIssue({
              severity: 'error',
              rule: 'probe-pages-out-of-range',
              phase: 'probes',
              message: `探针 ${item.probeName} 的 pages 含越界页码 ${String(item.entry)}（总页数 slideCount=${runtimeInfo.slideCount}，有效范围 1..${runtimeInfo.slideCount}）。`,
              details: { probe: item.probeName, entry: item.entry, pageIndex: item.pageNumber, slideCount: runtimeInfo.slideCount },
            }, { bypassRules: true })
          }
          return
        }
      }

      const fullPagePatrol = targetSlides.length === runtimeInfo.slideCount && options.slides === undefined
      const visitedSlideIds = new Set<string>()
      const measuredProbes = new Map<string, ProbeMeasurementRecord>()
      const typographyEnabled = isTypographyEnabled(config.typography, options.typography)
      const typographyOptions = resolveTypographyOptions(config.typography)
      let measurementIncomplete = false

      for (const locale of locales) {
        if (session.signal.aborted) { measurementIncomplete = true; break }
        const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' }))
        try {
          await seedLocaleStorage(context, locale)
          const page = await context.newPage()
          const signals = attachSignalCollectors(page)
          await page.goto(buildPageUrl(baseUrl, targetSlides[0] ?? 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
          await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
          await ensureLocale(page, locale)
          await applyCaptureCss(page)

          let consecutiveNavFailures = 0
          for (let i = 0; i < targetSlides.length; i += 1) {
            const n = targetSlides[i]
            if (session.signal.aborted) { measurementIncomplete = true; break }

            const prep = await prepareTargetPage(page, n, locale)
            if (!prep.ok) {
              measurementIncomplete = true
              if (session.signal.aborted) throw prep.error
              consecutiveNavFailures += 1
              const failShotRel = path.posix.join('screenshots', 'visual', `nav-failed-${String(n).padStart(2, '0')}-${safeFilePart(locale)}.png`)
              const failShot = await captureNavigationFailureScreenshot(page, outDir, failShotRel)
              reportNavigationFailure({
                reporter: session.reporter,
                rule: prep.rule,
                phase: 'visual',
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
                const recovered = await recoverTargetPage(page, buildPageUrl(baseUrl, 1, options.query), locale)
                if (!recovered) break
              }
              continue
            }
            consecutiveNavFailures = 0
            const slideId = prep.slideId
            visitedSlideIds.add(slideId)
            const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })

            const screenshotRel = path.posix.join('screenshots', 'visual', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
            const screenshotAbs = path.join(outDir, screenshotRel)
            await fs.mkdir(path.dirname(screenshotAbs), { recursive: true })
            await canvasLocator(page).screenshot({ path: screenshotAbs, type: 'png' })
            const canvasBox = await canvasLocator(page).boundingBox()

            const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
            const domOverflow = config.domOverflow?.enabled !== false
              ? await page.evaluate(measureDomOverflowInBrowser, {
                  excludeSelectors: config.domOverflow?.excludeSelectors ?? [],
                })
              : []
            const typographyChecked = typographyEnabled && !shouldSkipTypographySlide(config.typography?.excludeSlides, slideId, n)
            const typographyFindings = typographyChecked
              ? await page.evaluate(collectTypographyFindingsInBrowser, typographyOptions)
              : []

            if (probesEnabled) {
              for (const probe of (config.probes ?? []).filter((p) => isProbeApplicableToPage(p, n, slideId))) {
                const result = await page.evaluate(measureProbeInBrowser, {
                  probeName: probe.name,
                  selector: probe.selector,
                  fields: probe.fields?.length ? probe.fields : DEFAULT_PROBE_FIELDS,
                  spacings: normalizeProbeSpacings(probe),
                })
                const record = applyProbeMeasurementResult({
                  probe: probe.name,
                  selector: probe.selector,
                  pageId: slideId,
                  pageIndex: n,
                  locale,
                  screenshot: screenshotRel,
                  values: result.values,
                }, result)
                measuredProbes.set(probeEntryKey(record), record)
              }
            }

            const issuesBefore = session.reporter.issues.length
            if (overflowCount > 0) {
              const measured = await page.evaluate(measureDataOverflowInBrowser, { maxOffenders: 10 })
              const topSelectors = measured.items
                .flatMap((item) => item.offenders.slice(0, 3).map((off) => off.selector))
                .filter((sel, idx, arr) => sel && arr.indexOf(sel) === idx)
                .slice(0, 5)
              const baseMessage = `页面内容超出画布（${overflowCount} 个容器触发 data-overflow）`
              const detailSuffix = topSelectors.length ? `；主要越界元素：${topSelectors.join(', ')}` : '；未定位到具体越界元素'
              session.reporter.addIssue({
                rule: 'slide-overflow',
                phase: 'visual',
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
                phase: 'visual',
                message: `页面未捕获异常：${message}`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
              })
            }
            for (const message of drained.overflowWarnings) {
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
            for (const message of drained.otherSlideCraftWarnings) {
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
            for (const message of drained.consoleErrors) {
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
            if (settle.timedOut || settle.fontsTimedOut) {
              session.reporter.addIssue({
                severity: 'warning',
                rule: 'settle-timeout',
                phase: 'visual',
                message: `页面 settle 超过预算或字体等待超时（duration=${settle.durationMs}ms，预算=${settleTimeoutMs}ms，fontsTimedOut=${settle.fontsTimedOut}）。`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
                screenshot: screenshotRel,
                details: { timeoutMs: settleTimeoutMs, timedOut: settle.timedOut, fontsTimedOut: settle.fontsTimedOut },
              })
            }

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

            let typographyCount = 0
            if (typographyChecked) {
              const typoIssuesBefore = session.reporter.issues.length
              for (const item of typographyFindings) {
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
                settleTimedOut: Boolean(settle.timedOut),
                fontsTimedOut: Boolean(settle.fontsTimedOut),
                typographyChecked,
                typographyErrors: typographyCount,
              },
            })
          }
        } finally {
          await context.close().catch(() => undefined)
        }
      }

      if (probesEnabled) {
        if (measurementIncomplete) {
          session.reporter.setMeta({
            details: {
              ...(session.reporter.meta.details ?? {}),
              probes: { baselineFile, updateBaseline, baselineUpdated: false, skipped: true, skippedReason: 'incomplete-measurement' },
            },
          })
          if (!session.signal.aborted) {
            session.reporter.addIssue({
              severity: 'info',
              rule: 'probe-evaluation-skipped',
              phase: 'probes',
              message: '部分页面导航或语言切换失败，探针测量不完整，已跳过本轮探针基线比较与写入。',
            })
          }
        } else if (!session.signal.aborted) {
          const unmatched = fullPagePatrol ? findUnmatchedProbePageIds(config.probes ?? [], visitedSlideIds) : []
          if (unmatched.length) {
            for (const item of unmatched) {
              session.reporter.addIssue({
                severity: 'error',
                rule: 'probe-pages-unmatched',
                phase: 'probes',
                message: `探针 ${item.probeName} 的 pages 中页面 id "${item.pageId}" 未匹配课件任何已访问页面的 pageId。`,
                details: { probe: item.probeName, pageId: item.pageId },
              }, { bypassRules: true })
            }
            return
          }
          const probeIssuesBefore = session.reporter.issues.length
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
            signal: session.signal,
          })
          applyProbeIssuesToVisualPages(session.reporter.pages, session.reporter.issues.slice(probeIssuesBefore))
        }
      }

      const rmEnabled = options.reducedMotion !== false && config.reducedMotion?.enabled !== false
      if (rmEnabled && !session.signal.aborted) {
        const excludeSelectors = config.reducedMotion?.excludeSelectors ?? []
        const excludeSlides = config.reducedMotion?.excludeSlides ?? []
        const rmSeverity: Severity = config.reducedMotion?.severity ?? 'error'

        for (const locale of locales) {
          if (session.signal.aborted) break
          const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce' }))
          try {
            await seedLocaleStorage(context, locale)
            const page = await context.newPage()
            const signals = attachSignalCollectors(page)
            await page.goto(buildPageUrl(baseUrl, targetSlides[0] ?? 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
            await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
            await ensureLocale(page, locale)
            await applyCaptureCss(page)
            await page.emulateMedia({ reducedMotion: 'reduce' })

            for (const n of targetSlides) {
              if (session.signal.aborted) break
              const slideId = await navigateToPage(page, n)
              if (excludeSlides.some((s) => s === slideId || String(s) === String(n))) {
                signals.drain()
                continue
              }
              const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })
              const drainedRm = signals.drain()
              const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
              const hiddenTexts = await page.evaluate(collectHiddenReducedMotionText, { excludeSelectors })

              let screenshotRel: string | undefined
              if (overflowCount > 0 || hiddenTexts.length > 0) {
                screenshotRel = path.posix.join('screenshots', 'reduced-motion', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
                await fs.mkdir(path.dirname(path.join(outDir, screenshotRel)), { recursive: true })
                await canvasLocator(page).screenshot({ path: path.join(outDir, screenshotRel), type: 'png' })
              }

              const issuesBefore = session.reporter.issues.length
              if (overflowCount > 0) {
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
              for (const message of drainedRm.pageErrors) {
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
          } finally {
            await context.close().catch(() => undefined)
          }
        }
      }
    },
  )
}
