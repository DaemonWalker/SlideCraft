import path from 'node:path'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import { reportRuntimeExpectationMismatches } from '../runtime-expectations.ts'
import {
  canvasLocator,
  resolveTargetLocalesStrict,
  resolveTargetSlides,
  resolveTargetSlidesStrict,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import {
  measureDataOverflowInBrowser,
  measureDomOverflowInBrowser,
  measureSvgTextOverlapInBrowser,
  measureTextClippedInBrowser,
} from '../metrics.ts'
import { collectDiagramMarkerFindingsInBrowser } from '../diagram-markers.ts'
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
import { MAX_CONSECUTIVE_NAV_FAILURES, prepareTargetPage } from '../navigation-recovery.ts'
import { INTERACTION_SCREENSHOT_DIR, resolveInteractionStatesEnabled, runInteractionStatesForPage } from '../interaction-states.ts'
import {
  createPageScreenshotter,
  handleSlideNavigationFailure,
  probeDeckRuntimeInfo,
  safeFilePart,
  withLocalePageSession,
} from '../page-visitor.ts'
import type { CommandResult, QaConfig, QaReport } from '../types.ts'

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
  interactionStates?: boolean
  updateBaseline?: boolean
  baselineFile?: string
  tolerancePx?: number
  settleTimeoutMs?: number
}

