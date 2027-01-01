import type { QaReporter } from './reporter.ts'
import type { QaConfig } from './types.ts'

export interface RuntimeExpectationMismatch {
  rule: 'slide-count-mismatch' | 'deck-id-mismatch'
  message: string
  details: Record<string, unknown>
}

export function findRuntimeExpectationMismatches(
  config: Pick<QaConfig, 'expectedSlides' | 'expectedDeckId'>,
  runtime: { slideCount?: number; deckId?: string | null },
): RuntimeExpectationMismatch[] {
  const mismatches: RuntimeExpectationMismatch[] = []
  if (config.expectedSlides !== undefined && runtime.slideCount !== config.expectedSlides) {
    mismatches.push({
      rule: 'slide-count-mismatch',
      message: `运行时课件页数与配置 expectedSlides 不一致：期望 ${config.expectedSlides} 页，实际 ${String(runtime.slideCount)} 页。`,
      details: { expected: config.expectedSlides, actual: runtime.slideCount ?? null, expectedSlides: config.expectedSlides },
    })
  }
  if (config.expectedDeckId !== undefined && runtime.deckId !== config.expectedDeckId) {
    mismatches.push({
      rule: 'deck-id-mismatch',
      message: `运行时课件 deck.id 与配置 expectedDeckId 不一致：期望 "${config.expectedDeckId}"，实际 "${runtime.deckId ?? ''}"${runtime.deckId == null ? '（外壳未提供 data-deck-id）' : ''}。`,
      details: { expected: config.expectedDeckId, actual: runtime.deckId ?? null, expectedDeckId: config.expectedDeckId },
    })
  }
  return mismatches
}

export function reportRuntimeExpectationMismatches(
  reporter: QaReporter,
  config: QaConfig,
  runtime: { slideCount?: number; deckId?: string | null },
  phase: string,
): boolean {
  const mismatches = findRuntimeExpectationMismatches(config, runtime)
  for (const mismatch of mismatches) {
    reporter.addIssue({
      severity: 'error',
      rule: mismatch.rule,
      phase,
      message: mismatch.message,
      details: mismatch.details,
    }, { bypassRules: true })
  }
  return mismatches.length > 0
}
