import fsSync from 'node:fs'
import type { QaReporter } from '../reporter.ts'
import type { ProbeMeasurementRecord } from './measure.ts'
import {
  canWriteProbeBaseline,
  compareProbeMeasurementsToBaseline,
  mergePartialBaselineEntries,
  probeMeasurementErrorIssue,
  recordsToBaselineEntries,
  type ProbeBaselineFile,
  type ProbeIssueDescriptor,
} from './baseline.ts'
import { readBaselineFile, writeBaselineFileAtomic } from './baseline-io.ts'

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

export async function evaluateProbesAndBaseline(options: ProbeEvaluationOptions): Promise<{ mismatchCount: number; baselineUpdated: boolean }> {
  const { reporter, measured, baselineFile, tolerancePx, updateBaseline } = options
  const emit = (descriptor: ProbeIssueDescriptor | null) => {
    if (descriptor) reporter.addIssue(descriptor.issue, descriptor.options)
  }

  if (updateBaseline) {
    for (const record of measured) emit(probeMeasurementErrorIssue(record))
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

    let mergedEntries = recordsToBaselineEntries(measured)
    if (options.partialScope && fsSync.existsSync(baselineFile)) {
      try {
        const existing = await readBaselineFile(baselineFile)
        mergedEntries = mergePartialBaselineEntries(
          existing.entries,
          mergedEntries,
          options.targetLocales,
          options.targetSlideNumbers,
        )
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

  const comparison = compareProbeMeasurementsToBaseline(baseline, measured, tolerancePx)
  for (const descriptor of comparison.issues) emit(descriptor)

  reporter.setMeta({
    details: {
      ...(reporter.meta.details ?? {}),
      probes: {
        baselineFile,
        updateBaseline: false,
        baselineUpdated: false,
        tolerancePx,
        measuredCount: measured.length,
        comparedCount: comparison.comparedCount,
        mismatchCount: comparison.mismatchCount,
        probeCount: options.probeCount,
      },
    },
  })
  return { mismatchCount: comparison.mismatchCount, baselineUpdated: false }
}
