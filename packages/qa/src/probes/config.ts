import path from 'node:path'
import type { ProbeConfig, ProbeMetricField, ProbeSpacingConfig } from '../types.ts'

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

export function resolveBaselineFilePath(cwd: string, configBaselineFile?: string, cliBaselineFile?: string): string {
  return path.resolve(cwd, cliBaselineFile ?? configBaselineFile ?? DEFAULT_BASELINE_FILE)
}

export function probeEntryKey(record: { locale: string; pageIndex: number; pageId: string; probe: string }): string {
  return `${record.locale}#${record.pageIndex}:${record.pageId}:${record.probe}`
}
