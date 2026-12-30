import type { IssueInput } from '../reporter.ts'
import { probeEntryKey } from './config.ts'
import type { ProbeMeasurementRecord } from './measure.ts'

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

export interface ProbeIssueDescriptor {
  issue: IssueInput
  options?: { bypassRules?: boolean }
}

const round2 = (n: number) => Math.round(n * 100) / 100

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

export function recordsToBaselineEntries(records: ProbeMeasurementRecord[]): Record<string, ProbeBaselineEntry> {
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

export function mergePartialBaselineEntries(
  existingEntries: Record<string, ProbeBaselineEntry>,
  freshEntries: Record<string, ProbeBaselineEntry>,
  targetLocales: string[],
  targetSlideNumbers: number[],
): Record<string, ProbeBaselineEntry> {
  const kept: Record<string, ProbeBaselineEntry> = {}
  for (const [key, entry] of Object.entries(existingEntries)) {
    const inScope = targetLocales.includes(entry.locale) && targetSlideNumbers.includes(entry.pageIndex)
    if (!inScope) kept[key] = entry
  }
  return { ...kept, ...freshEntries }
}

export function probeMeasurementErrorIssue(record: ProbeMeasurementRecord): ProbeIssueDescriptor | null {
  if (record.errorKind === 'selector-invalid' || record.errorKind === 'spacing-invalid') {
    const badSelector = record.errorKind === 'spacing-invalid'
      ? (record.missingSelector ?? record.selector)
      : record.selector
    const errorMessage = record.selectorErrorMessage ?? '未知 CSS 选择器语法错误'
    return {
      issue: {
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
      },
      options: { bypassRules: true },
    }
  }
  if (record.errorKind === 'selector-not-found') {
    return {
      issue: {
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
      },
    }
  }
  if (record.errorKind === 'spacing-not-found') {
    return {
      issue: {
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
      },
    }
  }
  return null
}

export function compareProbeMeasurementsToBaseline(
  baseline: ProbeBaselineFile,
  measured: ProbeMeasurementRecord[],
  tolerancePx: number,
): { issues: ProbeIssueDescriptor[]; mismatchCount: number; comparedCount: number } {
  const issues: ProbeIssueDescriptor[] = []
  let mismatchCount = 0
  for (const record of measured) {
    const errorIssue = probeMeasurementErrorIssue(record)
    if (errorIssue) {
      issues.push(errorIssue)
      mismatchCount += 1
      continue
    }

    const key = probeEntryKey(record)
    const baseEntry = baseline.entries[key]
    if (!baseEntry) {
      issues.push({
        issue: {
          severity: 'error',
          rule: 'probe-baseline-missing-entry',
          phase: 'probes',
          message: `探针基线缺少当前测量项：${key}（如为预期新增探针，请显式运行 --update-baseline）。`,
          pageId: record.pageId,
          pageIndex: record.pageIndex,
          locale: record.locale,
          selector: record.selector,
          screenshot: record.screenshot,
        },
      })
      mismatchCount += 1
      continue
    }

    if (typeof baseEntry.selector === 'string' && baseEntry.selector !== record.selector) {
      mismatchCount += 1
      issues.push({
        issue: {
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
      issues.push({
        issue: {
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
        },
      })
    }
  }
  return {
    issues,
    mismatchCount,
    comparedCount: measured.filter((r) => !r.errorKind).length,
  }
}
