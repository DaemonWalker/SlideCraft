import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { strictRules, runContentCommand, runVisualCommand, runSmokeCommand, runOfflineCommand, runSheetsCommand, runProbesCommand, runSnapshotCommand, runVerifySnapshotCommand } from '../src/index.ts'
import { KNOWN_RULE_NAMES, validateQaConfig, QaConfigError } from '../src/config.ts'
import { QaReporter } from '../src/reporter.ts'
import { runCli } from '../src/cli.ts'
import { readDeckRuntimeInfo } from '../src/deck-info.ts'
import { findRuntimeExpectationMismatches } from '../src/runtime-expectations.ts'
import { isTypographyEnabled } from '../src/typography.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-pr3-config-'))

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

let seq = 0
const nextDir = (name) => path.join(tmpRoot, `${name}-${++seq}`)

test('strictRules 根 barrel 导出与 reporter 严重度优先级：rules > preset > 子配置 severity > 默认', () => {
  assert.deepEqual({ ...strictRules }, {
    'console-error': 'error',
    'dom-overflow': 'error',
    'settle-timeout': 'error',
    'slidecraft-warning': 'error',
    'message-key-invalid': 'error',
    'text-clipped': 'error',
    'svg-text-overlap': 'error',
  })

  const plain = new QaReporter({ command: 'visual', outDir: nextDir('plain'), config: {} })
  assert.equal(plain.resolveSeverity('console-error', 'warning'), 'warning')
  assert.equal(plain.resolveSeverity('dom-overflow', 'error'), 'error')
  assert.equal(plain.resolveSeverity('dom-overflow', 'warning'), 'warning')
  assert.equal(plain.resolveSeverity('typography-font-size', 'error'), 'error')

  const strict = new QaReporter({
    command: 'visual',
    outDir: nextDir('strict'),
    config: {
      preset: 'strict',
      rules: { 'console-error': 'warning', 'settle-timeout': 'off' },
      typography: { enabled: false },
    },
  })
  assert.equal(strict.resolveSeverity('console-error', 'warning'), 'warning')
  assert.equal(strict.resolveSeverity('settle-timeout', 'warning'), null)
  assert.equal(strict.resolveSeverity('dom-overflow', 'info'), 'error')
  assert.equal(strict.resolveSeverity('slidecraft-warning', 'warning'), 'error')
  assert.equal(strict.resolveSeverity('message-key-invalid', 'warning'), 'error')
  assert.equal(strict.resolveSeverity('text-clipped', 'warning'), 'error')
  assert.equal(strict.resolveSeverity('svg-text-overlap', 'warning'), 'error')
  assert.equal(plain.resolveSeverity('text-clipped', 'warning'), 'warning')
  assert.equal(plain.resolveSeverity('svg-text-overlap', 'warning'), 'warning')
  assert.equal(strict.resolveSeverity('typography-font-size', 'error'), 'error')
  assert.equal(strict.addIssue({ rule: 'settle-timeout', phase: 'visual', message: 'x' }), null)
  assert.equal(isTypographyEnabled(strict.config.typography), false)
  assert.equal(isTypographyEnabled({}), false)

  const offFallback = new QaReporter({ command: 'visual', outDir: nextDir('off-fallback'), config: {} })
  assert.equal(offFallback.resolveSeverity('dom-overflow', 'off'), null)
  assert.equal(offFallback.addIssue({ rule: 'dom-overflow', phase: 'visual', message: 'x', severity: 'off' }), null)
})

test('validateQaConfig 校验 strict、外部真值、子配置字段与 sheets 数值域', () => {
  const valid = {
    preset: 'strict',
    expectedSlides: 9,
    expectedDeckId: 'my-deck',
    requireNotes: true,
    interactionStates: true,
    rules: { 'message-key-invalid': 'error', 'i18n-key-missing': 'off' },
    reducedMotion: { enabled: true, severity: 'warning', excludeSelectors: ['.a'], excludeSlides: ['1', 'intro'] },
    domOverflow: { enabled: false, severity: 'off', excludeSelectors: ['.b'] },
    typography: { enabled: true, preset: 'engineering-blueprint', minFontSize: 20, exceptions: ['.cap'], allowedFontWeights: [400, 700], excludeSlides: ['2'], scopeSelector: '[data-slidecraft-canvas]' },
    sheets: { format: 'png', columns: 4, rows: 2, perSheet: 8, thumbWidth: 640, quality: 80, groupByLocale: false, outDir: 'sheets' },
  }
  assert.equal(validateQaConfig(valid), valid)

  const badCases = [
    { preset: 'loose' },
    { preset: true },
    { expectedSlides: 0 },
    { expectedSlides: 1.5 },
    { expectedSlides: '9' },
    { expectedDeckId: '' },
    { expectedDeckId: '   ' },
    { expectedDeckId: 123 },
    { requireNotes: 'true' },
    { interactionStates: 'true' },
    { interactionStates: 1 },
    { rules: { 'console-error': 'ban' } },
    { rules: { 'console-error': 1 } },
    { reducedMotion: null },
    { reducedMotion: [] },
    { reducedMotion: { enabled: 'true' } },
    { reducedMotion: { severity: 'fatal' } },
    { reducedMotion: { excludeSelectors: [1] } },
    { reducedMotion: { excludeSlides: [1] } },
    { domOverflow: 'x' },
    { domOverflow: [] },
    { domOverflow: { enabled: 1 } },
    { domOverflow: { severity: 'ban' } },
    { domOverflow: { excludeSelectors: 'a' } },
    { typography: null },
    { typography: { enabled: 1 } },
    { typography: { preset: 'other' } },
    { typography: { minFontSize: 0 } },
    { typography: { minFontSize: Number.NaN } },
    { typography: { exceptions: 'a' } },
    { typography: { allowedFontWeights: ['400'] } },
    { sheets: { format: 'gif' } },
    { sheets: { columns: 0 } },
    { sheets: { columns: 9 } },
    { sheets: { rows: 9 } },
    { sheets: { columns: 4, rows: 2, perSheet: 9 } },
    { sheets: { columns: 1, rows: 1, perSheet: 2 } },
    { sheets: { perSheet: 7 } },
    { sheets: { thumbWidth: 100 } },
    { sheets: { quality: 0 } },
    { sheets: { quality: 101 } },
    { sheets: { groupByLocale: 'yes' } },
  ]
  for (const bad of badCases) {
    assert.throws(() => validateQaConfig(bad), (err) => err instanceof QaConfigError, `应拒绝 ${JSON.stringify(bad)}`)
  }
  for (const rule of ['slide-count-mismatch', 'deck-id-mismatch', 'content-notes-missing', 'i18n-key-missing', 'i18n-value-type-mismatch', 'message-key-invalid', 'message-value-invalid', 'text-clipped', 'svg-text-overlap']) {
    assert.ok(KNOWN_RULE_NAMES.has(rule), `KNOWN_RULE_NAMES 缺少 ${rule}`)
  }
})

