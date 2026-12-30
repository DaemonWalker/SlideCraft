import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import type { PageCheckResult, ProbeConfig, ProbeMetricField, ProbeSpacingConfig, QaIssue } from './types.ts'
import type { QaReporter } from './reporter.ts'

export const DEFAULT_PROBE_FIELDS: ProbeMetricField[] = ['top', 'left', 'width', 'height']
const ALL_FIELDS: ProbeMetricField[] = ['top', 'bottom', 'left', 'width', 'height', 'right']
export const DEFAULT_PROBE_TOLERANCE_PX = 2
export const DEFAULT_BASELINE_FILE = 'qa-baseline.json'

export interface NormalizedSpacing {
  key: string
  selector: string
  axis: 'vertical' | 'horizontal'
}

export function normalizeProbeSpacings(probe: ProbeConfig): NormalizedSpacing[] {
  const list: ProbeSpacingConfig[] = probe.spacing
    ? (Array.isArray(probe.spacing) ? probe.spacing : [probe.spacing])
    : []
  const used = new Set<string>()
  return list.map((item, index) => {
    const axis = item.axis ?? 'vertical'
    const baseKey = item.label
      ? `spacing.${item.label}`
      : list.length === 1 ? 'spacing' : `spacing.${axis}.${index + 1}`
    let key = baseKey
    let n = 2
    while (used.has(key)) key = `${baseKey}.${n++}`
    used.add(key)
    return { key, selector: item.selector, axis }
  })
}

export function validateProbesConfig(probes: ProbeConfig[]): string[] {
  const errors: string[] = []
  const names = new Set<string>()
  for (const probe of probes) {
    if (!probe || typeof probe.name !== 'string' || !probe.name.trim()) {
      errors.push('每个探针必须提供非空 name。')
      continue
    }
    if (names.has(probe.name)) errors.push(`探针 name 重复：${probe.name}`)
    names.add(probe.name)
    if (typeof probe.selector !== 'string' || !probe.selector.trim()) {
      errors.push(`探针 ${probe.name} 的 selector 必须是非空字符串。`)
    }
    if (probe.pages !== undefined) {
      if (!Array.isArray(probe.pages) || probe.pages.length === 0) {
        errors.push(`探针 ${probe.name} 的 pages 若提供必须是非空数组（页码数字或页面 id）。`)
      } else {
        for (const item of probe.pages) {
          if (!isValidProbePageItem(item)) {
            errors.push(`探针 ${probe.name} 的 pages 含非法元素 ${JSON.stringify(item)}：应为正整数页码（或正整数字符串如 '4'）或无首尾空白的非空页面 id。`)
          }
        }
      }
    }
    if (probe.fields !== undefined) {
      if (!Array.isArray(probe.fields) || probe.fields.length === 0) {
        errors.push(`探针 ${probe.name} 的 fields 若提供必须是非空数组。`)
      } else {
        for (const f of probe.fields) {
          if (!ALL_FIELDS.includes(f)) errors.push(`探针 ${probe.name} 含不支持的测量字段：${String(f)}`)
        }
      }
    }
    for (const sp of probe.spacing ? (Array.isArray(probe.spacing) ? probe.spacing : [probe.spacing]) : []) {
      if (!sp || typeof sp.selector !== 'string' || !sp.selector.trim()) {
        errors.push(`探针 ${probe.name} 的 spacing.selector 必须是非空字符串。`)
      }
      if (sp.axis !== undefined && sp.axis !== 'vertical' && sp.axis !== 'horizontal') {
        errors.push(`探针 ${probe.name} 的 spacing.axis 只能是 vertical 或 horizontal。`)
      }
    }
  }
  return errors
}

export function isProbeApplicableToPage(probe: ProbeConfig, pageIndex: number, slideId: string): boolean {
  if (!probe.pages) return true
  return probe.pages.some((item) => String(item) === String(pageIndex) || String(item) === slideId)
}

export function isValidProbePageItem(item: unknown): boolean {
  if (typeof item === 'number') return Number.isInteger(item) && item >= 1
  if (typeof item !== 'string') return false
  if (!item || item.trim() !== item) return false
  if (Number.isFinite(Number(item))) return /^\d+$/.test(item) && Number(item) >= 1
  return true
}

