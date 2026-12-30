import path from 'node:path'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import { validateQaConfig } from '../config.ts'
import {
  applyCaptureCss,
  buildPageUrl,
  ensureLocale,
  readDeckRuntimeInfo,
  resolveTargetLocalesStrict,
  resolveTargetSlides,
  resolveTargetSlidesStrict,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
import {
  DEFAULT_PROBE_FIELDS,
  DEFAULT_PROBE_TOLERANCE_PX,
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
import type { CommandResult, ProbeConfig, QaConfig } from '../types.ts'

export interface ProbesOptions {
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
  updateBaseline?: boolean
  baselineFile?: string
  tolerancePx?: number
  settleTimeoutMs?: number
}

export function resolveEffectiveProbes(config: QaConfig, probesArg?: ProbeConfig[]): ProbeConfig[] {
  return probesArg ?? config.probes ?? []
}

export async function runProbesCommand(options: ProbesOptions = {}): Promise<CommandResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const outDir = path.resolve(cwd, options.outDir ?? '.slidecraft-qa')
  const config = options.config ?? {}
  const probes = config.probes ?? []
  const settleTimeoutMs = options.settleTimeoutMs ?? config.settleTimeoutMs ?? 3000
  const baselineFile = resolveBaselineFilePath(cwd, config.baselineFile, options.baselineFile)
  const tolerancePx = options.tolerancePx ?? config.probeTolerancePx ?? DEFAULT_PROBE_TOLERANCE_PX

  return runSession(
    {
      command: 'probes',
      cwd,
      outDir,
      config,
      args: { slides: options.slides, locales: options.locales, baseUrl: options.baseUrl, updateBaseline: Boolean(options.updateBaseline), baselineFile, tolerancePx },
    },
    async (session) => {
      try {
        validateQaConfig(config)
      } catch (error) {
        session.reporter.addIssue({
          severity: 'error',
          rule: 'qa-config-invalid',
          phase: 'probes',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      const configErrors = validateProbesConfig(probes)
      if (!probes.length) configErrors.push('未配置探针：请在 slidecraft.qa.config.ts 的 probes 中声明探针。')
      if (!Number.isFinite(tolerancePx) || tolerancePx < 0) configErrors.push(`容差 probeTolerancePx 必须是非负有限数值，当前为 ${tolerancePx}。`)
      if (configErrors.length) {
        for (const msg of configErrors) {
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
      if (!runtimeInfo.slideCount) throw new Error('无法读取课件页数（.app-shell[data-slide-count] 缺失或为 0）。')

      let locales: string[]
      try {
        locales = resolveTargetLocalesStrict(options.locales, config.locales, runtimeInfo.locales)
      } catch (error) {
        session.reporter.locales = []
        session.reporter.addIssue({
          rule: 'target-locales-invalid',
          severity: 'error',
          phase: 'probes',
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
          phase: 'probes',
          message: error instanceof Error ? error.message : String(error),
        }, { bypassRules: true })
        return
      }
      const outOfRange = findOutOfRangeProbePages(probes, runtimeInfo.slideCount)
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

      const partialScope = Boolean(options.slides) || Boolean(options.locales) || targetSlides.length !== runtimeInfo.slideCount
      const fullPagePatrol = targetSlides.length === runtimeInfo.slideCount && options.slides === undefined
      const visitedSlideIds = new Set<string>()
      const measuredByKey = new Map<string, ProbeMeasurementRecord>()
      let measurementIncomplete = false

      for (const locale of locales) {
        if (session.signal.aborted) { measurementIncomplete = true; break }
        const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }))
        try {
          await seedLocaleStorage(context, locale)
          const page = await context.newPage()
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
              const screenshotRel = path.posix.join('screenshots', 'probes', `nav-failed-${String(n).padStart(2, '0')}-${locale.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`)
              const screenshot = await captureNavigationFailureScreenshot(page, outDir, screenshotRel)
              reportNavigationFailure({
                reporter: session.reporter,
                rule: prep.rule,
                phase: 'probes',
                pageIndex: n,
                locale,
                error: prep.error,
                screenshot,
              })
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
            if (settle.timedOut || settle.fontsTimedOut) {
              session.reporter.addIssue({
                severity: 'warning',
                rule: 'settle-timeout',
                phase: 'probes',
                message: `页面 settle 超过预算或字体等待超时（duration=${settle.durationMs}ms，预算=${settleTimeoutMs}ms，fontsTimedOut=${settle.fontsTimedOut}）。`,
                pageId: slideId,
                slideId,
                pageIndex: n,
                locale,
              })
            }
            const applicable = probes.filter((probe) => isProbeApplicableToPage(probe, n, slideId))
            for (const probe of applicable) {
              const fields = probe.fields?.length ? probe.fields : DEFAULT_PROBE_FIELDS
              const spacings = normalizeProbeSpacings(probe)
              const result = await page.evaluate(measureProbeInBrowser, {
                probeName: probe.name,
                selector: probe.selector,
                fields,
                spacings,
              })
              const record = applyProbeMeasurementResult({
                probe: probe.name,
                selector: probe.selector,
                pageId: slideId,
                pageIndex: n,
                locale,
                values: result.values,
              }, result)
              measuredByKey.set(probeEntryKey(record), record)
            }
          }
        } finally {
          await context.close().catch(() => undefined)
        }
      }

      if (!session.signal.aborted && !measurementIncomplete && fullPagePatrol) {
        const unmatched = findUnmatchedProbePageIds(probes, visitedSlideIds)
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
      }

      if (!session.signal.aborted) {
        if (measurementIncomplete) {
          session.reporter.setMeta({
            details: {
              ...(session.reporter.meta.details ?? {}),
              probes: { baselineFile, updateBaseline: Boolean(options.updateBaseline), baselineUpdated: false, skipped: true, skippedReason: 'incomplete-measurement' },
            },
          })
          session.reporter.addIssue({
            severity: 'info',
            rule: 'probe-evaluation-skipped',
            phase: 'probes',
            message: '部分页面导航或语言切换失败，探针测量不完整，已跳过本轮探针基线比较与写入。',
          })
        } else {
          await evaluateProbesAndBaseline({
            reporter: session.reporter,
            cwd,
            baselineFile,
            tolerancePx,
            updateBaseline: Boolean(options.updateBaseline),
            measured: [...measuredByKey.values()],
            probeCount: probes.length,
            targetLocales: locales,
            targetSlideNumbers: targetSlides,
            partialScope,
            incomplete: measurementIncomplete,
            signal: session.signal,
          })
        }
      }

      const seenPageKeys = new Set<string>()
      for (const record of measuredByKey.values()) {
        const key = `${record.locale}|${record.pageIndex}|${record.pageId}`
        if (seenPageKeys.has(key)) continue
        seenPageKeys.add(key)
        const related = session.reporter.issues.filter((i) => (
          i.phase === 'probes'
          && i.severity !== 'info'
          && i.pageId === record.pageId
          && i.pageIndex === record.pageIndex
          && i.locale === record.locale
        ))
        const issueCount = related.filter((i) => i.severity === 'error').length
        session.reporter.addPage({
          pageId: record.pageId,
          slideId: record.pageId,
          pageIndex: record.pageIndex,
          locale: record.locale,
          phase: 'probes',
          ok: issueCount === 0,
          issueCount,
          warningCount: related.filter((i) => i.severity === 'warning').length,
        })
      }
    },
  )
}