test('CLI --columns/--rows/--per-sheet 越界 exit 2 并覆盖写入 cli-args-invalid 报告', async () => {
  const invalidArgs = [
    ['--columns', '0'],
    ['--columns', '9'],
    ['--rows', '9'],
    ['--per-sheet', '7'],
    ['--columns', '2', '--per-sheet', '5'],
    ['--per-sheet', '1.5'],
  ]
  for (let i = 0; i < invalidArgs.length; i += 1) {
    const outDir = nextDir(`cli-grid-${i}`)
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ ok: true, runId: 'stale-pass' }))
    const code = await runCli(['sheets', '--out-dir', outDir, ...invalidArgs[i]])
    assert.equal(code, 2, invalidArgs[i].join(' '))
    const report = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
    assert.equal(report.ok, false)
    assert.notEqual(report.runId, 'stale-pass')
    assert.equal(report.issues.length, 1)
    assert.equal(report.issues[0].rule, 'cli-args-invalid')
  }
})

test('所有程序化 run*Command 在统一 session 配置校验处报 qa-config-invalid 并返回 1，不抛异常', async () => {
  const badConfig = { rules: { 'qa-config-invalid': 'off', 'unknown-rule-name': 'error' }, domOverflow: [] }
  const runners = [
    ['content', runContentCommand],
    ['visual', runVisualCommand],
    ['smoke', runSmokeCommand],
    ['offline', runOfflineCommand],
    ['sheets', runSheetsCommand],
    ['probes', runProbesCommand],
    ['snapshot', runSnapshotCommand],
    ['verify-snapshot', runVerifySnapshotCommand],
  ]
  for (const [name, runCommand] of runners) {
    const outDir = nextDir(`cmd-invalid-${name}`)
    try {
      const result = await runCommand({ cwd: tmpRoot, outDir, config: badConfig })
      assert.equal(result.exitCode, 1, name)
      assert.equal(result.report.ok, false, name)
      assert.equal(result.report.serverPort, undefined, name)
      assert.equal(result.report.issues.length, 1, `${name}: ${JSON.stringify(result.report.issues)}`)
      assert.equal(result.report.issues[0].rule, 'qa-config-invalid', name)
      assert.equal(result.report.issues[0].severity, 'error', name)
      const disk = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
      assert.equal(disk.ok, false)
      assert.equal(disk.issues[0].rule, 'qa-config-invalid')
      if (name === 'visual') assert.equal(disk.coverage.reducedMotionSkipped, true)
    } finally {
      process.exitCode = 0
    }
  }

  const badSheetsOut = nextDir('sheets-bad-schema')
  const badSheets = await runSheetsCommand({ cwd: tmpRoot, outDir: badSheetsOut, config: { sheets: { perSheet: 99 } } })
  process.exitCode = 0
  assert.equal(badSheets.exitCode, 1)
  assert.deepEqual(badSheets.report.issues.map((i) => i.rule), ['qa-config-invalid'])
})

test('readDeckRuntimeInfo 读取 data-deck-id，外部真值 mismatch 纯函数输出 expected/actual', async () => {
  const prevDocument = globalThis.document
  globalThis.document = {
    querySelector: (selector) => selector === '.app-shell'
      ? { getAttribute: (name) => ({ 'data-slide-count': '12', 'data-locales': 'zh-CN,en', 'data-default-locale': 'zh-CN', 'data-deck-id': 'deck-from-dom' }[name] ?? null) }
      : null,
    documentElement: { lang: 'zh-CN' },
  }
  try {
    const page = { waitForSelector: async () => {}, waitForFunction: async () => {}, evaluate: async (fn) => fn() }
    const info = await readDeckRuntimeInfo(page)
    assert.deepEqual(info, { slideCount: 12, locales: ['zh-CN', 'en'], defaultLocale: 'zh-CN', deckId: 'deck-from-dom' })
    assert.deepEqual(findRuntimeExpectationMismatches({ expectedSlides: 12, expectedDeckId: 'deck-from-dom' }, info), [])
    const mismatches = findRuntimeExpectationMismatches({ expectedSlides: 13, expectedDeckId: 'other' }, info)
    assert.deepEqual(mismatches.map((m) => m.rule), ['slide-count-mismatch', 'deck-id-mismatch'])
    assert.deepEqual(mismatches[0].details, { expected: 13, actual: 12, expectedSlides: 13 })
  } finally {
    if (prevDocument === undefined) delete globalThis.document
    else globalThis.document = prevDocument
  }
})
