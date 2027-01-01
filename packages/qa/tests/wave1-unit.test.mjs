import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { validateQaConfig, QaConfigError, loadQaConfig } from '../src/config.ts'
import { QaReporter } from '../src/reporter.ts'
import {
  resolveTargetSlides,
  resolveTargetSlidesStrict,
  resolveTargetLocalesStrict,
} from '../src/deck-info.ts'
import { attachSignalCollectors } from '../src/page-signals.ts'
import { canWriteProbeBaseline, evaluateProbesAndBaseline } from '../src/probes.ts'
import { validateSheetsOptions } from '../src/commands/sheets.ts'
import { runCli, validateSlidesListSyntax } from '../src/cli.ts'
import { runVisualCommand } from '../src/commands/visual.ts'
import { runSession } from '../src/lifecycle.ts'
import { QaSetupError } from '../src/browser.ts'
import { resolveViteConfigFile, resolveViteRoot, startQaServer } from '../src/server.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-wave1-unit-'))

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

const mkSubDir = (name) => {
  const dir = path.join(tmpRoot, `${name}-${Math.random().toString(36).slice(2, 8)}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

test('validateQaConfig 拒绝非法根/locales/rules/settleTimeoutMs/子配置并给出字段路径', () => {
  assert.deepEqual(validateQaConfig({}), {})
  const valid = validateQaConfig({
    locales: ['zh-CN', 'en'],
    rules: { 'dom-overflow': 'off', 'console-error': 'warning' },
    settleTimeoutMs: 1200,
    probes: [{ name: 'p', selector: '.a' }],
    typography: { enabled: false },
    sheets: { columns: 3 },
    snapshot: { allowChanges: ['content.*'] },
  })
  assert.deepEqual(valid.locales, ['zh-CN', 'en'])

  for (const badRoot of [null, [], 'x', 1]) {
    assert.throws(() => validateQaConfig(badRoot), (err) => err instanceof QaConfigError && /config/.test(err.message))
  }
  const badCases = [
    [{ locales: 'zh-CN' }, 'config.locales'],
    [{ locales: [] }, 'config.locales'],
    [{ locales: ['fr'] }, 'config.locales'],
    [{ locales: ['zh-CN', 'zh-CN'] }, 'config.locales'],
    [{ rules: [] }, 'config.rules'],
    [{ rules: { 'dom-overflow': 'ban' } }, 'config.rules.dom-overflow'],
    [{ settleTimeoutMs: 0 }, 'config.settleTimeoutMs'],
    [{ settleTimeoutMs: -5 }, 'config.settleTimeoutMs'],
    [{ settleTimeoutMs: Number.NaN }, 'config.settleTimeoutMs'],
    [{ settleTimeoutMs: Number.POSITIVE_INFINITY }, 'config.settleTimeoutMs'],
    [{ typography: [] }, 'config.typography'],
    [{ snapshot: 'x' }, 'config.snapshot'],
    [{ sheets: null }, 'config.sheets'],
    [{ probes: {} }, 'config.probes'],
  ]
  for (const [value, fieldPath] of badCases) {
    assert.throws(
      () => validateQaConfig(value),
      (err) => err instanceof QaConfigError && err.message.includes(fieldPath),
      `应拒绝 ${JSON.stringify(value)} 且消息包含 ${fieldPath}`,
    )
  }
})

test('loadQaConfig 对磁盘配置执行 schema 校验', async () => {
  const dir = mkSubDir('config-load')
  const badFile = path.join(dir, 'bad.config.mjs')
  fs.writeFileSync(badFile, `export default { locales: ['fr'] }\n`, 'utf8')
  await assert.rejects(loadQaConfig({ cwd: dir, configFile: badFile }), /config\.locales/)

  const okFile = path.join(dir, 'ok.config.mjs')
  fs.writeFileSync(okFile, `export default { locales: ['ja'], snapshot: { allowChanges: ['deck.id'] } }\n`, 'utf8')
  const loaded = await loadQaConfig({ cwd: dir, configFile: okFile })
  assert.deepEqual(loaded.config.locales, ['ja'])
  assert.deepEqual(loaded.config.snapshot.allowChanges, ['deck.id'])
})

test('QaReporter bypassRules 与 markInterrupted 语义', () => {
  const outDir = mkSubDir('reporter')
  const reporter = new QaReporter({
    command: 'visual',
    outDir,
    config: { rules: { 'blocked-rule': 'off', 'warn-rule': 'error' } },
  })
  assert.equal(reporter.addIssue({ rule: 'blocked-rule', phase: 'visual', message: 'normal off' }), null)
  const bypassed = reporter.addIssue(
    { rule: 'blocked-rule', phase: 'visual', message: 'forced' },
    { bypassRules: true },
  )
  assert.equal(bypassed?.severity, 'error')
  const preservedWarning = reporter.addIssue(
    { rule: 'warn-rule', severity: 'warning', phase: 'visual', message: 'keep warning' },
    { bypassRules: true },
  )
  assert.equal(preservedWarning?.severity, 'warning')
  assert.equal(reporter.addIssue({ rule: 'warn-rule', severity: 'info', phase: 'visual', message: 'downgraded' })?.severity, 'error')

  const clean = new QaReporter({ command: 'visual', outDir })
  assert.equal(clean.buildReport().ok, true)
  clean.markInterrupted()
  const interruptedReport = clean.buildReport()
  assert.equal(interruptedReport.ok, false)
  assert.equal('interrupted' in interruptedReport, false)
})

test('resolveTargetSlidesStrict 与原 resolveTargetSlides 行为边界', () => {
  assert.deepEqual(resolveTargetSlidesStrict(4), [1, 2, 3, 4])
  assert.deepEqual(resolveTargetSlidesStrict(4, '2,3'), [2, 3])
  assert.deepEqual(resolveTargetSlidesStrict(4, '1-2'), [1, 2])
  assert.deepEqual(resolveTargetSlidesStrict(4, ['4', '2']), [2, 4])
  for (const bad of ['99', '0', '3-1', 'abc', '', '1,,2', '1-', []]) {
    assert.throws(() => resolveTargetSlidesStrict(4, bad), /slide|页码|--slides/i)
  }
  assert.deepEqual(resolveTargetSlides(4, '99'), [])
  assert.deepEqual(resolveTargetSlides(4), [1, 2, 3, 4])

  assert.deepEqual(resolveTargetLocalesStrict('zh-CN', undefined, ['en']), ['zh-CN'])
  assert.deepEqual(resolveTargetLocalesStrict('ja', undefined, ['zh-CN']), ['ja'])
  assert.deepEqual(resolveTargetLocalesStrict(undefined, ['en'], ['zh-CN']), ['en'])
  assert.throws(() => resolveTargetLocalesStrict([], undefined, ['zh-CN']), /locales/)
  assert.throws(() => resolveTargetLocalesStrict('zh-CN,fr', undefined, ['zh-CN']), /locales/)
  assert.throws(() => resolveTargetLocalesStrict('', undefined, ['zh-CN']), /locales/)
})

test('validateSheetsOptions 与 CLI --slides / 数值预检纯函数', () => {
  assert.equal(validateSheetsOptions({ columns: 3, rows: 2, perSheet: 6, thumbWidth: 640, format: 'jpeg', quality: 82 }), undefined)
  assert.match(validateSheetsOptions({ columns: 0, rows: 2, perSheet: 2, thumbWidth: 640, format: 'jpeg', quality: 82 }) ?? '', /columns/)
  assert.match(validateSheetsOptions({ columns: 2, rows: 2, perSheet: 5, thumbWidth: 640, format: 'jpeg', quality: 82 }) ?? '', /perSheet/)
  assert.match(validateSheetsOptions({ columns: 3, rows: 2, perSheet: 6, thumbWidth: 640, format: 'png', quality: 101 }) ?? '', /quality/)
  assert.match(validateSheetsOptions({ columns: 3, rows: 2, perSheet: 6, thumbWidth: 640, format: 'webp', quality: 80 }) ?? '', /format/)
  assert.match(validateSheetsOptions({ columns: 3, rows: 2, perSheet: 6, thumbWidth: 100, format: 'png', quality: 80 }) ?? '', /thumbWidth/)

  for (const ok of ['1', '1-2', '2,3', ' 1 , 2-3 ']) assert.equal(validateSlidesListSyntax(ok), undefined, ok)
  for (const bad of ['abc', '3-1', '0', '-3', '1-', '1,,2', '1,', ',1', '', '  ']) {
    assert.notEqual(validateSlidesListSyntax(bad), undefined, `应拒绝 ${JSON.stringify(bad)}`)
  }
})

test('runCli 白名单与参数预检在启动 session 前返回退出码 2，并写本轮失败报告覆盖同名报告', async () => {
  const cases = [
    ['smoke', '--slides', '1'],
    ['smoke', '--locales', 'en'],
    ['smoke', '--html', 'dist/index.html'],
    ['offline', '--base-url', 'http://127.0.0.1:9/'],
    ['probes', '--typography'],
    ['verify-snapshot', '--update'],
    ['sheets', '--update-baseline'],
    ['sheets', '--columns', '0', '--run-visual'],
    ['sheets', '--quality', '0'],
    ['sheets', '--per-sheet', '1.5'],
    ['visual', '--settle-timeout', '0'],
    ['probes', '--settle-timeout', '-10'],
    ['visual', '--tolerance', '-1'],
    ['visual', '--slides', '3-1'],
    ['visual', '--slides', '0'],
    ['visual', '--slides', 'abc'],
    ['visual', '--slides', '1,,2'],
    ['visual', '--slides', '1,'],
    ['visual', '--slides', '-3'],
    ['visual', '--unknown-flag'],
    ['snapshot', '--slides', '1'],
    ['content', '--locales', 'zh-CN'],
  ]
  for (let i = 0; i < cases.length; i += 1) {
    const outDir = path.join(tmpRoot, `cli-early-${i}`)
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ ok: true, command: cases[i][0], runId: 'stale-pass' }), 'utf8')
    const beforeMs = Date.now()
    const code = await runCli([...cases[i], '--out-dir', outDir])
    assert.equal(code, 2, `${JSON.stringify(cases[i])} 期望退出码 2`)
    const report = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
    assert.equal(report.ok, false, `退出 2 必须覆盖旧 PASS report.json：${cases[i]}`)
    assert.equal(report.command, cases[i][0])
    assert.ok(typeof report.runId === 'string' && report.runId !== 'stale-pass')
    assert.ok(Date.parse(report.startedAt) >= beforeMs - 1000 && Date.parse(report.finishedAt) >= Date.parse(report.startedAt))
    assert.equal(report.summary.pagesChecked, 0)
    assert.equal(report.issues.length, 1)
    assert.equal(report.issues[0].rule, 'cli-args-invalid')
    assert.equal(report.issues[0].severity, 'error')
    assert.ok(report.issues[0].suggestion.includes('--help'))
    const commandReport = JSON.parse(fs.readFileSync(path.join(outDir, `${cases[i][0]}-report.json`), 'utf8'))
    assert.equal(commandReport.runId, report.runId)
    assert.equal(commandReport.ok, false)
    assert.deepEqual(fs.readdirSync(outDir).sort(), ['report.json', `${cases[i][0]}-report.json`].sort())
  }
  assert.equal(fs.existsSync(path.join(tmpRoot, '.slidecraft-qa')), false)
})

test('CLI 配置加载 schema 失败返回 1，写 qa-config-invalid 失败报告覆盖旧报告且不启动 server', async () => {
  const dir = mkSubDir('cli-bad-config')
  const cfgPath = path.join(dir, 'bad.config.mjs')
  fs.writeFileSync(cfgPath, `export default { settleTimeoutMs: 0 }\n`, 'utf8')
  const outDir = path.join(dir, 'out')
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ ok: true, command: 'visual', runId: 'stale-config-pass' }), 'utf8')
  const code = await runCli(['visual', '--config', cfgPath, '--out-dir', outDir])
  assert.equal(code, 1)
  const report = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
  assert.equal(report.ok, false)
  assert.equal(report.command, 'visual')
  assert.notEqual(report.runId, 'stale-config-pass')
  assert.equal(report.issues.length, 1)
  assert.equal(report.issues[0].rule, 'qa-config-invalid')
  assert.equal(report.issues[0].severity, 'error')
  assert.ok(report.issues[0].message.includes('settleTimeoutMs'))
  assert.equal(JSON.parse(fs.readFileSync(path.join(outDir, 'visual-report.json'), 'utf8')).runId, report.runId)
})

test('程序化命令 config 与 probes 前置错误写报告且不受 rules.off 屏蔽、不启动 server', async () => {
  try {
    const out1 = mkSubDir('prog-bad-config')
    const res1 = await runVisualCommand({
      cwd: out1,
      outDir: out1,
      config: { locales: 'zh-CN', rules: { 'qa-config-invalid': 'off' } },
    })
    assert.equal(res1.exitCode, 1)
    assert.equal(res1.report.ok, false)
    assert.equal(res1.report.serverPort, undefined)
    assert.ok(res1.report.issues.some((i) => i.rule === 'qa-config-invalid' && i.severity === 'error'))
    assert.equal(JSON.parse(await fsp.readFile(path.join(out1, 'report.json'), 'utf8')).ok, false)

    const out2 = mkSubDir('prog-bad-probes')
    const res2 = await runVisualCommand({
      cwd: out2,
      outDir: out2,
      config: { probes: [{ name: '', selector: '' }], rules: { 'probes-config-invalid': 'off' } },
    })
    assert.equal(res2.exitCode, 1)
    assert.equal(res2.report.serverPort, undefined)
    assert.ok(res2.report.issues.some((i) => i.rule === 'probes-config-invalid'))
  } finally {
    process.exitCode = 0
  }
})

test('canWriteProbeBaseline 纯门禁与 evaluateProbesAndBaseline 写入保护', async () => {
  const dir = mkSubDir('probes-gate')
  const baselineFile = path.join(dir, 'baseline.json')
  const goodRecord = {
    probe: 'box', selector: '.box', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: { top: 10 },
  }
  assert.equal(canWriteProbeBaseline({ measured: [goodRecord] }).ok, true)
  assert.equal(canWriteProbeBaseline({ measured: [] }).ok, false)
  assert.equal(canWriteProbeBaseline({ measured: [{ ...goodRecord, errorKind: 'selector-not-found' }] }).ok, false)
  assert.equal(canWriteProbeBaseline({ measured: [goodRecord], incomplete: true }).ok, false)
  assert.equal(canWriteProbeBaseline({ measured: [goodRecord], signalAborted: true }).ok, false)

  const makeReporter = (rules = {}) => new QaReporter({ command: 'probes', outDir: path.join(dir, 'reports'), config: { rules } })

  // 选择器缺失且规则被 off 屏蔽时，update-baseline 仍拒绝写且报告失败
  const reporter1 = makeReporter({ 'probe-selector-not-found': 'off', 'probe-baseline-write-refused': 'off' })
  const res1 = await evaluateProbesAndBaseline({
    reporter: reporter1, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
    measured: [{ ...goodRecord, errorKind: 'selector-not-found', missingSelector: '.missing' }],
    probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(res1.baselineUpdated, false)
  assert.equal(fs.existsSync(baselineFile), false)
  assert.equal(reporter1.buildReport().ok, false)

  // 空测量 update 拒绝写
  const reporterEmpty = makeReporter()
  await evaluateProbesAndBaseline({
    reporter: reporterEmpty, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
    measured: [], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(reporterEmpty.issues.some((i) => i.rule === 'probe-baseline-empty-measurement' && i.severity === 'error'), true)
  assert.equal(fs.existsSync(baselineFile), false)

  // incomplete / aborted signal 拒绝写
  for (const extra of [{ incomplete: true }, { signal: AbortSignal.abort() }]) {
    const r = makeReporter()
    const result = await evaluateProbesAndBaseline({
      reporter: r, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
      measured: [goodRecord], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false, ...extra,
    })
    assert.equal(result.baselineUpdated, false)
    assert.equal(fs.existsSync(baselineFile), false)
  }

  // 正常 update 写入成功；空测量比较 partialScope 允许 PASS，全量范围报 probe-empty-measurement
  const okReporter = makeReporter()
  const okWrite = await evaluateProbesAndBaseline({
    reporter: okReporter, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
    measured: [goodRecord], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(okWrite.baselineUpdated, true)
  assert.equal(fs.existsSync(baselineFile), true)
  const baselineText = await fsp.readFile(baselineFile, 'utf8')

  const partialReporter = makeReporter()
  const missingBaseline = path.join(dir, 'nonexistent-baseline.json')
  await evaluateProbesAndBaseline({
    reporter: partialReporter, cwd: dir, baselineFile: missingBaseline, tolerancePx: 2, updateBaseline: false,
    measured: [], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [2], partialScope: true,
  })
  assert.ok(partialReporter.issues.some((i) => i.rule === 'probe-skipped-by-scope' && i.severity === 'info'))
  assert.equal(partialReporter.buildReport().ok, true)

  const fullEmptyReporter = makeReporter({ 'probe-empty-measurement': 'off' })
  await evaluateProbesAndBaseline({
    reporter: fullEmptyReporter, cwd: dir, baselineFile: missingBaseline, tolerancePx: 2, updateBaseline: false,
    measured: [], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.ok(fullEmptyReporter.issues.some((i) => i.rule === 'probe-empty-measurement' && i.severity === 'error'))
  assert.equal(fullEmptyReporter.buildReport().ok, false)

  // 普通 mismatch 仍受 rules 调整 severity
  const softMismatch = makeReporter({ 'probe-baseline-mismatch': 'warning' })
  await evaluateProbesAndBaseline({
    reporter: softMismatch, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
    measured: [{ ...goodRecord, values: { top: 99 } }], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(softMismatch.issues.some((i) => i.rule === 'probe-baseline-mismatch' && i.severity === 'warning'), true)
  assert.equal(softMismatch.buildReport().ok, true)
  assert.equal(await fsp.readFile(baselineFile, 'utf8'), baselineText)
})

test('attachSignalCollectors 原子 drain 推进游标并区分 SlideCraft 警告', () => {
  const listeners = {}
  const fakePage = { on: (event, cb) => { (listeners[event] ??= []).push(cb) } }
  const emitConsole = (type, text) => { for (const cb of listeners.console ?? []) cb({ type: () => type, text: () => text }) }
  const emitPageError = (message) => { for (const cb of listeners.pageerror ?? []) cb({ message }) }

  const visual = attachSignalCollectors(fakePage)
  emitConsole('warning', '[SlideCraft] 页面内容超出 1920 画布')
  emitConsole('warning', '[SlideCraft] ArchitectureDiagram 图标未知')
  emitConsole('error', 'ordinary console error')
  emitConsole('warning', 'ordinary warning ignored')
  emitConsole('error', '[SlideCraft] error with tag goes overflow/other branch')
  emitPageError('boom-1')

  const first = visual.drain()
  assert.deepEqual(first.overflowWarnings, ['[SlideCraft] 页面内容超出 1920 画布'])
  assert.deepEqual(first.otherSlideCraftWarnings, ['[SlideCraft] ArchitectureDiagram 图标未知', '[SlideCraft] error with tag goes overflow/other branch'])
  assert.deepEqual(first.consoleErrors, ['ordinary console error'])
  assert.deepEqual(first.pageErrors, ['boom-1'])
  const second = visual.drain()
  assert.equal(second.pageErrors.length + second.consoleErrors.length + second.overflowWarnings.length + second.otherSlideCraftWarnings.length, 0)
  assert.deepEqual(visual.allPageErrors(), ['boom-1'])

  emitConsole('error', '[SlideCraft] console error in offline mode')
  const offline = attachSignalCollectors(fakePage, { warnings: false })
  emitConsole('error', 'offline error')
  const offlineDrain = offline.drain()
  assert.deepEqual(offlineDrain.consoleErrors, ['offline error'])
  assert.equal(offlineDrain.overflowWarnings.length, 0)
})

test('runSession 清理失败如实写入 cleanup-failed 与 cleanupDone:false，QaSetupError 精确归因', async () => {
  const dir = mkSubDir('session-lifecycle')
  try {
    const okRes = await runSession({ command: 'unit-clean-ok', cwd: dir, outDir: path.join(dir, 'ok') }, async (session) => {
      let closed = 0
      session.setServer({ server: null, url: 'http://127.0.0.1:1/', port: 1, rootDir: dir, close: async () => { closed += 1 } })
      await session.cleanup()
      await session.cleanup()
      assert.equal(closed, 1, 'serverHandle.close 幂等缓存只调用一次')
    })
    assert.equal(okRes.exitCode, 0)
    assert.equal(okRes.report.details.cleanupDone, true)
    assert.equal(okRes.report.finishedAt, okRes.report.finishedAt)

    const failRes = await runSession({ command: 'unit-clean-fail', cwd: dir, outDir: path.join(dir, 'fail') }, async (session) => {
      session.setServer({
        server: null, url: 'http://127.0.0.1:1/', port: 1, rootDir: dir,
        close: async () => { throw new Error('fake-close-failure') },
      })
    })
    assert.equal(failRes.exitCode, 1)
    assert.equal(failRes.report.ok, false)
    assert.equal(failRes.report.details.cleanupDone, false)
    assert.ok(failRes.report.issues.some((i) => i.rule === 'cleanup-failed' && i.severity === 'error'))
    const diskReport = JSON.parse(await fsp.readFile(failRes.reportPath, 'utf8'))
    assert.equal(diskReport.details.cleanupDone, false)
    assert.equal(diskReport.finishedAt, failRes.report.finishedAt)
    assert.equal(diskReport.durationMs, failRes.report.durationMs)

    const setupErrRes = await runSession({ command: 'unit-setup-err', cwd: dir, outDir: path.join(dir, 'setup') }, async () => {
      throw new QaSetupError('vite-root-invalid', 'missing index.html')
    })
    assert.equal(setupErrRes.exitCode, 1)
    assert.ok(setupErrRes.report.issues.some((i) => i.rule === 'vite-root-invalid' && i.severity === 'error'))

    const genericCodeErr = await runSession({ command: 'unit-generic-err', cwd: dir, outDir: path.join(dir, 'generic') }, async () => {
      throw Object.assign(new Error('other code'), { code: 'browser-like-but-not-setup' })
    })
    assert.ok(genericCodeErr.report.issues.some((i) => i.rule === 'qa-exception'))
    assert.equal(genericCodeErr.report.issues.some((i) => i.rule === 'browser-like-but-not-setup'), false)
  } finally {
    process.exitCode = 0
  }
})

test('server 根目录 index.html 预检与 viteConfigFile/configFile 冲突检查（不启动 Vite）', async () => {
  const dir = mkSubDir('vite-root-precheck')
  const emptyDir = path.join(dir, 'no-html')
  fs.mkdirSync(emptyDir, { recursive: true })
  assert.throws(() => resolveViteRoot(dir, emptyDir), (err) => err instanceof QaSetupError && err.code === 'vite-root-invalid')
  await assert.rejects(
    startQaServer({ cwd: dir, root: emptyDir }),
    (err) => err instanceof QaSetupError && err.code === 'vite-root-invalid',
  )

  const htmlDir = path.join(dir, 'with-html')
  fs.mkdirSync(htmlDir, { recursive: true })
  fs.writeFileSync(path.join(htmlDir, 'index.html'), '<div id="app"></div>', 'utf8')
  assert.equal(resolveViteRoot(dir, htmlDir), htmlDir)

  assert.equal(resolveViteConfigFile({ configFile: 'vite.config.ts' }, dir), 'vite.config.ts')
  assert.equal(resolveViteConfigFile({ viteConfigFile: 'vite.custom.ts' }, dir), 'vite.custom.ts')
  assert.throws(
    () => resolveViteConfigFile({ configFile: 'a.config.ts', viteConfigFile: 'b.config.ts' }, dir),
    /冲突/,
  )
  assert.equal(resolveViteConfigFile({ configFile: './vite.config.ts', viteConfigFile: 'vite.config.ts' }, dir), 'vite.config.ts')
})
