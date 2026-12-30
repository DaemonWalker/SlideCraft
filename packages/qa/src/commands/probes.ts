import path from 'node:path'
import { prepareHttpTarget, runSession } from '../lifecycle.ts'
import {
  applyCaptureCss,
  buildPageUrl,
  ensureLocale,
  navigateToPage,
  readDeckRuntimeInfo,
  resolveTargetSlides,
  seedLocaleStorage,
} from '../deck-info.ts'
import { settlePage } from '../settle.ts'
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
import type { CommandResult, ProbeConfig, QaConfig } from '../types.ts'

export interface ProbesOptions {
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
      const configErrors = validateProbesConfig(probes)
      if (!probes.length) configErrors.push('未配置探针：请在 slidecraft.qa.config.ts 的 probes 中声明探针。')
      if (!Number.isFinite(tolerancePx) || tolerancePx < 0) configErrors.push(`容差 probeTolerancePx 必须是非负有限数值，当前为 ${tolerancePx}。`)
      if (configErrors.length) {
        for (const msg of configErrors) {
          session.reporter.addIssue({ rule: 'probes-config-invalid', phase: 'probes', message: msg })
        }
        return
      }

      const { baseUrl } = await prepareHttpTarget(session, options)
      const browser = session.browser!
      const viewport = { width: 1920, height: 1080 }

      const probeContext = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }))
      const probePage = await probeContext.newPage()
      await probePage.goto(buildPageUrl(baseUrl, 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
      const runtimeInfo = await readDeckRuntimeInfo(probePage)
      await probeContext.close()
      if (!runtimeInfo.slideCount) throw new Error('无法读取课件页数（.app-shell[data-slide-count] 缺失或为 0）。')

      const locales = (options.locales
        ? (Array.isArray(options.locales) ? options.locales : options.locales.split(',').map((s) => s.trim()).filter(Boolean))
        : undefined) ?? config.locales ?? runtimeInfo.locales
      session.reporter.locales = locales
      const targetSlides = resolveTargetSlides(runtimeInfo.slideCount, options.slides)
      const partialScope = Boolean(options.slides) || Boolean(options.locales) || targetSlides.length !== runtimeInfo.slideCount
      const measuredByKey = new Map<string, ProbeMeasurementRecord>()

      for (const locale of locales) {
        if (session.signal.aborted) break
        const context = session.trackContext(await browser.newContext({ viewport, deviceScaleFactor: 1 }))
        await seedLocaleStorage(context, locale)
        const page = await context.newPage()
        await page.goto(buildPageUrl(baseUrl, targetSlides[0] ?? 1, options.query), { waitUntil: 'domcontentloaded', timeout: 30_000 })
        await page.waitForSelector('[data-slidecraft-canvas]', { timeout: 20_000 })
        await ensureLocale(page, locale)
        await applyCaptureCss(page)

        for (const n of targetSlides) {
          if (session.signal.aborted) break
          const slideId = await navigateToPage(page, n)
          await settlePage(page, { timeoutMs: settleTimeoutMs })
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
            const record: ProbeMeasurementRecord = {
              probe: probe.name,
              selector: probe.selector,
              pageId: slideId,
              pageIndex: n,
              locale,
              values: result.values,
            }
            if (!result.found) {
              record.errorKind = 'selector-not-found'
              record.missingSelector = probe.selector
            } else if (result.spacingMissing?.length) {
              record.errorKind = 'spacing-not-found'
              record.missingSelector = result.spacingMissing[0]
            }
            measuredByKey.set(probeEntryKey(record), record)
          }
        }
        await context.close().catch(() => undefined)
      }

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
      })

      const seenPageKeys = new Set<string>()
      for (const record of measuredByKey.values()) {
        const key = `${record.locale}|${record.pageIndex}|${record.pageId}`
        if (seenPageKeys.has(key)) continue
        seenPageKeys.add(key)
        const related = session.reporter.issues.filter((i) => (
          i.phase === 'probes'
          && i.severity !== 'info'
          && i.pageId === record.pageId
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
