import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'

import { startQaServer } from '../src/server.ts'
import { launchEdge } from '../src/browser.ts'
import {
  QA_ROOT,
  REPO_ROOT,
  makeTempDir,
  readReport,
  runQaCli,
} from './helpers/test-utils.mjs'

const FIXTURE = path.join(QA_ROOT, 'fixtures', 'pr6-states')
const tempDirs = []

const makeOut = async (prefix) => {
  const dir = await makeTempDir(prefix)
  tempDirs.push(dir)
  return dir
}

const runCliVisual = async (cwd, args) => {
  const outDir = path.join(await makeOut('pr6-vis-out-'), 'out')
  const res = await runQaCli(['visual', ...args, '--out-dir', outDir], { cwd, timeout: 120_000 })
  return { status: res.status, combined: res.combined, report: readReport(outDir), outDir }
}

const writeConfig = async (dir, config) => {
  const file = path.join(dir, 'slidecraft.qa.config.ts')
  await fs.writeFile(file, `export default ${JSON.stringify(config, null, 2)}\n`)
  return file
}

const readPngDimensions = async (file) => {
  const buf = await fs.readFile(file)
  assert.equal(buf.toString('ascii', 1, 4), 'PNG', `${file} 应为 PNG`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

after(async () => {
  for (const dir of tempDirs) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
})

test('text-clipped / svg-text-overlap 默认 warning、排除项与隐藏 SVG text 不误报、健康页 0 误报', { timeout: 120_000 }, async () => {
  const res = await runCliVisual(FIXTURE, ['--no-reduced-motion'])
  assert.equal(res.status, 0, JSON.stringify(res.report.issues, null, 2))
  assert.equal(res.report.ok, true)
  assert.equal(res.report.summary.pagesChecked, 5)
  assert.deepEqual(res.report.coverage.testedByLocale, { 'zh-CN': [1, 2, 3, 4, 5] })
  assert.equal(res.report.details?.interactionStates, undefined)
  assert.equal(fsSync.existsSync(path.join(res.outDir, 'screenshots', 'interaction')), false)

  const clipped = res.report.issues.filter((i) => i.rule === 'text-clipped')
  assert.equal(clipped.length, 2)
  for (const issue of clipped) {
    assert.equal(issue.severity, 'warning')
    assert.equal(issue.pageId, 'pr6-text-clipped')
    assert.ok(['vertical', 'horizontal'].includes(issue.details.direction))
    assert.equal(typeof issue.details.scrollHeight, 'number')
    assert.equal(typeof issue.details.clientHeight, 'number')
  }
  assert.ok(clipped.some((i) => i.details.direction === 'vertical' && i.details.scrollHeight - i.details.clientHeight > 2))
  assert.ok(clipped.some((i) => i.details.direction === 'horizontal' && i.details.scrollWidth - i.details.clientWidth > 2))
  for (const forbidden of ['decor-clip', 'allowed-clip', 'ignored-clip', '不应报告']) {
    assert.ok(!clipped.some((i) => String(i.selector).includes(forbidden) || String(i.details.text).includes(forbidden)), `豁免/装饰容器不应报告：${forbidden}`)
  }

  const overlaps = res.report.issues.filter((i) => i.rule === 'svg-text-overlap')
  assert.equal(overlaps.length, 1)
  assert.equal(overlaps[0].severity, 'warning')
  assert.ok(overlaps[0].details.overlapRatio > 0.15)
  assert.ok(overlaps[0].details.textA.includes('Alpha') && overlaps[0].details.textB.includes('Beta'))
  assert.ok(!overlaps.some((i) => i.message.includes('隐藏文字不应比较') || i.message.includes('display none')))

  for (const healthyPage of ['pr6-healthy', 'pr6-tab-overflow', 'pr6-step-overflow']) {
    assert.equal(res.report.issues.filter((i) => i.pageId === healthyPage && ['text-clipped', 'svg-text-overlap'].includes(i.rule)).length, 0)
  }

  const cfgDir = await makeOut('pr6-strict-cfg-')
  const cfg = await writeConfig(cfgDir, { preset: 'strict', locales: ['zh-CN'] })
  const strictRes = await runCliVisual(FIXTURE, ['--config', cfg, '--slides', '4,5', '--no-reduced-motion'])
  assert.equal(strictRes.status, 1)
  assert.equal(strictRes.report.ok, false)
  const strictRulesHit = strictRes.report.issues.filter((i) => ['text-clipped', 'svg-text-overlap'].includes(i.rule))
  assert.equal(strictRulesHit.length, 3)
  assert.ok(strictRulesHit.every((i) => i.severity === 'error'), 'preset strict 应把两条新规则升为 error')
})

test('健康 demo 与 blueprint 课件全页 0 text-clipped / 0 svg-text-overlap 误报', { timeout: 120_000 }, async () => {
  const demo = await runCliVisual(REPO_ROOT, ['--locales', 'zh-CN', '--no-reduced-motion'])
  const demoHits = demo.report.issues.filter((i) => i.rule === 'text-clipped' || i.rule === 'svg-text-overlap')
  assert.equal(demoHits.length, 0, JSON.stringify(demoHits))

  const bp = await runCliVisual(REPO_ROOT, ['--query', '?deck=blueprint', '--locales', 'zh-CN', '--no-reduced-motion'])
  const bpHits = bp.report.issues.filter((i) => i.rule === 'text-clipped' || i.rule === 'svg-text-overlap')
  assert.equal(bpHits.length, 0, JSON.stringify(bpHits))
})

test('interactionStates 开启后覆盖非默认 tab 与 StepReveal 完成态，保留原规则名并写 details.state，不污染 pagesChecked/RM', { timeout: 120_000 }, async () => {
  const cfgDir = await makeOut('pr6-inter-cfg-')
  const cfg = await writeConfig(cfgDir, {
    interactionStates: true,
    locales: ['zh-CN'],
    rules: { 'dom-overflow': 'error' },
  })
  const res = await runCliVisual(FIXTURE, [
    '--config', cfg, '--interaction-states', '--slides', '1,2,3', '--locales', 'zh-CN',
  ])
  assert.equal(res.status, 1)
  assert.equal(res.report.ok, false)
  assert.equal(res.report.summary.pagesChecked, 3)
  assert.equal(res.report.pages.filter((p) => p.phase === 'visual').length, 3)
  assert.equal(res.report.pages.filter((p) => p.phase === 'reduced-motion').length, 3)
  assert.deepEqual(res.report.coverage.testedByLocale, { 'zh-CN': [1, 2, 3] })
  assert.deepEqual(res.report.coverage.reducedMotionTestedByLocale, { 'zh-CN': [1, 2, 3] })
  assert.equal(res.report.issues.filter((i) => i.phase === 'reduced-motion').length, 0, 'RM pass 不应受主 pass 交互态残留影响')

  const summary = res.report.details?.interactionStates
  assert.ok(summary, '报告 details.interactionStates 应记录汇总')
  assert.equal(summary.enabled, true)
  assert.equal(summary.pagesChecked, 3)
  assert.ok(summary.statesChecked >= 5, `健康页 2 tab + 1 step + 两页负样本至少 5 个状态，实际 ${summary.statesChecked}`)
  assert.equal(summary.screenshotDir, 'screenshots/interaction')

  const stateIssues = res.report.issues.filter((i) => i.details?.state)
  assert.ok(stateIssues.length >= 2)
  const tabIssue = stateIssues.find((i) => i.pageId === 'pr6-tab-overflow' && String(i.details.state).startsWith('tab:'))
  assert.ok(tabIssue, JSON.stringify(stateIssues))
  assert.equal(tabIssue.rule, 'dom-overflow')
  assert.equal(tabIssue.severity, 'error')
  assert.equal(tabIssue.details.state, 'tab:溢出页签')

  const stepIssue = stateIssues.find((i) => i.pageId === 'pr6-step-overflow')
  assert.ok(stepIssue)
  assert.equal(stepIssue.rule, 'dom-overflow')
  assert.equal(stepIssue.details.state, 'step-reveal:complete')

  assert.equal(res.report.issues.filter((i) => i.pageId === 'pr6-healthy' && i.severity === 'error').length, 0, '健康页交互态不应产生 error')

  const shotDir = path.join(res.outDir, 'screenshots', 'interaction')
  const shots = await fs.readdir(shotDir)
  assert.ok(shots.some((f) => f.startsWith('01-pr6-healthy') && f.includes('-tab-0-1')))
  assert.ok(shots.some((f) => f.includes('-tab-1-')), '应有第二个 tablist 的独立 tab 截图')
  assert.ok(shots.some((f) => f.includes('step-reveal-0-complete.png')))
  for (const issue of stateIssues) {
    assert.ok(issue.screenshot && issue.screenshot.startsWith('screenshots/interaction/'))
    assert.ok(fsSync.existsSync(path.join(res.outDir, issue.screenshot)))
  }
  const samplePng = path.join(shotDir, shots.find((f) => f.startsWith('01-pr6-healthy') && f.includes('-tab-0-1')))
  assert.deepEqual(await readPngDimensions(samplePng), { width: 1920, height: 1080 })

  // 复制代表性截图到 /tmp/pr6-screenshots 便于交付目检留存
  const keepDir = '/tmp/pr6-screenshots'
  await fs.mkdir(keepDir, { recursive: true })
  for (const f of shots) await fs.copyFile(path.join(shotDir, f), path.join(keepDir, f)).catch(() => undefined)
})

test('CLI --interaction-states 与 --no-interaction-states 显式覆盖 config.interactionStates，默认关闭无产物', { timeout: 120_000 }, async () => {
  const tmpCfgDir = await makeOut('pr6-cli-cfg-')
  const cfg = await writeConfig(tmpCfgDir, {
    locales: ['zh-CN'],
    interactionStates: false,
    rules: { 'dom-overflow': 'error' },
  })
  const cliOnOut = path.join(tmpCfgDir, 'on')
  const cliOn = await runQaCli([
    'visual', '--config', cfg, '--interaction-states', '--slides', '2', '--no-reduced-motion', '--out-dir', cliOnOut,
  ], { cwd: FIXTURE, timeout: 120_000 })
  assert.equal(cliOn.status, 1, cliOn.combined)
  const onReport = readReport(cliOnOut)
  assert.ok(onReport.issues.some((i) => i.rule === 'dom-overflow' && i.details?.state === 'tab:溢出页签'))
  assert.equal(onReport.summary.pagesChecked, 1)

  await writeConfig(tmpCfgDir, {
    locales: ['zh-CN'],
    interactionStates: true,
    rules: { 'dom-overflow': 'error' },
  })
  const cliOffOut = path.join(tmpCfgDir, 'off')
  const cliOff = await runQaCli([
    'visual', '--config', cfg, '--no-interaction-states', '--slides', '2', '--no-reduced-motion', '--out-dir', cliOffOut,
  ], { cwd: FIXTURE, timeout: 120_000 })
  assert.equal(cliOff.status, 0, cliOff.combined)
  const offReport = readReport(cliOffOut)
  assert.equal(offReport.issues.filter((i) => i.details?.state).length, 0)
  assert.equal(offReport.details?.interactionStates, undefined)
  assert.equal(fsSync.existsSync(path.join(cliOffOut, 'screenshots', 'interaction')), false)
})

test('computed textWrap 在真实浏览器对标题/正文生效且未改 word-break', { timeout: 60_000 }, async () => {
  const server = await startQaServer({ cwd: FIXTURE })
  let browser
  try {
    browser = await launchEdge()
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
    const page = await context.newPage()
    await page.goto(`${server.url}#/1`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('[data-slidecraft-canvas] .slide__title')
    await page.waitForTimeout(400)
    const computed = await page.evaluate(() => {
      const styleOf = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return null
        const cs = getComputedStyle(el)
        return { textWrap: cs.textWrap, wordBreak: cs.wordBreak }
      }
      return {
        title: styleOf('.slide__title'),
        subtitle: styleOf('.slide__subtitle'),
      }
    })
    await page.screenshot({ path: '/tmp/pr6-screenshots/textwrap-default-theme.png' }).catch(async () => {
      await fs.mkdir('/tmp/pr6-screenshots', { recursive: true })
      await page.screenshot({ path: '/tmp/pr6-screenshots/textwrap-default-theme.png' })
    })
    await context.close()
    assert.deepEqual(computed.title, { textWrap: 'balance', wordBreak: 'normal' })
    assert.deepEqual(computed.subtitle, { textWrap: 'pretty', wordBreak: 'normal' })
  } finally {
    await browser?.close().catch(() => undefined)
    await server.close()
  }
})
