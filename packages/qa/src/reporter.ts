import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { PageCheckResult, QaConfig, QaIssue, QaReport, QaReportCoverage, RuleSetting, Severity } from './types.ts'
import { strictRules } from './presets.ts'

export interface ReporterOptions {
  command: string
  outDir: string
  args?: Record<string, unknown>
  options?: Record<string, unknown>
  locales?: string[]
  config?: QaConfig
  writeCommandReport?: boolean
}

export interface IssueInput {
  severity?: RuleSetting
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

const SEVERITIES: Severity[] = ['error', 'warning', 'info']

async function writeFileAtomic(targetPath: string, content: string): Promise<void> {
  const tmpPath = `${targetPath}.${process.pid}.tmp`
  try {
    await fs.writeFile(tmpPath, content, 'utf8')
    await fs.rename(tmpPath, targetPath)
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined)
    throw error
  }
}

export class QaReporter {
  command: string
  outDir: string
  config: QaConfig
  startedAtMs: number
  runId: string
  phase: string
  issues: QaIssue[] = []
  pages: PageCheckResult[] = []
  coverage?: QaReportCoverage
  locales: string[]
  writeCommandReport: boolean
  meta: Pick<QaReport, 'baseUrl' | 'serverUrl' | 'serverPort' | 'htmlPath' | 'details'> & Record<string, unknown>
  private writePromise: Promise<string> | null = null
  private interrupted = false

  constructor(opts: ReporterOptions) {
    this.command = opts.command
    this.outDir = path.resolve(opts.outDir)
    this.config = opts.config ?? {}
    this.startedAtMs = Date.now()
    this.runId = randomUUID()
    this.phase = opts.command
    this.locales = opts.locales ?? []
    this.writeCommandReport = opts.writeCommandReport !== false
    this.meta = {}
    this.args = opts.args ?? {}
    this.options = opts.options ?? {}
  }

  args: Record<string, unknown>
  options: Record<string, unknown>

  setMeta(patch: Partial<QaReporter['meta']>) {
    Object.assign(this.meta, patch)
  }

  resolveSeverity(rule: string, fallback: RuleSetting = 'error'): Severity | null {
    const setting: RuleSetting | undefined = this.config.rules?.[rule]
    if (setting === 'off') return null
    if (setting && SEVERITIES.includes(setting as Severity)) return setting as Severity
    if (this.config.preset === 'strict' && Object.hasOwn(strictRules, rule)) {
      const presetSetting = strictRules[rule as keyof typeof strictRules] as RuleSetting
      if (presetSetting === 'off') return null
      return presetSetting
    }
    if (fallback === 'off') return null
    return fallback
  }

  // bypassRules 用于配置错误、前置失败、清理失败与中断等不可被 rules.off 屏蔽的诊断；此时保留 input.severity（默认 error）。
  addIssue(input: IssueInput, options?: { bypassRules?: boolean }): QaIssue | null {
    const severity = options?.bypassRules
      ? (input.severity && input.severity !== 'off' ? input.severity : 'error')
      : this.resolveSeverity(input.rule, input.severity ?? 'error')
    if (!severity) return null
    const pageId = input.pageId ?? input.slideId
    const slideId = input.slideId ?? input.pageId
    const issue: QaIssue = {
      severity,
      rule: input.rule,
      phase: input.phase,
      message: input.message,
      locale: input.locale ?? '-',
    }
    if (pageId !== undefined) {
      issue.pageId = pageId
      issue.slideId = slideId
    }
    if (input.pageIndex !== undefined) issue.pageIndex = input.pageIndex
    if (input.screenshot) issue.screenshot = input.screenshot
    if (input.file) issue.file = input.file
    if (input.selector) issue.selector = input.selector
    if (input.path) issue.path = input.path
    if (input.suggestion) issue.suggestion = input.suggestion
    if (input.details) issue.details = input.details
    this.issues.push(issue)
    return issue
  }

  addPage(page: PageCheckResult) {
    this.pages.push(page)
  }

  markInterrupted() {
    this.interrupted = true
  }

  buildReport(): QaReport {
    const finishedAtMs = Date.now()
    const errors = this.issues.filter((i) => i.severity === 'error').length
    const warnings = this.issues.filter((i) => i.severity === 'warning').length
    const infos = this.issues.filter((i) => i.severity === 'info').length
    const report: QaReport = {
      ok: errors === 0 && !this.interrupted,
      command: this.command,
      runId: this.runId,
      startedAt: new Date(this.startedAtMs).toISOString(),
      finishedAt: new Date(finishedAtMs).toISOString(),
      durationMs: finishedAtMs - this.startedAtMs,
      args: this.args,
      options: this.options,
      locales: this.locales,
      summary: {
        errors,
        warnings,
        infos,
        pagesChecked: this.pages.filter((p) => p.phase !== 'reduced-motion' && p.phase !== 'typography' && p.phase !== 'sheets').length,
        checksRun: this.pages.length,
      },
      issues: this.issues,
      pages: this.pages,
      ...this.meta,
    }
    if (this.coverage) {
      report.coverage = {
        ...this.coverage,
        ...(this.coverage.targetSlides ? { targetSlides: [...this.coverage.targetSlides] } : {}),
        ...(this.coverage.testedByLocale ? { testedByLocale: { ...this.coverage.testedByLocale } } : {}),
        ...(this.coverage.skippedByLocale ? { skippedByLocale: { ...this.coverage.skippedByLocale } } : {}),
      }
    }
    return report
  }

  async write(report?: QaReport): Promise<string> {
    if (this.writePromise) return this.writePromise
    this.writePromise = (async () => {
      const reportToWrite = report ?? this.buildReport()
      await fs.mkdir(this.outDir, { recursive: true })
      const reportPath = path.join(this.outDir, 'report.json')
      if (this.writeCommandReport) {
        const commandReportPath = path.join(this.outDir, `${this.command}-report.json`)
        try {
          await writeFileAtomic(commandReportPath, JSON.stringify(reportToWrite, null, 2))
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          reportToWrite.details = { ...(reportToWrite.details ?? {}), commandReportWriteError: reason }
          console.warn(`[slidecraft-qa] 写入 ${commandReportPath} 失败（不影响 report.json 落盘）：${reason}`)
        }
      }
      await writeFileAtomic(reportPath, JSON.stringify(reportToWrite, null, 2))
      return reportPath
    })()
    try {
      return await this.writePromise
    } finally {
      this.writePromise = null
    }
  }

  printSummary(reportPath: string, report?: QaReport) {
    const summaryReport = report ?? this.buildReport()
    const status = summaryReport.ok ? 'PASS' : 'FAIL'
    const lines = [
      `[slidecraft-qa] ${status} ${this.command} (${(summaryReport.durationMs / 1000).toFixed(1)}s, pages=${summaryReport.summary.pagesChecked}, locales=${this.locales.join(',') || '-'})`,
      `errors=${summaryReport.summary.errors} warnings=${summaryReport.summary.warnings} infos=${summaryReport.summary.infos}`,
    ]
    if (summaryReport.serverPort) lines.push(`server=http://127.0.0.1:${summaryReport.serverPort} (closed after run)`)
    const topErrors = summaryReport.issues.filter((i) => i.severity === 'error').slice(0, 5)
    for (const issue of topErrors) {
      const where = [issue.pageId ?? issue.slideId, issue.locale].filter((v) => v && v !== '-').join('/')
      lines.push(`  [${issue.rule}]${where ? ` (${where})` : ''} ${issue.message.slice(0, 180)}`)
    }
    lines.push(`report=${reportPath}`)
    console.log(lines.join('\n'))
  }
}
