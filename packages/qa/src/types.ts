export type Severity = 'error' | 'warning' | 'info'
export type RuleSetting = Severity | 'off'

export interface QaIssue {
  severity: Severity
  rule: string
  phase: string
  message: string
  slideId?: string
  pageId?: string
  pageIndex?: number
  locale?: string
  screenshot?: string
  file?: string
  selector?: string
  path?: string
  suggestion?: string
  details?: Record<string, unknown>
}

export interface QaConfig {
  preset?: 'strict'
  locales?: string[]
  rules?: Record<string, RuleSetting>
  expectedSlides?: number
  expectedDeckId?: string
  requireNotes?: boolean
  interactionStates?: boolean
  reducedMotion?: {
    enabled?: boolean
    severity?: RuleSetting
    excludeSelectors?: string[]
    excludeSlides?: string[]
  }
  domOverflow?: {
    enabled?: boolean
    severity?: RuleSetting
    excludeSelectors?: string[]
    excludeSlides?: string[]
  }
  typography?: {
    enabled?: boolean
    preset?: 'engineering-blueprint'
    allowedFontWeights?: number[]
    minFontSize?: number
    exceptions?: string[]
    exceptionMinFontSize?: number
    scopeSelector?: string
    severity?: Severity
    excludeSlides?: string[]
  }
  probes?: ProbeConfig[]
  baselineFile?: string
  probeTolerancePx?: number
  snapshot?: {
    file?: string
    entry?: string
    allowChanges?: string[]
  }
  sheets?: {
    columns?: number
    rows?: number
    perSheet?: number
    thumbWidth?: number
    format?: 'jpeg' | 'png'
    quality?: number
    outDir?: string
    groupByLocale?: boolean
  }
  edgePath?: string
  settleTimeoutMs?: number
  ssrSmoke?: boolean
}

export type ProbeMetricField = 'top' | 'bottom' | 'left' | 'width' | 'height' | 'right'

export interface ProbeSpacingConfig {
  selector: string
  axis?: 'vertical' | 'horizontal'
  label?: string
}

export interface ProbeConfig {
  name: string
  selector: string
  pages?: Array<number | string>
  fields?: ProbeMetricField[]
  spacing?: ProbeSpacingConfig | ProbeSpacingConfig[]
}

export interface PageCheckResult {
  pageId: string
  slideId: string
  pageIndex: number
  locale: string
  phase: string
  ok: boolean
  issueCount: number
  warningCount?: number
  screenshot?: string
  settleMs?: number
  checks?: Record<string, unknown>
}

export interface QaReportCoverage {
  slideCount?: number
  targetSlides?: number[]
  testedByLocale?: Record<string, number[]>
  skippedByLocale?: Record<string, number[]>
  reducedMotionSkipped?: boolean
  reducedMotionSkipReason?: string
  reducedMotionTestedByLocale?: Record<string, number[]>
  reducedMotionSkippedByLocale?: Record<string, number[]>
}

export interface QaReport {
  ok: boolean
  command: string
  runId: string
  startedAt: string
  finishedAt: string
  durationMs: number
  args: Record<string, unknown>
  options?: Record<string, unknown>
  baseUrl?: string
  serverUrl?: string
  serverPort?: number
  htmlPath?: string
  locales: string[]
  summary: {
    errors: number
    warnings: number
    infos: number
    pagesChecked: number
    checksRun: number
  }
  issues: QaIssue[]
  pages: PageCheckResult[]
  coverage?: QaReportCoverage
  details?: Record<string, unknown>
}

export interface CommandResult {
  exitCode: number
  report: QaReport
  reportPath: string
}

