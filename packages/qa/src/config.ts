import fs from 'node:fs'
import path from 'node:path'
import type { QaConfig } from './types.ts'
import { importPeerModule } from './resolve-peer.ts'

export const DEFAULT_CONFIG_FILE = 'slidecraft.qa.config.ts'
export const SUPPORTED_QA_LOCALES = ['zh-CN', 'ja', 'en'] as const
const RULE_SETTINGS = ['error', 'warning', 'info', 'off']

export const KNOWN_RULE_NAMES: ReadonlySet<string> = new Set([
  'attachment-download-failed',
  'attachment-limit-exceeded',
  'base-url-unreachable',
  'browser-launch-failed',
  'browser-not-found',
  'browser-path-invalid',
  'cleanup-failed',
  'cli-args-invalid',
  'console-error',
  'content-base-field-missing',
  'content-default-missing',
  'content-field-type',
  'content-invalid',
  'content-locale-invalid',
  'content-notes-missing',
  'deck-export-missing',
  'deck-id-mismatch',
  'deck-invalid',
  'deck-title-missing',
  'diagram-invalid-reference',
  'diagram-items-limit',
  'diagram-items-truncated',
  'dom-overflow',
  'duplicate-locale',
  'duplicate-slide-id',
  'image-load-failed',
  'i18n-key-missing',
  'i18n-value-type-mismatch',
  'image-preview-skipped',
  'interrupted',
  'invalid-component',
  'invalid-deck-id',
  'invalid-default-locale',
  'invalid-density',
  'invalid-locales',
  'invalid-slide-id',
  'invalid-theme',
  'invalid-tone',
  'locale-switch-failed',
  'locales-missing-default',
  'message-key-invalid',
  'message-value-invalid',
  'messages-field-type',
  'messages-invalid',
  'messages-locale-invalid',
  'module-load-failed',
  'navigation-failed',
  'offline-external-request',
  'offline-hash-deeplink',
  'page-error',
  'page-evaluation-failed',
  'patrol-incomplete',
  'probe-baseline-empty-measurement',
  'probe-baseline-file-missing',
  'probe-baseline-mismatch',
  'probe-baseline-missing-entry',
  'probe-baseline-updated',
  'probe-baseline-write-refused',
  'probe-empty-measurement',
  'probe-evaluation-skipped',
  'probe-pages-out-of-range',
  'probe-pages-unmatched',
  'probe-selector-changed',
  'probe-selector-invalid',
  'probe-selector-not-found',
  'probe-skipped-by-scope',
  'probe-spacing-selector-not-found',
  'probes-config-invalid',
  'qa-config-invalid',
  'qa-exception',
  'qa-peer-missing',
  'reduced-motion-hidden-text',
  'reduced-motion-overflow',
  'sheets-config-invalid',
  'sheets-generated',
  'sheets-no-screenshots',
  'sheets-source-dir-missing',
  'sheets-source-visual-failed',
  'settle-timeout',
  'slide-count-mismatch',
  'slide-invalid',
  'slide-overflow',
  'slide-render-failed',
  'slide-self-reference',
  'slidecraft-overflow-warning',
  'slidecraft-warning',
  'slides-empty',
  'smoke-check-failed',
  'snapshot-allowed-change',
  'snapshot-component-changed',
  'snapshot-content-changed',
  'snapshot-entry-ambiguous',
  'snapshot-file-invalid',
  'snapshot-file-missing',
  'snapshot-messages-changed',
  'snapshot-meta-changed',
  'snapshot-slide-order-changed',
  'snapshot-written',
  'target-locales-invalid',
  'target-slides-invalid',
  'text-clipped',
  'svg-text-overlap',
  'typography-font-size',
  'typography-font-weight',
  'vite-root-invalid',
])

const levenshteinDistance = (a: string, b: string): number => {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  const curr = new Array<number>(b.length + 1).fill(0)
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j]
  }
  return prev[b.length]
}