export async function runVisualCommand(options: VisualOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 3000
  const probesEnabled = (config.probes?.length ?? 0) > 0 && options.probes !== false
  const interactionStatesEnabled = resolveInteractionStatesEnabled(options.interactionStates, config.interactionStates)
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
      session.setPhase('visual')
      const coverage: NonNullable<QaReport['coverage']> = {
        reducedMotionSkipped: true,
        reducedMotionSkipReason: 'not-run',
      }
      session.reporter.coverage = coverage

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
        coverage.reducedMotionSkipReason = 'probes-config-invalid'
        for (const msg of probeConfigErrors) {
          session.reporter.addIssue({ rule: 'probes-config-invalid', severity: 'error', phase: 'probes', message: msg }, { bypassRules: true })
        }
        return
      }

      const { baseUrl } = await prepareHttpTarget(session, options)
      const browser = session.browser!
      const viewport = { width: 1920, height: 1080 }

      let runtimeInfo: Awaited<ReturnType<typeof probeDeckRuntimeInfo>>
      try {
        runtimeInfo = await probeDeckRuntimeInfo({
          browser,
          baseUrl,
          query: options.query,
          viewport,
          trackContext: (c) => session.trackContext(c),
        })
      } catch (error) {
        coverage.reducedMotionSkipReason = 'shell-probe-failed'
        throw error
      }
      session.reporter.options = { ...session.reporter.options, slideCount: runtimeInfo.slideCount }
      coverage.slideCount = runtimeInfo.slideCount
      if (reportRuntimeExpectationMismatches(session.reporter, config, runtimeInfo, 'visual')) {
        coverage.reducedMotionSkipReason = 'external-truth-mismatch'
        return
      }
      if (!runtimeInfo.slideCount) {
        coverage.reducedMotionSkipReason = 'slide-count-missing'
        throw new Error('无法从运行时外壳读取课件页数（.app-shell[data-slide-count] 缺失或为 0）。')
      }

      let locales: string[]
      try {
        locales = resolveTargetLocalesStrict(options.locales, config.locales, runtimeInfo.locales)
      } catch (error) {
        coverage.reducedMotionSkipReason = 'target-locales-invalid'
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
        coverage.reducedMotionSkipReason = 'target-slides-invalid'
        session.reporter.addIssue({
          rule: 'target-slides-invalid',
          severity: 'error',
          phase: 'visual',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      session.reporter.options = { ...session.reporter.options, slideCount: runtimeInfo.slideCount, targetSlides }
      coverage.targetSlides = targetSlides

      if (probesEnabled) {
        const outOfRange = findOutOfRangeProbePages(config.probes ?? [], runtimeInfo.slideCount)
        if (outOfRange.length) {
          coverage.reducedMotionSkipReason = 'probe-pages-out-of-range'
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
      const slideIdsByNumber: Record<number, string> = {}
      const measuredProbes = new Map<string, ProbeMeasurementRecord>()
      const typographyEnabled = isTypographyEnabled(config.typography, options.typography)
      const typographyOptions = resolveTypographyOptions(config.typography)
      const testedByLocale: Record<string, number[]> = {}
      const skippedByLocale: Record<string, number[]> = {}
      coverage.testedByLocale = testedByLocale
      coverage.skippedByLocale = skippedByLocale
      let measurementIncomplete = false
      const interactionSummary = { pagesChecked: 0, statesChecked: 0, issueCount: 0 }

      for (const locale of locales) {
        if (session.signal.aborted) { measurementIncomplete = true; break }
        testedByLocale[locale] = []
        const handledPages = new Set<number>()
        let breakReason: 'max-consecutive-failures' | 'recovery-failed' | undefined
        try {
          await withLocalePageSession({
            browser,
            locale,
            baseUrl,
            firstSlide: targetSlides[0] ?? 1,
            query: options.query,
            viewport,
            reducedMotion: 'no-preference',
            trackContext: (c) => session.trackContext(c),
            signalOptions: { warnings: true },
            run: async ({ page, signals }) => {
              const getScreenshot = createPageScreenshotter(page, outDir)
              let consecutiveNavFailures = 0
              for (let i = 0; i < targetSlides.length; i += 1) {
                const n = targetSlides[i]
                if (session.signal.aborted) { measurementIncomplete = true; break }

                try {
                  const prep = await prepareTargetPage(page, n, locale)
                  if (!prep.ok) {
                    measurementIncomplete = true
                    handledPages.add(n)
                    consecutiveNavFailures += 1
                    const outcome = await handleSlideNavigationFailure({
                      page,
                      prep,
                      reporter: session.reporter,
                      phase: 'visual',
                      pageIndex: n,
                      pageId: slideIdsByNumber[n],
                      locale,
                      consecutiveFailures: consecutiveNavFailures,
                      hasNextPage: i + 1 < targetSlides.length,
                      nextPageNumber: targetSlides[i + 1],
                      signal: session.signal,
                      outDir,
                      baseUrl,
                      query: options.query,
                      signals,
                    })
                    if (outcome === 'break') {
                      breakReason = consecutiveNavFailures >= MAX_CONSECUTIVE_NAV_FAILURES
                        ? 'max-consecutive-failures'
                        : 'recovery-failed'
                      break
                    }
                    continue
                  }
                  consecutiveNavFailures = 0
                  const slideId = prep.slideId
                  slideIdsByNumber[n] = slideId
                  visitedSlideIds.add(slideId)

                  try {
                    const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })

                    const screenshotRel = path.posix.join('screenshots', 'visual', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
                    await getScreenshot(screenshotRel)
                    const canvasBox = await canvasLocator(page).boundingBox()

                    const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
                    const domOverflow = config.domOverflow?.enabled !== false
                      ? await page.evaluate(measureDomOverflowInBrowser, {
                          excludeSelectors: config.domOverflow?.excludeSelectors ?? [],
                        })
                      : []
                    const diagramMarkers = await page.evaluate(collectDiagramMarkerFindingsInBrowser)
                    const typographyChecked = typographyEnabled && !shouldSkipTypographySlide(config.typography?.excludeSlides, slideId, n)
                    const typographyFindings = typographyChecked
                      ? await page.evaluate(collectTypographyFindingsInBrowser, typographyOptions)
                      : []
                    const layoutExcludes = config.domOverflow?.excludeSelectors ?? []
                    const layoutSlideExcluded = (config.domOverflow?.excludeSlides ?? []).some((id) => String(id) === slideId || String(id) === String(n))
                    const textClippedFindings = !layoutSlideExcluded
                      ? await page.evaluate(measureTextClippedInBrowser, { excludeSelectors: layoutExcludes, maxItems: 20 })
                      : []
                    const svgTextOverlapFindings = !layoutSlideExcluded
                      ? await page.evaluate(measureSvgTextOverlapInBrowser, { excludeSelectors: layoutExcludes, threshold: 0.15, maxItems: 20 })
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
                    for (const item of diagramMarkers) {
                      session.reporter.addIssue({
                        severity: 'error',
                        rule: item.rule,
                        phase: 'visual',
                        message: item.message,
                        suggestion: item.suggestion,
                        pageId: slideId,
                        slideId,
                        pageIndex: n,
                        locale,
                        screenshot: screenshotRel,
                        selector: item.selector,
                        details: item.details,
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
                    for (const item of textClippedFindings) {
                      session.reporter.addIssue({
                        severity: 'warning',
                        rule: 'text-clipped',
                        phase: 'visual',
                        message: `容器内文本可能被裁切（${item.direction}，垂直溢出 ${item.verticalOverflowPx}px / 水平溢出 ${item.horizontalOverflowPx}px）：${item.selector} "${item.text.slice(0, 40)}"`,
                        pageId: slideId,
                        slideId,
                        pageIndex: n,
                        locale,
                        screenshot: screenshotRel,
                        selector: item.selector,
                        details: {
                          direction: item.direction,
                          scrollHeight: item.scrollHeight,
                          clientHeight: item.clientHeight,
                          scrollWidth: item.scrollWidth,
                          clientWidth: item.clientWidth,
                          verticalOverflowPx: item.verticalOverflowPx,
                          horizontalOverflowPx: item.horizontalOverflowPx,
                          lineClamp: item.lineClamp || undefined,
                          text: item.text,
                          tag: item.tag,
                        },
                      })
                    }
                    for (const item of svgTextOverlapFindings) {
                      session.reporter.addIssue({
                        severity: 'warning',
                        rule: 'svg-text-overlap',
                        phase: 'visual',
                        message: `SVG 文本重叠（${(item.overlapRatio * 100).toFixed(1)}%）："${item.textA}" 与 "${item.textB}"`,
                        pageId: slideId,
                        slideId,
                        pageIndex: n,
                        locale,
                        screenshot: screenshotRel,
                        selector: item.selectorA,
                        details: {
                          textA: item.textA,
                          textB: item.textB,
                          selectorA: item.selectorA,
                          selectorB: item.selectorB,
                          overlapRatio: item.overlapRatio,
                          rectA: item.rectA,
                          rectB: item.rectB,
                        },
                      })
                    }

                    testedByLocale[locale].push(n)
                    handledPages.add(n)

                    if (interactionStatesEnabled && !session.signal.aborted) {
                      try {
                        const interactionResult = await runInteractionStatesForPage({
                          page,
                          reporter: session.reporter,
                          getScreenshot,
                          outDir,
                          settleTimeoutMs,
                          config,
                          typographyChecked,
                          slideId,
                          pageIndex: n,
                          locale,
                        })
                        interactionSummary.pagesChecked += 1
                        interactionSummary.statesChecked += interactionResult.statesChecked
                        interactionSummary.issueCount += interactionResult.issueCount
                        if (interactionSummary.pagesChecked > 0 || interactionResult.statesChecked > 0) {
                          session.reporter.setMeta({
                            details: {
                              ...(session.reporter.meta.details ?? {}),
                              interactionStates: {
                                enabled: true,
                                ...interactionSummary,
                                screenshotDir: INTERACTION_SCREENSHOT_DIR,
                              },
                            },
                          })
                        }
                      } catch (error) {
                        if (session.signal.aborted) throw error
                        try { signals.drain() } catch { /* page/context may be gone */ }
                        session.reporter.addIssue({
                          severity: 'error',
                          rule: 'page-evaluation-failed',
                          phase: 'visual',
                          message: `交互态巡检单页执行异常（pageIndex=${n}，slideId=${slideId}）：${error instanceof Error ? error.message : String(error)}`,
                          pageId: slideId,
                          slideId,
                          pageIndex: n,
                          locale,
                          details: { state: 'interaction', pass: 'interaction' },
                        })
                      }
                    }
                  } catch (error) {
                    if (session.signal.aborted) throw error
                    measurementIncomplete = true
                    handledPages.add(n)
                    try { signals.drain() } catch { /* page/context may be gone */ }
                    session.reporter.addIssue({
                      severity: 'error',
                      rule: 'page-evaluation-failed',
                      phase: 'visual',
                      message: `页面测量/截图段执行异常（pageIndex=${n}，slideId=${slideId}）：${error instanceof Error ? error.message : String(error)}`,
                      pageId: slideId,
                      slideId,
                      pageIndex: n,
                      locale,
                      suggestion: '排查该页 settle、截图、DOM/typography 测量异常；后续页仍会继续尝试导航与检查。',
                      details: {
                        pageIndex: n,
                        pageId: slideId,
                        stack: error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined,
                      },
                    })
                  }
                } catch (error) {
                  if (session.signal.aborted) throw error
                  measurementIncomplete = true
                  handledPages.add(n)
                  session.reporter.addIssue({
                    severity: 'error',
                    rule: 'page-evaluation-failed',
                    phase: 'visual',
                    message: `页面导航处理段未预期异常（pageIndex=${n}）：${error instanceof Error ? error.message : String(error)}`,
                    pageIndex: n,
                    pageId: slideIdsByNumber[n],
                    locale,
                    details: {
                      pageIndex: n,
                      ...(slideIdsByNumber[n] !== undefined ? { pageId: slideIdsByNumber[n] } : {}),
                      stack: error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined,
                    },
                  })
                }
              }
            },
          })
        } catch (error) {
          if (session.signal.aborted) { measurementIncomplete = true; break }
          measurementIncomplete = true
          const remaining = targetSlides.filter((p) => !handledPages.has(p))
          if (remaining.length) skippedByLocale[locale] = remaining
          session.reporter.addIssue({
            severity: 'error',
            rule: 'patrol-incomplete',
            phase: 'visual',
            locale,
            message: `${locale} 因 locale-session-failed 提前终止，剩余 ${remaining.length} 页未检查：${remaining.join(', ') || '（无）'}；原始错误：${error instanceof Error ? error.message : String(error)}`,
            details: {
              locale,
              pass: 'visual',
              reason: 'locale-session-failed',
              remainingPages: remaining,
              remainingCount: remaining.length,
              stack: error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined,
            },
          }, { bypassRules: true })
          continue
        }

        if (breakReason) {
          const remaining = targetSlides.filter((p) => !handledPages.has(p))
          skippedByLocale[locale] = remaining
          session.reporter.addIssue({
            severity: 'error',
            rule: 'patrol-incomplete',
            phase: 'visual',
            locale,
            message: `${locale} 因 ${breakReason} 提前终止，剩余 ${remaining.length} 页未检查：${remaining.join(', ') || '（无）'}`,
            details: { locale, pass: 'visual', reason: breakReason, remainingPages: remaining, remainingCount: remaining.length },
          }, { bypassRules: true })
        }
      }

      if (probesEnabled) {
        session.setPhase('probes')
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
              message: '部分页面导航、切语言或单页测量失败，探针测量不完整，已跳过本轮探针基线比较与写入。',
            })
          }
        } else if (!session.signal.aborted) {
          const unmatched = fullPagePatrol ? findUnmatchedProbePageIds(config.probes ?? [], visitedSlideIds) : []
          if (unmatched.length) {
            coverage.reducedMotionSkipReason = 'probe-pages-unmatched'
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
        session.setPhase('visual')
      }

      const rmEnabled = options.reducedMotion !== false && config.reducedMotion?.enabled !== false
      const reducedMotionTestedByLocale: Record<string, number[]> = {}
      const reducedMotionSkippedByLocale: Record<string, number[]> = {}
      coverage.reducedMotionTestedByLocale = reducedMotionTestedByLocale
      coverage.reducedMotionSkippedByLocale = reducedMotionSkippedByLocale
      if (!rmEnabled) {
        coverage.reducedMotionSkipped = true
        coverage.reducedMotionSkipReason = options.reducedMotion === false ? 'disabled-by-option' : 'disabled-by-config'
      } else if (session.signal.aborted) {
        coverage.reducedMotionSkipped = true
        coverage.reducedMotionSkipReason = 'interrupted'
      } else {
        session.setPhase('reduced-motion')
        coverage.reducedMotionSkipped = false
        coverage.reducedMotionSkipReason = undefined
        const excludeSelectors = config.reducedMotion?.excludeSelectors ?? []
        const excludeSlides = config.reducedMotion?.excludeSlides ?? []
        const rmSeverity: NonNullable<QaConfig['reducedMotion']>['severity'] = config.reducedMotion?.severity ?? 'error'

        for (const locale of locales) {
          if (session.signal.aborted) break
          reducedMotionTestedByLocale[locale] = []
          const rmHandled = new Set<number>()
          let rmBreakReason: string | undefined
          try {
            await withLocalePageSession({
              browser,
              locale,
              baseUrl,
              firstSlide: targetSlides[0] ?? 1,
              query: options.query,
              viewport,
              reducedMotion: 'reduce',
              emulateReducedMotion: true,
              trackContext: (c) => session.trackContext(c),
              signalOptions: { warnings: true },
              run: async ({ page, signals }) => {
                const getScreenshot = createPageScreenshotter(page, outDir)
                let consecutiveNavFailures = 0
                for (let i = 0; i < targetSlides.length; i += 1) {
                  const n = targetSlides[i]
                  if (session.signal.aborted) break
                  try {
                    const prep = await prepareTargetPage(page, n, locale)
                    if (!prep.ok) {
                      consecutiveNavFailures += 1
                      rmHandled.add(n)
                      const outcome = await handleSlideNavigationFailure({
                        page,
                        prep,
                        reporter: session.reporter,
                        phase: 'reduced-motion',
                        pageIndex: n,
                        pageId: slideIdsByNumber[n],
                        locale,
                        consecutiveFailures: consecutiveNavFailures,
                        hasNextPage: i + 1 < targetSlides.length,
                        nextPageNumber: targetSlides[i + 1],
                        signal: session.signal,
                        outDir,
                        baseUrl,
                        query: options.query,
                        signals,
                      })
                      if (outcome === 'break') {
                        rmBreakReason = consecutiveNavFailures >= MAX_CONSECUTIVE_NAV_FAILURES
                          ? 'max-consecutive-failures'
                          : 'recovery-failed'
                        break
                      }
                      continue
                    }
                    consecutiveNavFailures = 0
                    const slideId = prep.slideId
                    if (excludeSlides.some((s) => s === slideId || String(s) === String(n))) {
                      signals.drain()
                      rmHandled.add(n)
                      continue
                    }
                    const settle = await settlePage(page, { timeoutMs: settleTimeoutMs })
                    const drainedRm = signals.drain()
                    const overflowCount = await page.evaluate(() => document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length)
                    const hiddenTexts = await page.evaluate(collectHiddenReducedMotionText, { excludeSelectors })

                    let screenshotRel: string | undefined
                    if (overflowCount > 0 || hiddenTexts.length > 0) {
                      const rel = path.posix.join('screenshots', 'reduced-motion', `${String(n).padStart(2, '0')}-${safeFilePart(slideId)}-${safeFilePart(locale)}.png`)
                      screenshotRel = await getScreenshot(rel)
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
                    reducedMotionTestedByLocale[locale].push(n)
                    rmHandled.add(n)
                  } catch (error) {
                    if (session.signal.aborted) throw error
                    rmHandled.add(n)
                    consecutiveNavFailures += 1
                    try { signals.drain() } catch { /* page/context may be gone */ }
                    session.reporter.addIssue({
                      severity: 'error',
                      rule: 'page-evaluation-failed',
                      phase: 'reduced-motion',
                      message: `reduced-motion 单页执行异常（pageIndex=${n}）：${error instanceof Error ? error.message : String(error)}`,
                      pageIndex: n,
                      pageId: slideIdsByNumber[n],
                      locale,
                      details: {
                        pageIndex: n,
                        ...(slideIdsByNumber[n] !== undefined ? { pageId: slideIdsByNumber[n] } : {}),
                        stack: error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined,
                      },
                    })
                    if (consecutiveNavFailures >= MAX_CONSECUTIVE_NAV_FAILURES) {
                      rmBreakReason = 'max-consecutive-failures'
                      break
                    }
                  }
                }
              },
            })
          } catch (error) {
            if (session.signal.aborted) break
            const remaining = targetSlides.filter((p) => !rmHandled.has(p))
            if (remaining.length) reducedMotionSkippedByLocale[locale] = remaining
            session.reporter.addIssue({
              severity: 'error',
              rule: 'page-evaluation-failed',
              phase: 'reduced-motion',
              locale,
              message: `reduced-motion locale 会话异常（${locale}）：${error instanceof Error ? error.message : String(error)}`,
              details: {
                locale,
                remainingPages: remaining,
                stack: error instanceof Error && error.stack ? error.stack.slice(0, 4000) : undefined,
              },
            })
            continue
          }
          if (rmBreakReason) {
            const remaining = targetSlides.filter((p) => !rmHandled.has(p))
            reducedMotionSkippedByLocale[locale] = remaining
            session.reporter.addIssue({
              severity: 'error',
              rule: 'patrol-incomplete',
              phase: 'reduced-motion',
              locale,
              message: `${locale} 的 reduced-motion pass 因 ${rmBreakReason} 提前终止，剩余 ${remaining.length} 页未检查：${remaining.join(', ') || '（无）'}`,
              details: { locale, pass: 'reduced-motion', reason: rmBreakReason, remainingPages: remaining, remainingCount: remaining.length },
            }, { bypassRules: true })
          }
        }
        if (session.signal.aborted && Object.values(reducedMotionTestedByLocale).every((arr) => arr.length === 0)) {
          coverage.reducedMotionSkipped = true
          coverage.reducedMotionSkipReason = 'interrupted'
        }
      }
    },
  )
}