export function findOutOfRangeProbePages(
  probes: ProbeConfig[],
  slideCount: number,
): Array<{ probeName: string; entry: number | string; pageNumber: number }> {
  const out: Array<{ probeName: string; entry: number | string; pageNumber: number }> = []
  for (const probe of probes) {
    for (const item of probe.pages ?? []) {
      const isNum = typeof item === 'number' || (typeof item === 'string' && /^\d+$/.test(item))
      if (!isNum) continue
      const n = Number(item)
      if (!Number.isInteger(n) || n < 1 || n > slideCount) {
        out.push({ probeName: probe.name, entry: item, pageNumber: n })
      }
    }
  }
  return out
}

export function findUnmatchedProbePageIds(
  probes: ProbeConfig[],
  knownSlideIds: Iterable<string>,
): Array<{ probeName: string; pageId: string }> {
  const ids = new Set(knownSlideIds)
  const seen = new Set<string>()
  const out: Array<{ probeName: string; pageId: string }> = []
  for (const probe of probes) {
    for (const item of probe.pages ?? []) {
      if (typeof item !== 'string' || /^\d+$/.test(item)) continue
      if (ids.has(item)) continue
      const dedupeKey = `${probe.name}|${item}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      out.push({ probeName: probe.name, pageId: item })
    }
  }
  return out
}

export function applyProbeIssuesToVisualPages(pages: PageCheckResult[], issues: QaIssue[]): void {
  const groups = new Map<string, { errors: number; warnings: number }>()
  for (const issue of issues) {
    if (issue.phase !== 'probes') continue
    if (typeof issue.pageIndex !== 'number' || !issue.pageId || !issue.locale) continue
    const key = `${issue.locale}|${issue.pageIndex}|${issue.pageId}`
    const entry = groups.get(key) ?? { errors: 0, warnings: 0 }
    if (issue.severity === 'error') entry.errors += 1
    else if (issue.severity === 'warning') entry.warnings += 1
    groups.set(key, entry)
  }
  for (const page of pages) {
    if (page.phase !== 'visual') continue
    const group = groups.get(`${page.locale}|${page.pageIndex}|${page.pageId}`)
    if (!group) continue
    page.issueCount += group.errors
    page.warningCount = (page.warningCount ?? 0) + group.warnings
    page.ok = page.issueCount === 0
  }
}

export function resolveBaselineFilePath(cwd: string, configBaselineFile?: string, cliBaselineFile?: string): string {
  return path.resolve(cwd, cliBaselineFile ?? configBaselineFile ?? DEFAULT_BASELINE_FILE)
}

export interface ProbeMeasurementRecord {
  probe: string
  selector: string
  pageId: string
  pageIndex: number
  locale: string
  screenshot?: string
  values: Record<string, number>
  errorKind?: 'selector-not-found' | 'spacing-not-found' | 'selector-invalid' | 'spacing-invalid'
  missingSelector?: string
  missingSpacingSelectors?: string[]
  selectorErrorMessage?: string
}

export function probeEntryKey(record: Pick<ProbeMeasurementRecord, 'locale' | 'pageIndex' | 'pageId' | 'probe'>): string {
  return `${record.locale}#${record.pageIndex}:${record.pageId}:${record.probe}`
}

export interface ProbeBaselineEntry {
  probe: string
  selector: string
  pageId: string
  pageIndex: number
  locale: string
  values: Record<string, number>
}

export interface ProbeBaselineFile {
  version: 1
  updatedAt: string
  tolerancePx: number
  entries: Record<string, ProbeBaselineEntry>
}

export function measureProbeInBrowser(args: {
  probeName: string
  selector: string
  fields: ProbeMetricField[]
  spacings: NormalizedSpacing[]
}): {
  found: boolean
  canvasMissing?: boolean
  selectorInvalid?: boolean
  selectorError?: string
  spacingMissing?: string[]
  spacingInvalid?: Array<{ selector: string; error: string }>
  values: Record<string, number>
} {
  const canvas = document.querySelector('[data-slidecraft-canvas]')
  if (!canvas) return { found: false, canvasMissing: true, values: {} }
  let el: Element | null = null
  try {
    el = canvas.querySelector(args.selector) ?? document.querySelector(args.selector)
  } catch (error) {
    return {
      found: false,
      selectorInvalid: true,
      selectorError: error instanceof Error ? error.message : String(error),
      values: {},
    }
  }
  const cRect = canvas.getBoundingClientRect()
  const scale = cRect.width / 1920
  if (!el || !Number.isFinite(scale) || scale <= 0) return { found: false, values: {} }

  const round2 = (value: number) => Math.round(value * 100) / 100
  const logicalOf = (target: Element) => {
    const r = target.getBoundingClientRect()
    return {
      top: round2((r.top - cRect.top) / scale),
      left: round2((r.left - cRect.left) / scale),
      right: round2((r.right - cRect.left) / scale),
      bottom: round2((r.bottom - cRect.top) / scale),
      width: round2(r.width / scale),
      height: round2(r.height / scale),
    }
  }

  const targetRect = logicalOf(el)
  const values: Record<string, number> = {}
  for (const field of args.fields) values[field] = targetRect[field]

  const spacingMissing: string[] = []
  const spacingInvalid: Array<{ selector: string; error: string }> = []
  for (const sp of args.spacings) {
    let other: Element | null = null
    try {
      other = canvas.querySelector(sp.selector) ?? document.querySelector(sp.selector)
    } catch (error) {
      spacingInvalid.push({ selector: sp.selector, error: error instanceof Error ? error.message : String(error) })
      continue
    }
    if (!other) {
      spacingMissing.push(sp.selector)
      continue
    }
    const otherRect = logicalOf(other)
    values[sp.key] = sp.axis === 'vertical'
      ? round2(targetRect.top - otherRect.bottom)
      : round2(targetRect.left - otherRect.right)
  }

  return {
    found: true,
    spacingMissing: spacingMissing.length ? spacingMissing : undefined,
    spacingInvalid: spacingInvalid.length ? spacingInvalid : undefined,
    values,
  }
}

export interface ProbeBrowserMeasurementResult {
  found: boolean
  canvasMissing?: boolean
  selectorInvalid?: boolean
  selectorError?: string
  spacingMissing?: string[]
  spacingInvalid?: Array<{ selector: string; error: string }>
  values: Record<string, number>
}

export function applyProbeMeasurementResult(record: ProbeMeasurementRecord, result: ProbeBrowserMeasurementResult): ProbeMeasurementRecord {
  if (result.selectorInvalid) {
    record.errorKind = 'selector-invalid'
    record.selectorErrorMessage = result.selectorError
  } else if (!result.found) {
    record.errorKind = 'selector-not-found'
    record.missingSelector = record.selector
  } else if (result.spacingInvalid?.length) {
    record.errorKind = 'spacing-invalid'
    record.missingSelector = result.spacingInvalid[0].selector
    record.selectorErrorMessage = result.spacingInvalid[0].error
  } else if (result.spacingMissing?.length) {
    record.errorKind = 'spacing-not-found'
    record.missingSelector = result.spacingMissing[0]
    record.missingSpacingSelectors = [...result.spacingMissing]
  }
  return record
}

export interface ProbeEvaluationOptions {
  reporter: QaReporter
  cwd: string
  baselineFile: string
  tolerancePx: number
  updateBaseline: boolean
  measured: ProbeMeasurementRecord[]
  probeCount: number
  targetLocales: string[]
  targetSlideNumbers: number[]
  partialScope: boolean
  incomplete?: boolean
  signal?: AbortSignal
}

export function canWriteProbeBaseline(args: {
  measured: ProbeMeasurementRecord[]
  incomplete?: boolean
  signalAborted?: boolean
}): { ok: boolean; reason?: string } {
  if (args.signalAborted) return { ok: false, reason: '收到中断信号（AbortSignal 已触发），拒绝写入探针基线。' }
  if (args.incomplete) return { ok: false, reason: '探针测量过程不完整（incomplete），拒绝写入不完整基线。' }
  if (!Array.isArray(args.measured) || args.measured.length === 0) {
    return { ok: false, reason: '探针测量结果为空（measured.length === 0），拒绝写入空基线。' }
  }
  if (args.measured.some((record) => Boolean(record.errorKind))) {
    return { ok: false, reason: '存在选择器或间距选择器未命中的测量记录（errorKind），拒绝写入基线。' }
  }
  return { ok: true }
}

const readBaselineFile = async (file: string): Promise<ProbeBaselineFile> => {
  const raw = await fs.readFile(file, 'utf8')
  const parsed = JSON.parse(raw) as ProbeBaselineFile
  if (!parsed || parsed.version !== 1 || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error(`基线 JSON 格式不正确（需要 version: 1 与 entries 对象）：${file}`)
  }
  return parsed
}

const writeBaselineFileAtomic = async (file: string, data: ProbeBaselineFile, signal?: AbortSignal): Promise<boolean> => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmpFile = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`)
  try {
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2) + '\n', 'utf8')
    if (signal?.aborted) return false
    await fs.rename(tmpFile, file)
    return true
  } finally {
    await fs.rm(tmpFile, { force: true }).catch(() => undefined)
  }
}

export async function evaluateProbesAndBaseline(options: ProbeEvaluationOptions): Promise<{ mismatchCount: number; baselineUpdated: boolean }> {
  const { reporter, measured, baselineFile, tolerancePx, updateBaseline } = options
  const round2 = (n: number) => Math.round(n * 100) / 100

  const recordsToEntries = (records: ProbeMeasurementRecord[]): Record<string, ProbeBaselineEntry> => {
    const entries: Record<string, ProbeBaselineEntry> = {}
    for (const record of records) {
      entries[probeEntryKey(record)] = {
        probe: record.probe,
        selector: record.selector,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        values: record.values,
      }
    }
    return entries
  }

  const emitMeasurementError = (record: ProbeMeasurementRecord): boolean => {
    if (record.errorKind === 'selector-invalid' || record.errorKind === 'spacing-invalid') {
      const badSelector = record.errorKind === 'spacing-invalid'
        ? (record.missingSelector ?? record.selector)
        : record.selector
      const errorMessage = record.selectorErrorMessage ?? '未知 CSS 选择器语法错误'
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-selector-invalid',
        phase: 'probes',
        message: `探针选择器语法错误：探针 ${record.probe} 的选择器 "${badSelector}" 无效（${errorMessage}）。`,
        selector: badSelector,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        screenshot: record.screenshot,
        details: {
          mainSelector: record.selector,
          spacingSelector: record.errorKind === 'spacing-invalid' ? badSelector : null,
          probe: record.probe,
          errorMessage,
          errorKind: record.errorKind,
        },
      }, { bypassRules: true })
      return true
    }
    if (record.errorKind === 'selector-not-found') {
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-selector-not-found',
        phase: 'probes',
        message: `探针 ${record.probe} 找不到目标选择器：${record.missingSelector ?? record.selector}`,
        selector: record.selector,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        screenshot: record.screenshot,
        details: {
          mainSelector: record.selector,
          probe: record.probe,
        },
      })
      return true
    }
    if (record.errorKind === 'spacing-not-found') {
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-spacing-selector-not-found',
        phase: 'probes',
        message: `探针 ${record.probe} 的 spacing 找不到参照选择器：${record.missingSelector ?? '-'}`,
        selector: record.missingSelector ?? record.selector,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        screenshot: record.screenshot,
        details: {
          mainSelector: record.selector,
          spacingSelector: record.missingSelector ?? null,
          probe: record.probe,
        },
      })
      return true
    }
    return false
  }

  if (updateBaseline) {
    for (const record of measured) emitMeasurementError(record)
    const gate = canWriteProbeBaseline({
      measured,
      incomplete: options.incomplete,
      signalAborted: options.signal?.aborted,
    })
    if (!gate.ok) {
      reporter.addIssue({
        severity: 'error',
        rule: measured.length === 0 ? 'probe-baseline-empty-measurement' : 'probe-baseline-write-refused',
        phase: 'probes',
        message: gate.reason ?? '基线写入门禁未通过，拒绝写入探针基线。',
        file: baselineFile,
      }, { bypassRules: true })
      reporter.setMeta({
        details: {
          ...(reporter.meta.details ?? {}),
          probes: { baselineFile, updateBaseline: true, baselineUpdated: false, abortedDueToMeasurementError: true, reason: gate.reason },
        },
      })
      return { mismatchCount: 0, baselineUpdated: false }
    }
    const failedMeasurement = reporter.issues.some((issue) => issue.phase === 'probes' && issue.severity === 'error')
    if (failedMeasurement) {
      reporter.setMeta({
        details: {
          ...(reporter.meta.details ?? {}),
          probes: { baselineFile, updateBaseline: true, baselineUpdated: false, abortedDueToMeasurementError: true },
        },
      })
      return { mismatchCount: 0, baselineUpdated: false }
    }

    let mergedEntries = recordsToEntries(measured)
    if (options.partialScope && fsSync.existsSync(baselineFile)) {
      try {
        const existing = await readBaselineFile(baselineFile)
        const kept: Record<string, ProbeBaselineEntry> = {}
        for (const [key, entry] of Object.entries(existing.entries)) {
          const inScope = options.targetLocales.includes(entry.locale) && options.targetSlideNumbers.includes(entry.pageIndex)
          if (!inScope) kept[key] = entry
        }
        mergedEntries = { ...kept, ...mergedEntries }
      } catch {
        // Existing file unreadable/corrupt: full rewrite with freshly measured values is safe on explicit update.
      }
    }
    if (options.signal?.aborted) {
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-baseline-write-refused',
        phase: 'probes',
        message: '写入前收到中断信号，已取消探针基线写入。',
        file: baselineFile,
      }, { bypassRules: true })
      reporter.setMeta({
        details: {
          ...(reporter.meta.details ?? {}),
          probes: { baselineFile, updateBaseline: true, baselineUpdated: false, abortedDueToMeasurementError: true },
        },
      })
      return { mismatchCount: 0, baselineUpdated: false }
    }
    const fileData: ProbeBaselineFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      tolerancePx,
      entries: mergedEntries,
    }
    const written = await writeBaselineFileAtomic(baselineFile, fileData, options.signal)
    if (!written) {
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-baseline-write-refused',
        phase: 'probes',
        message: '原子重命名前收到中断信号，已取消探针基线写入。',
        file: baselineFile,
      }, { bypassRules: true })
      reporter.setMeta({
        details: {
          ...(reporter.meta.details ?? {}),
          probes: { baselineFile, updateBaseline: true, baselineUpdated: false, abortedDueToMeasurementError: true },
        },
      })
      return { mismatchCount: 0, baselineUpdated: false }
    }
    reporter.setMeta({
      details: {
        ...(reporter.meta.details ?? {}),
        probes: {
          baselineFile,
          updateBaseline: true,
          baselineUpdated: true,
          entryCount: Object.keys(mergedEntries).length,
          measuredCount: measured.length,
          probeCount: options.probeCount,
        },
      },
    })
    reporter.addIssue({
      severity: 'info',
      rule: 'probe-baseline-updated',
      phase: 'probes',
      message: `已按显式 --update-baseline 写入探针基线：${baselineFile}（${Object.keys(mergedEntries).length} 条记录）。`,
      file: baselineFile,
    })
    return { mismatchCount: 0, baselineUpdated: true }
  }

  if (options.probeCount > 0 && measured.length === 0) {
    if (options.partialScope) {
      reporter.setMeta({
        details: {
          ...(reporter.meta.details ?? {}),
          probes: { baselineFile, updateBaseline: false, baselineUpdated: false, measuredCount: 0, mismatchCount: 0, skippedByScope: true },
        },
      })
      reporter.addIssue({
        severity: 'info',
        rule: 'probe-skipped-by-scope',
        phase: 'probes',
        message: `当前 --slides/--locales 局部范围内没有适用的探针测量（共 ${options.probeCount} 个探针），跳过基线比较。`,
      })
      return { mismatchCount: 0, baselineUpdated: false }
    }
    reporter.addIssue({
      severity: 'error',
      rule: 'probe-empty-measurement',
      phase: 'probes',
      message: `全量范围内探针未产生任何测量记录（配置了 ${options.probeCount} 个探针），拒绝判为通过。`,
      file: baselineFile,
    }, { bypassRules: true })
    reporter.setMeta({
      details: {
        ...(reporter.meta.details ?? {}),
        probes: { baselineFile, updateBaseline: false, baselineUpdated: false, measuredCount: 0, mismatchCount: 0 },
      },
    })
    return { mismatchCount: 0, baselineUpdated: false }
  }

  let baseline: ProbeBaselineFile
  try {
    baseline = await readBaselineFile(baselineFile)
  } catch (error) {
    reporter.addIssue({
      severity: 'error',
      rule: 'probe-baseline-file-missing',
      phase: 'probes',
      message: `读取探针基线失败（不会自动改写基线，请先运行 probes --update-baseline 或检查 --baseline-file）：${error instanceof Error ? error.message : String(error)}`,
      file: baselineFile,
    })
    return { mismatchCount: 0, baselineUpdated: false }
  }

  let mismatchCount = 0
  for (const record of measured) {
    if (emitMeasurementError(record)) {
      mismatchCount += 1
      continue
    }

    const key = probeEntryKey(record)
    const baseEntry = baseline.entries[key]
    if (!baseEntry) {
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-baseline-missing-entry',
        phase: 'probes',
        message: `探针基线缺少当前测量项：${key}（如为预期新增探针，请显式运行 --update-baseline）。`,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        selector: record.selector,
        screenshot: record.screenshot,
      })
      mismatchCount += 1
      continue
    }

    if (typeof baseEntry.selector === 'string' && baseEntry.selector !== record.selector) {
      mismatchCount += 1
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-selector-changed',
        phase: 'probes',
        message: `探针 ${record.probe} 的选择器已从基线 ${baseEntry.selector} 改为 ${record.selector}，当前位置差异来自选择器变更而非纯布局偏移。`,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        selector: record.selector,
        screenshot: record.screenshot,
        details: {
          probe: record.probe,
          key,
          baselineSelector: baseEntry.selector,
          currentSelector: record.selector,
          baseline: baseEntry.values,
          current: record.values,
        },
      })
      continue
    }

    const fields = [...new Set([...Object.keys(record.values), ...Object.keys(baseEntry.values)])]
    for (const field of fields) {
      const currentVal = record.values[field]
      const baselineVal = baseEntry.values[field]
      const delta = typeof currentVal === 'number' && typeof baselineVal === 'number' ? round2(currentVal - baselineVal) : null
      if (delta !== null && Math.abs(delta) <= tolerancePx + 1e-9) continue
      mismatchCount += 1
      reporter.addIssue({
        severity: 'error',
        rule: 'probe-baseline-mismatch',
        phase: 'probes',
        message: `探针 ${record.probe} 测量字段 ${field} 超出容差：baseline=${baselineVal ?? '缺失'}，current=${currentVal ?? '缺失'}，delta=${delta ?? 'N/A'}（容差 ±${tolerancePx}px）`,
        pageId: record.pageId,
        pageIndex: record.pageIndex,
        locale: record.locale,
        selector: record.selector,
        screenshot: record.screenshot,
        details: {
          probe: record.probe,
          key,
          field,
          baseline: typeof baselineVal === 'number' ? baselineVal : null,
          current: typeof currentVal === 'number' ? currentVal : null,
          delta,
          tolerancePx,
        },
      })
    }
  }

  reporter.setMeta({
    details: {
      ...(reporter.meta.details ?? {}),
      probes: {
        baselineFile,
        updateBaseline: false,
        baselineUpdated: false,
        tolerancePx,
        measuredCount: measured.length,
        comparedCount: measured.filter((r) => !r.errorKind).length,
        mismatchCount,
        probeCount: options.probeCount,
      },
    },
  })
  return { mismatchCount, baselineUpdated: false }
}