export function closestKnownRuleName(name: string): { name: string; distance: number } | undefined {
  let best: { name: string; distance: number } | undefined
  for (const candidate of KNOWN_RULE_NAMES) {
    const distance = levenshteinDistance(name, candidate)
    if (!best || distance < best.distance || (distance === best.distance && candidate < best.name)) {
      best = { name: candidate, distance }
    }
  }
  return best
}

export class QaConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QaConfigError'
  }
}

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const assertPlainRecordField = (value: unknown, field: string): Record<string, unknown> => {
  if (!isPlainRecord(value)) throw new QaConfigError(`${field} 若提供必须是普通对象（非 null、非数组）。`)
  return value
}

const assertBooleanField = (value: unknown, field: string) => {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new QaConfigError(`${field} 若提供必须是 boolean，收到：${JSON.stringify(value)}。`)
  }
}

const assertStringArrayField = (value: unknown, field: string) => {
  if (value !== undefined && (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))) {
    throw new QaConfigError(`${field} 若提供必须是字符串数组。`)
  }
}

const assertRuleSettingField = (value: unknown, field: string) => {
  if (value !== undefined && (typeof value !== 'string' || !RULE_SETTINGS.includes(value))) {
    throw new QaConfigError(`${field} 若提供必须是合法 RuleSetting（error/warning/info/off），收到：${JSON.stringify(value)}。`)
  }
}

