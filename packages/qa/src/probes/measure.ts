import type { PageCheckResult, ProbeMetricField, QaIssue } from '../types.ts'
import type { NormalizedSpacing } from './config.ts'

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
