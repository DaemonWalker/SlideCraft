import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { KNOWN_RULE_NAMES, validateQaConfig, QaConfigError } from '../src/config.ts'
import { QaReporter } from '../src/reporter.ts'
import { preScanCliArgv, runCli } from '../src/cli.ts'
import { runSession } from '../src/lifecycle.ts'
import { handleSlideNavigationFailure } from '../src/page-visitor.ts'
import { reportNavigationFailure } from '../src/navigation-recovery.ts'
import { runVisualCommand } from '../src/commands/visual.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-pr1-unit-'))
const qaSrcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src')

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

const mkSubDir = (name) => {
  const dir = path.join(tmpRoot, `${name}-${Math.random().toString(36).slice(2, 8)}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

const walkTs = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name)
  return entry.isDirectory() ? walkTs(full) : entry.name.endsWith('.ts') ? [full] : []
})

test('KNOWN_RULE_NAMES 覆盖源码所有字面量与动态规则名，validateQaConfig 拒绝未知键并给最近建议', () => {
  for (const file of walkTs(qaSrcDir)) {
    const src = fs.readFileSync(file, 'utf8')
    for (const match of src.matchAll(/rule:\s*['"]([^'"]+)['"]/g)) {
      assert.ok(KNOWN_RULE_NAMES.has(match[1]), `字面量 rule ${match[1]} 未登记进 KNOWN_RULE_NAMES（${file}）`)
    }
  }

  const dynamicRules = [
    'snapshot-slide-order-changed', 'snapshot-component-changed', 'snapshot-messages-changed',
    'snapshot-meta-changed', 'snapshot-content-changed',
    'typography-font-size', 'typography-font-weight',
    'vite-root-invalid', 'browser-path-invalid', 'browser-launch-failed', 'browser-not-found', 'base-url-unreachable',
    'qa-peer-missing', 'navigation-failed', 'locale-switch-failed',
    'cli-args-invalid', 'qa-config-invalid', 'patrol-incomplete', 'page-evaluation-failed',
  ]
  for (const rule of dynamicRules) assert.ok(KNOWN_RULE_NAMES.has(rule), `动态 rule ${rule} 未登记`)

  assert.doesNotThrow(() => validateQaConfig({ rules: Object.fromEntries([...KNOWN_RULE_NAMES].map((r) => [r, 'warning'])) }))

  assert.throws(
    () => validateQaConfig({ rules: { 'console-erorr': 'error' } }),
    (err) => err instanceof QaConfigError
      && err.message.includes('config.rules.console-erorr')
      && err.message.includes('console-error'),
  )
  assert.throws(
    () => validateQaConfig({ rules: { 'totally-made-up-rule': 'off' } }),
    (err) => err instanceof QaConfigError && err.message.includes('未知规则名'),
  )
})

test('preScanCliArgv 容错提取 --out-dir 两种形式与有效子命令，无效值回退默认目录', () => {
  const cwd = '/tmp/fake-cwd'
  const custom = path.join(tmpRoot, 'pre-scan-custom')
  assert.deepEqual(preScanCliArgv(['visual', '--out-dir', custom, '--slides'], cwd), {
    outDir: custom, command: 'visual', validCommand: true, rawCommandToken: 'visual',
  })
  assert.equal(preScanCliArgv([`--out-dir=${custom}`, 'smoke', '--slides', '1'], cwd).outDir, custom)
  assert.equal(preScanCliArgv(['smoke', '--out-dir='], cwd).outDir, path.join(cwd, '.slidecraft-qa'))
  assert.equal(preScanCliArgv(['smoke', '--out-dir', '--slides', '1'], cwd).outDir, path.join(cwd, '.slidecraft-qa'))
  assert.equal(preScanCliArgv(['--out-dir', 'visual', 'smoke', '--slides', '1'], cwd).command, 'smoke')
  assert.equal(preScanCliArgv(['--config', 'visual', 'smoke', '--out-dir='], cwd).command, 'smoke')
  const unknown = preScanCliArgv(['bogus-subcommand', '--out-dir', custom], cwd)
  assert.equal(unknown.command, 'cli')
  assert.equal(unknown.validCommand, false)
  assert.equal(unknown.rawCommandToken, 'bogus-subcommand')
})

test('旧 PASS 报告残留：exit 2（含 --out-dir=X 与未知命令）与 exit 1（含未知 rule 名）均被本轮报告覆盖', async () => {
  const seedStalePass = (dir) => {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ ok: true, command: 'visual', runId: 'stale-pass-id' }), 'utf8')
    fs.writeFileSync(path.join(dir, 'visual-report.json'), JSON.stringify({ ok: true, command: 'visual', runId: 'stale-pass-id' }), 'utf8')
  }

  const outInline = path.join(mkSubDir('exit2-inline'), 'nested')
  seedStalePass(outInline)
  const startIso = new Date().toISOString()
  const code1 = await runCli(['visual', '--slides', 'bad-range', `--out-dir=${outInline}`])
  assert.equal(code1, 2)
  const r1 = JSON.parse(await fsp.readFile(path.join(outInline, 'report.json'), 'utf8'))
  assert.equal(r1.ok, false)
  assert.equal(r1.command, 'visual')
  assert.notEqual(r1.runId, 'stale-pass-id')
  assert.ok(r1.startedAt >= startIso && Date.parse(r1.finishedAt) >= Date.parse(r1.startedAt))
  assert.equal(r1.issues.length, 1)
  assert.equal(r1.issues[0].rule, 'cli-args-invalid')
  assert.equal(r1.issues[0].severity, 'error')
  assert.ok(r1.issues[0].suggestion.includes('--slides') && r1.issues[0].suggestion.includes('--help'))
  assert.ok(Array.isArray(r1.issues[0].details.allowedFlags) && r1.issues[0].details.allowedFlags.includes('--out-dir'))
  assert.equal(JSON.parse(await fsp.readFile(path.join(outInline, 'visual-report.json'), 'utf8')).ok, false)
  assert.equal(fs.readdirSync(outInline).some((f) => f.endsWith('.tmp')), false)

  const unknownDir = mkSubDir('exit2-unknown')
  seedStalePass(unknownDir)
  const code2 = await runCli(['unknown-subcmd', '--out-dir', unknownDir])
  assert.equal(code2, 2)
  const r2 = JSON.parse(await fsp.readFile(path.join(unknownDir, 'report.json'), 'utf8'))
  assert.equal(r2.ok, false)
  assert.equal(r2.command, 'cli')
  assert.equal(r2.details.unrecognizedCommand, 'unknown-subcmd')
  assert.equal(fs.existsSync(path.join(unknownDir, 'cli-report.json')), false)
  assert.equal(fs.existsSync(path.join(unknownDir, 'unknown-subcmd-report.json')), false)

  for (const body of [
    `export default { rules: { 'console-erorr': 'error' } }\n`,
    `export default { settleTimeoutMs: -1 }\n`,
  ]) {
    const dir = mkSubDir('exit1-config')
    const outDir = path.join(dir, 'out')
    seedStalePass(outDir)
    const cfgPath = path.join(dir, 'slidecraft.qa.config.ts')
    await fsp.writeFile(cfgPath, body, 'utf8')
    const code3 = await runCli(['visual', '--config', cfgPath, '--out-dir', outDir])
    assert.equal(code3, 1)
    const r3 = JSON.parse(await fsp.readFile(path.join(outDir, 'report.json'), 'utf8'))
    assert.equal(r3.ok, false)
    assert.equal(r3.command, 'visual')
    assert.notEqual(r3.runId, 'stale-pass-id')
    assert.equal(r3.issues.length, 1)
    assert.equal(r3.issues[0].rule, 'qa-config-invalid')
    assert.equal(r3.issues[0].severity, 'error')
    assert.equal(r3.issues[0].message.includes('config.rules.') || r3.issues[0].message.includes('settleTimeoutMs'), true)
    const vr = JSON.parse(await fsp.readFile(path.join(outDir, 'visual-report.json'), 'utf8'))
    assert.equal(vr.ok, false)
    assert.equal(vr.runId, r3.runId)
  }

  const missingOut = mkSubDir('exit1-missing-config')
  const code4 = await runCli(['content', '--config', path.join(missingOut, 'does-not-exist.ts'), '--out-dir', missingOut])
  assert.equal(code4, 1)
  const r4 = JSON.parse(await fsp.readFile(path.join(missingOut, 'report.json'), 'utf8'))
  assert.equal(r4.ok, false)
  assert.equal(r4.command, 'content')
  assert.equal(r4.issues[0].rule, 'qa-config-invalid')
  assert.ok(r4.issues[0].message.includes('找不到 QA 配置文件'))
})

test('QaReporter 原子写、runId 稳定性、coverage 字段与命令专属报告失败不静默', async () => {
  const outDir = mkSubDir('reporter-atomic')
  const reporter = new QaReporter({ command: 'visual', outDir, options: { slideCount: 5 } })
  assert.match(reporter.buildReport().runId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  assert.equal(reporter.buildReport().runId, reporter.runId)
  const other = new QaReporter({ command: 'visual', outDir: mkSubDir('reporter-other') })
  assert.notEqual(other.runId, reporter.runId)

  reporter.coverage = {
    slideCount: 5,
    targetSlides: [1, 2, 3, 4, 5],
    testedByLocale: { 'zh-CN': [1, 2] },
    skippedByLocale: { 'zh-CN': [3, 4, 5] },
    reducedMotionSkipped: true,
    reducedMotionSkipReason: 'disabled-by-config',
  }
  reporter.addPage({ pageId: 'a', slideId: 'a', pageIndex: 1, locale: 'zh-CN', phase: 'visual', ok: true, issueCount: 0 })
  reporter.addPage({ pageId: 'a', slideId: 'a', pageIndex: 1, locale: 'zh-CN', phase: 'reduced-motion', ok: true, issueCount: 0 })
  reporter.addPage({ pageId: 'a', slideId: 'a', pageIndex: 1, locale: 'zh-CN', phase: 'typography', ok: true, issueCount: 0 })
  reporter.addPage({ pageId: 'a', slideId: 'a', pageIndex: 1, locale: 'zh-CN', phase: 'sheets', ok: true, issueCount: 0 })
  reporter.addPage({ pageId: 'p', slideId: 'p', pageIndex: 1, locale: 'zh-CN', phase: 'probes', ok: true, issueCount: 0 })

  const commandPath = path.join(outDir, 'visual-report.json')
  fs.mkdirSync(commandPath)
  fs.writeFileSync(path.join(commandPath, 'keep.txt'), 'block rename onto non-empty dir', 'utf8')

  const report = reporter.buildReport()
  const writtenPath = await reporter.write(report)
  assert.equal(writtenPath, path.join(outDir, 'report.json'))
  assert.equal(report.summary.pagesChecked, 2)
  assert.equal(report.summary.checksRun, 5)
  const disk = JSON.parse(await fsp.readFile(writtenPath, 'utf8'))
  assert.equal(disk.finishedAt, report.finishedAt)
  assert.equal(disk.durationMs, report.durationMs)
  assert.equal(disk.runId, report.runId)
  assert.deepEqual(disk.coverage.testedByLocale, { 'zh-CN': [1, 2] })
  assert.deepEqual(disk.coverage.skippedByLocale, { 'zh-CN': [3, 4, 5] })
  assert.equal(disk.coverage.reducedMotionSkipped, true)
  assert.equal(typeof disk.details.commandReportWriteError, 'string')
  assert.equal(fs.readdirSync(outDir).some((f) => f.endsWith('.tmp')), false)
})

test('导航失败 drain 保留 pageErrors：去重发出 page-error、保留栈与页码并给出正确排查指引', async () => {
  const outDir = mkSubDir('nav-pageerrors')
  const reporter = new QaReporter({ command: 'visual', outDir, config: { rules: { 'navigation-failed': 'off', 'page-error': 'error' } } })
  const calls = []
  const page = {
    locator: () => ({ first: () => ({ screenshot: async () => { calls.push('shot') } }) }),
    goto: async () => { calls.push('goto') },
    waitForSelector: async () => { calls.push('wait') },
    evaluate: async () => 'zh-CN',
  }
  const drainResult = {
    pageErrors: ['Maximum call stack size exceeded', 'Maximum call stack size exceeded', 'other runtime error'],
    pageErrorStacks: ['RangeError: Maximum call stack size exceeded\n    at recurse', 'RangeError: Maximum call stack size exceeded\n    at recurse', 'TypeError: other\n    at render'],
    consoleErrors: [], overflowWarnings: [], otherSlideCraftWarnings: [],
  }
  const signals = { drain: () => { calls.push('drain'); return drainResult }, allPageErrors: () => drainResult.pageErrors }

  const outcome = await handleSlideNavigationFailure({
    page,
    prep: { ok: false, rule: 'navigation-failed', error: new Error('nav timeout 10s') },
    reporter,
    phase: 'visual',
    pageIndex: 7,
    locale: 'zh-CN',
    consecutiveFailures: 1,
    hasNextPage: true,
    nextPageNumber: 8,
    signal: new AbortController().signal,
    outDir,
    baseUrl: 'http://127.0.0.1:9/',
    signals,
  })
  assert.equal(outcome, 'continue')
  const navIssue = reporter.issues.find((i) => i.rule === 'navigation-failed')
  assert.ok(navIssue, 'navigation-failed bypassRules 不应被 rules.off 屏蔽')
  assert.equal(navIssue.severity, 'error')
  assert.equal(navIssue.details.pageIndex, 7)
  assert.deepEqual(navIssue.details.pageErrors, drainResult.pageErrors)
  assert.ok(navIssue.suggestion.includes('优先排查页面运行时异常/组件递归，而非路由配置'))

  const pageErrors = reporter.issues.filter((i) => i.rule === 'page-error')
  assert.equal(pageErrors.length, 2, '相同消息的 pageErrors 应按消息合并去重')
  assert.equal(pageErrors[0].severity, 'error')
  assert.equal(pageErrors[0].pageIndex, 7)
  assert.ok(pageErrors[0].details.stack.includes('at recurse'))
  assert.ok(calls.indexOf('shot') < calls.indexOf('drain') && calls.indexOf('drain') < calls.indexOf('goto'))

  const reporter2 = new QaReporter({ command: 'visual', outDir: mkSubDir('nav-report-direct') })
  reportNavigationFailure({
    reporter: reporter2, rule: 'navigation-failed', phase: 'visual', pageIndex: 3, locale: 'zh-CN', error: new Error('t'),
  })
  assert.equal(reporter2.issues.length, 1)
  assert.equal('pageId' in reporter2.issues[0], false)
  assert.deepEqual(reporter2.issues[0].details.pageErrors, [])
})

test('qa-exception 带 bypassRules 且记录 session 实际 phase，rules.qa-exception=off 无法屏蔽', async () => {
  const dir = mkSubDir('qa-exception-bypass')
  try {
    const res = await runSession(
      { command: 'visual', cwd: dir, outDir: path.join(dir, 'out'), config: { rules: { 'qa-exception': 'off' } } },
      async (session) => {
        session.setPhase('reduced-motion')
        throw new Error('rm-unhandled-boom')
      },
    )
    assert.equal(res.exitCode, 1)
    assert.equal(res.report.ok, false)
    const issue = res.report.issues.find((i) => i.rule === 'qa-exception')
    assert.ok(issue, 'qa-exception 必须不可被 rules.off 屏蔽')
    assert.equal(issue.severity, 'error')
    assert.equal(issue.phase, 'reduced-motion')
    assert.equal(issue.message, 'rm-unhandled-boom')
  } finally {
    process.exitCode = 0
  }
})

test('visual 程序化未知 rule 配置在起 server 前失败并写 qa-config-invalid 与 coverage.reducedMotionSkipped', async () => {
  const outDir = mkSubDir('visual-unknown-rule')
  try {
    const res = await runVisualCommand({
      cwd: outDir,
      outDir,
      config: { rules: { 'console-erorr': 'off' } },
    })
    assert.equal(res.exitCode, 1)
    assert.equal(res.report.serverPort, undefined)
    assert.equal(res.report.options.slideCount, undefined)
    assert.equal(res.report.coverage?.reducedMotionSkipped, true)
    assert.equal(res.report.issues[0].rule, 'qa-config-invalid')
  } finally {
    process.exitCode = 0
  }
})