export function validateQaConfig(config: unknown): QaConfig {
  if (!isPlainRecord(config)) {
    throw new QaConfigError('config 根节点必须是普通对象（非 null、非数组）。')
  }
  if (config.preset !== undefined && config.preset !== 'strict') {
    throw new QaConfigError(`config.preset 若提供只能是 'strict'，收到：${JSON.stringify(config.preset)}。`)
  }
  if (config.expectedSlides !== undefined && (!Number.isInteger(config.expectedSlides) || (config.expectedSlides as number) < 1)) {
    throw new QaConfigError(`config.expectedSlides 若提供必须是正整数，收到：${JSON.stringify(config.expectedSlides)}。`)
  }
  if (config.expectedDeckId !== undefined && (typeof config.expectedDeckId !== 'string' || config.expectedDeckId.trim().length === 0)) {
    throw new QaConfigError(`config.expectedDeckId 若提供必须是 trim 后非空的字符串，收到：${JSON.stringify(config.expectedDeckId)}。`)
  }
  assertBooleanField(config.requireNotes, 'config.requireNotes')
  assertBooleanField(config.interactionStates, 'config.interactionStates')
  if (config.locales !== undefined) {
    if (!Array.isArray(config.locales) || config.locales.length === 0) {
      throw new QaConfigError('config.locales 若提供必须是非空语言数组（可选 zh-CN、ja、en）。')
    }
    const seen = new Set<string>()
    for (let i = 0; i < config.locales.length; i += 1) {
      const item = config.locales[i]
      if (typeof item !== 'string' || !(SUPPORTED_QA_LOCALES as readonly string[]).includes(item)) {
        throw new QaConfigError(`config.locales[${i}] 值不合法：${JSON.stringify(item)}（仅支持 zh-CN、ja、en）。`)
      }
      if (seen.has(item)) {
        throw new QaConfigError(`config.locales[${i}] 重复语言：${item}。`)
      }
      seen.add(item)
    }
  }
  if (config.rules !== undefined) {
    if (!isPlainRecord(config.rules)) {
      throw new QaConfigError('config.rules 若提供必须是对象（rule -> error/warning/info/off）。')
    }
    for (const [key, value] of Object.entries(config.rules)) {
      if (!KNOWN_RULE_NAMES.has(key)) {
        const closest = closestKnownRuleName(key)
        throw new QaConfigError(
          `config.rules.${key} 是未知规则名（不在 KNOWN_RULE_NAMES 中）${closest ? `；你是否想配置 "${closest.name}"？（编辑距离 ${closest.distance}）` : ''}。请检查拼写或查阅 packages/qa/README.md 规则列表。`,
        )
      }
      if (typeof value !== 'string' || !RULE_SETTINGS.includes(value)) {
        throw new QaConfigError(`config.rules.${key} 取值不合法：${JSON.stringify(value)}（仅支持 error、warning、info、off）。`)
      }
    }
  }
  if (config.settleTimeoutMs !== undefined) {
    if (typeof config.settleTimeoutMs !== 'number' || !Number.isFinite(config.settleTimeoutMs) || config.settleTimeoutMs <= 0) {
      throw new QaConfigError(`config.settleTimeoutMs 必须是 > 0 的有限数字，收到：${JSON.stringify(config.settleTimeoutMs)}。`)
    }
  }
  for (const key of ['typography', 'sheets', 'snapshot', 'reducedMotion', 'domOverflow'] as const) {
    if (config[key] !== undefined) assertPlainRecordField(config[key], `config.${key}`)
  }
  if (config.reducedMotion !== undefined) {
    const rm = config.reducedMotion as Record<string, unknown>
    assertBooleanField(rm.enabled, 'config.reducedMotion.enabled')
    assertRuleSettingField(rm.severity, 'config.reducedMotion.severity')
    assertStringArrayField(rm.excludeSelectors, 'config.reducedMotion.excludeSelectors')
    assertStringArrayField(rm.excludeSlides, 'config.reducedMotion.excludeSlides')
  }
  if (config.domOverflow !== undefined) {
    const dom = config.domOverflow as Record<string, unknown>
    assertBooleanField(dom.enabled, 'config.domOverflow.enabled')
    assertRuleSettingField(dom.severity, 'config.domOverflow.severity')
    assertStringArrayField(dom.excludeSelectors, 'config.domOverflow.excludeSelectors')
    assertStringArrayField(dom.excludeSlides, 'config.domOverflow.excludeSlides')
  }
  if (config.typography !== undefined) {
    const typography = config.typography as Record<string, unknown>
    assertBooleanField(typography.enabled, 'config.typography.enabled')
    if (typography.preset !== undefined && typography.preset !== 'engineering-blueprint') {
      throw new QaConfigError(`config.typography.preset 若提供只能是 'engineering-blueprint'，收到：${JSON.stringify(typography.preset)}。`)
    }
    if (typography.minFontSize !== undefined && (typeof typography.minFontSize !== 'number' || !Number.isFinite(typography.minFontSize) || typography.minFontSize <= 0)) {
      throw new QaConfigError(`config.typography.minFontSize 若提供必须是正数，收到：${JSON.stringify(typography.minFontSize)}。`)
    }
    if (typography.exceptionMinFontSize !== undefined && (typeof typography.exceptionMinFontSize !== 'number' || !Number.isFinite(typography.exceptionMinFontSize) || typography.exceptionMinFontSize <= 0)) {
      throw new QaConfigError(`config.typography.exceptionMinFontSize 若提供必须是正数，收到：${JSON.stringify(typography.exceptionMinFontSize)}。`)
    }
    if (typography.allowedFontWeights !== undefined && (!Array.isArray(typography.allowedFontWeights) || typography.allowedFontWeights.some((w) => typeof w !== 'number' || !Number.isFinite(w)))) {
      throw new QaConfigError('config.typography.allowedFontWeights 若提供必须是数字数组。')
    }
    assertStringArrayField(typography.exceptions, 'config.typography.exceptions')
    assertStringArrayField(typography.excludeSlides, 'config.typography.excludeSlides')
    if (typography.severity !== undefined && (typeof typography.severity !== 'string' || !['error', 'warning', 'info'].includes(typography.severity))) {
      throw new QaConfigError(`config.typography.severity 若提供必须是 error/warning/info，收到：${JSON.stringify(typography.severity)}。`)
    }
    if (typography.scopeSelector !== undefined && typeof typography.scopeSelector !== 'string') {
      throw new QaConfigError('config.typography.scopeSelector 若提供必须是字符串。')
    }
  }
  if (config.sheets !== undefined) {
    const sheets = config.sheets as Record<string, unknown>
    if (sheets.format !== undefined && sheets.format !== 'jpeg' && sheets.format !== 'png') {
      throw new QaConfigError(`config.sheets.format 若提供只能是 'jpeg' 或 'png'，收到：${JSON.stringify(sheets.format)}。`)
    }
    for (const field of ['columns', 'rows'] as const) {
      const value = sheets[field]
      if (value !== undefined && (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 8)) {
        throw new QaConfigError(`config.sheets.${field} 若提供必须是 1..8 的整数，收到：${JSON.stringify(value)}。`)
      }
    }
    const effectiveColumns = (sheets.columns as number | undefined) ?? 3
    const effectiveRows = (sheets.rows as number | undefined) ?? 2
    if (sheets.perSheet !== undefined && (typeof sheets.perSheet !== 'number' || !Number.isInteger(sheets.perSheet) || sheets.perSheet < 1 || sheets.perSheet > effectiveColumns * effectiveRows)) {
      throw new QaConfigError(`config.sheets.perSheet 若提供必须是 1..${effectiveColumns * effectiveRows} 的整数（不超过 columns×rows），收到：${JSON.stringify(sheets.perSheet)}。`)
    }
    if (sheets.thumbWidth !== undefined && (typeof sheets.thumbWidth !== 'number' || !Number.isInteger(sheets.thumbWidth) || sheets.thumbWidth < 160 || sheets.thumbWidth > 1920)) {
      throw new QaConfigError(`config.sheets.thumbWidth 若提供必须是 160..1920 的整数，收到：${JSON.stringify(sheets.thumbWidth)}。`)
    }
    if (sheets.quality !== undefined && (typeof sheets.quality !== 'number' || !Number.isFinite(sheets.quality) || sheets.quality < 1 || sheets.quality > 100)) {
      throw new QaConfigError(`config.sheets.quality 若提供必须在 1..100 之间，收到：${JSON.stringify(sheets.quality)}。`)
    }
    assertBooleanField(sheets.groupByLocale, 'config.sheets.groupByLocale')
    if (sheets.outDir !== undefined && (typeof sheets.outDir !== 'string' || sheets.outDir.length === 0)) {
      throw new QaConfigError('config.sheets.outDir 若提供必须是非空字符串。')
    }
  }
  if (config.snapshot !== undefined) {
    const snapshot = config.snapshot as Record<string, unknown>
    if (snapshot.file !== undefined && typeof snapshot.file !== 'string') throw new QaConfigError('config.snapshot.file 若提供必须是字符串。')
    if (snapshot.entry !== undefined && typeof snapshot.entry !== 'string') throw new QaConfigError('config.snapshot.entry 若提供必须是字符串。')
    assertStringArrayField(snapshot.allowChanges, 'config.snapshot.allowChanges')
  }
  if (config.probes !== undefined && !Array.isArray(config.probes)) {
    throw new QaConfigError('config.probes 若提供必须是探针配置数组。')
  }
  if (config.ssrSmoke !== undefined && typeof config.ssrSmoke !== 'boolean') {
    throw new QaConfigError(`config.ssrSmoke 若提供必须是 boolean（true/false），收到：${JSON.stringify(config.ssrSmoke)}。`)
  }
  return config as QaConfig
}

export function findQaConfigFile(cwd: string, explicit?: string): string | undefined {
  if (explicit) return path.resolve(cwd, explicit)
  const candidate = path.join(cwd, DEFAULT_CONFIG_FILE)
  return fs.existsSync(candidate) ? candidate : undefined
}

export async function loadQaConfig(options: { cwd?: string; configFile?: string } = {}): Promise<{ config: QaConfig; path?: string }> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const file = findQaConfigFile(cwd, options.configFile)
  if (!file) return { config: {} }
  if (!fs.existsSync(file)) throw new Error(`找不到 QA 配置文件：${file}`)

  const { loadConfigFromFile } = await importPeerModule<typeof import('vite')>('vite', cwd)
  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, file, cwd)
  if (!loaded) throw new Error(`无法加载 QA 配置：${file}`)
  const config = validateQaConfig(loaded.config ?? {})
  return { config, path: file }
}
