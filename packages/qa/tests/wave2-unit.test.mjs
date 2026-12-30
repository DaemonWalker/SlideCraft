import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { QaReporter } from '../src/reporter.ts'
import {
  applyProbeIssuesToVisualPages,
  applyProbeMeasurementResult,
  canWriteProbeBaseline,
  evaluateProbesAndBaseline,
  findOutOfRangeProbePages,
  findUnmatchedProbePageIds,
  isValidProbePageItem,
  measureProbeInBrowser,
  probeEntryKey,
  validateProbesConfig,
} from '../src/probes.ts'
import { resolveTypographyOptions } from '../src/typography.ts'
import {
  MAX_CONSECUTIVE_NAV_FAILURES,
  nextNavFailureAction,
  prepareTargetPage,
  recoverTargetPage,
  reportNavigationFailure,
} from '../src/navigation-recovery.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-wave2-unit-'))

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

const mkSubDir = (name) => {
  const dir = path.join(tmpRoot, `${name}-${Math.random().toString(36).slice(2, 8)}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}

const makeReporter = (dir, rules = {}) => new QaReporter({
  command: 'probes',
  outDir: path.join(dir, 'reports'),
  config: { rules },
})

test('validateProbesConfig 的 pages 元素白名单与 probeEntryKey 格式保持不变', () => {
  for (const okPages of [undefined, [1], [2, '4', 'concept'], ['01'], ['cover-1', 3]]) {
    const errors = validateProbesConfig([{ name: 'p', selector: '.a', ...(okPages ? { pages: okPages } : {}) }])
    assert.deepEqual(errors, [], `应放行 pages=${JSON.stringify(okPages)}：${errors.join('; ')}`)
  }
  for (const badPages of [[], [0], [-1], ['0'], ['-1'], [1.5], ['4.5'], [''], ['   '], [' cover'], ['cover '], [true], [null], [{}]]) {
    const errors = validateProbesConfig([{ name: 'p', selector: '.a', pages: badPages }])
    assert.ok(errors.some((e) => e.includes('pages')), `应拒绝 pages=${JSON.stringify(badPages)}`)
  }
  assert.equal(isValidProbePageItem('4'), true)
  assert.equal(isValidProbePageItem('0'), false)
  assert.equal(probeEntryKey({ locale: 'zh-CN', pageIndex: 2, pageId: 'concept', probe: 'title' }), 'zh-CN#2:concept:title')
})

test('probe pages 越界与字符串 pageId 未匹配纯函数', () => {
  const probes = [
    { name: 'a', selector: '.a', pages: [1, 4, '5', 0] },
    { name: 'b', selector: '.b', pages: ['cover', 'missing-id', 2] },
    { name: 'c', selector: '.c' },
  ]
  const oor = findOutOfRangeProbePages(probes, 3)
  assert.deepEqual(oor.map((x) => [x.probeName, x.pageNumber]), [['a', 4], ['a', 5], ['a', 0]])

  const unmatched = findUnmatchedProbePageIds(probes, ['cover', 'detail', 'summary'])
  assert.deepEqual(unmatched, [{ probeName: 'b', pageId: 'missing-id' }])
  assert.deepEqual(findUnmatchedProbePageIds(probes, ['cover', 'detail', 'summary', 'missing-id']), [])
})

test('resolveTypographyOptions 返回 enabled 且 overrides 优先于 config', () => {
  assert.equal(resolveTypographyOptions({}).enabled, false)
  assert.equal(resolveTypographyOptions({ enabled: true }).enabled, true)
  assert.equal(resolveTypographyOptions({ enabled: true }, { enabled: false }).enabled, false)
  assert.equal(resolveTypographyOptions({ enabled: false }, { enabled: true }).enabled, true)
  assert.equal(typeof resolveTypographyOptions().enabled, 'boolean')
})

test('measureProbeInBrowser 区分 CSS 语法错误、canvas 缺失与普通未命中（纯 fake DOM）', () => {
  const prevDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const mkRect = (top, left, width, height) => ({ top, left, width, height, right: left + width, bottom: top + height })
  const canvasRect = mkRect(0, 0, 1920, 1080)
  const boxRect = mkRect(100, 50, 200, 80)
  const anchorRect = mkRect(20, 10, 100, 30)
  const syntaxError = new Error("Failed to execute 'querySelector': '::bad' is not a valid selector.")
  syntaxError.name = 'SyntaxError'

  const makeFakeDocument = (hasCanvas) => {
    const canvas = hasCanvas
      ? {
          getBoundingClientRect: () => canvasRect,
          querySelector: (sel) => {
            if (sel === '::bad' || sel === '.bad[') throw syntaxError
            if (sel === '.box') return { getBoundingClientRect: () => boxRect }
            if (sel === '.anchor') return { getBoundingClientRect: () => anchorRect }
            return null
          },
        }
      : null
    return { querySelector: (sel) => (sel === '[data-slidecraft-canvas]' ? canvas : null) }
  }

  try {
    globalThis.document = makeFakeDocument(false)
    const noCanvas = measureProbeInBrowser({ probeName: 'p', selector: '::bad', fields: ['top'], spacings: [] })
    assert.equal(noCanvas.found, false)
    assert.equal(noCanvas.canvasMissing, true)
    assert.equal(Boolean(noCanvas.selectorInvalid), false)

    globalThis.document = makeFakeDocument(true)
    const badMain = measureProbeInBrowser({ probeName: 'p', selector: '::bad', fields: ['top'], spacings: [] })
    assert.equal(badMain.found, false)
    assert.equal(badMain.selectorInvalid, true)
    assert.match(badMain.selectorError, /not a valid selector/)
    const mainRecord = applyProbeMeasurementResult(
      { probe: 'p', selector: '::bad', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: {} },
      badMain,
    )
    assert.equal(mainRecord.errorKind, 'selector-invalid')

    const missingMain = measureProbeInBrowser({ probeName: 'p', selector: '.absent', fields: ['top'], spacings: [] })
    assert.equal(missingMain.found, false)
    assert.equal(Boolean(missingMain.selectorInvalid), false)
    const missRec = applyProbeMeasurementResult(
      { probe: 'p', selector: '.absent', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: {} },
      missingMain,
    )
    assert.equal(missRec.errorKind, 'selector-not-found')

    const mixedSpacing = measureProbeInBrowser({
      probeName: 'p',
      selector: '.box',
      fields: ['top', 'height'],
      spacings: [
        { key: 'spacing', selector: '.anchor', axis: 'vertical' },
        { key: 'spacing.bad', selector: '.bad[', axis: 'vertical' },
        { key: 'spacing.miss', selector: '.no-anchor', axis: 'vertical' },
      ],
    })
    assert.equal(mixedSpacing.found, true)
    assert.deepEqual(mixedSpacing.spacingMissing, ['.no-anchor'])
    assert.equal(mixedSpacing.spacingInvalid.length, 1)
    assert.equal(mixedSpacing.spacingInvalid[0].selector, '.bad[')
    assert.equal(mixedSpacing.values.spacing, 50)
    const spRecord = applyProbeMeasurementResult(
      { probe: 'p', selector: '.box', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: mixedSpacing.values },
      mixedSpacing,
    )
    assert.equal(spRecord.errorKind, 'spacing-invalid')
    assert.equal(spRecord.missingSelector, '.bad[')
  } finally {
    if (prevDocument) Object.defineProperty(globalThis, 'document', prevDocument)
    else delete globalThis.document
  }
})

test('evaluateProbesAndBaseline：probe-selector-changed 归因、rules 可调、compare 不改基线、update 写新 selector', async () => {
  const dir = mkSubDir('selector-changed')
  const baselineFile = path.join(dir, 'qa-baseline.json')
  const baseData = {
    version: 1,
    updatedAt: new Date().toISOString(),
    tolerancePx: 2,
    entries: {
      'zh-CN#1:cover:box': {
        probe: 'box', selector: '.old-box', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: { top: 10 },
      },
    },
  }
  await fsp.writeFile(baselineFile, JSON.stringify(baseData, null, 2), 'utf8')
  const originalText = await fsp.readFile(baselineFile, 'utf8')
  const mkRecord = (selector = '.new-box', top = 99) => ({
    probe: 'box', selector, pageId: 'cover', pageIndex: 1, locale: 'zh-CN', screenshot: 'shots/1.png', values: { top },
  })

  const r1 = makeReporter(dir)
  const res1 = await evaluateProbesAndBaseline({
    reporter: r1, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
    measured: [mkRecord()], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(res1.mismatchCount, 1)
  const changedIssues = r1.issues.filter((i) => i.rule === 'probe-selector-changed')
  assert.equal(changedIssues.length, 1)
  assert.equal(r1.issues.some((i) => i.rule === 'probe-baseline-mismatch'), false)
  assert.equal(changedIssues[0].severity, 'error')
  assert.equal(changedIssues[0].selector, '.new-box')
  assert.equal(changedIssues[0].pageId, 'cover')
  assert.equal(changedIssues[0].screenshot, 'shots/1.png')
  assert.equal(changedIssues[0].details.baselineSelector, '.old-box')
  assert.equal(changedIssues[0].details.currentSelector, '.new-box')
  assert.deepEqual(changedIssues[0].details.baseline, { top: 10 })
  assert.equal(r1.buildReport().ok, false)
  assert.equal(await fsp.readFile(baselineFile, 'utf8'), originalText)

  const rWarn = makeReporter(dir, { 'probe-selector-changed': 'warning' })
  await evaluateProbesAndBaseline({
    reporter: rWarn, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
    measured: [mkRecord()], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(rWarn.issues.find((i) => i.rule === 'probe-selector-changed')?.severity, 'warning')
  assert.equal(rWarn.buildReport().ok, true)

  const rOff = makeReporter(dir, { 'probe-selector-changed': 'off' })
  await evaluateProbesAndBaseline({
    reporter: rOff, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
    measured: [mkRecord()], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(rOff.issues.length, 0)
  assert.equal(rOff.buildReport().ok, true)

  const rUpd = makeReporter(dir)
  const resUpd = await evaluateProbesAndBaseline({
    reporter: rUpd, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
    measured: [mkRecord()], probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(resUpd.baselineUpdated, true)
  const updated = JSON.parse(await fsp.readFile(baselineFile, 'utf8'))
  assert.equal(updated.version, 1)
  assert.equal(updated.entries['zh-CN#1:cover:box'].selector, '.new-box')
  assert.equal(rUpd.issues.some((i) => i.rule === 'probe-selector-changed'), false)
})

test('evaluateProbesAndBaseline：selector-invalid / spacing-invalid 不可屏蔽并拒绝写基线；spacing-not-found 保持可调', async () => {
  const dir = mkSubDir('selector-invalid')
  const baselineFile = path.join(dir, 'qa-baseline.json')
  await fsp.writeFile(baselineFile, JSON.stringify({ version: 1, updatedAt: 'x', tolerancePx: 2, entries: {} }), 'utf8')
  const originalText = await fsp.readFile(baselineFile, 'utf8')
  const base = { probe: 'p', selector: '::bad', pageId: 'cover', pageIndex: 1, locale: 'zh-CN', values: {} }

  assert.equal(canWriteProbeBaseline({ measured: [{ ...base, errorKind: 'selector-invalid' }] }).ok, false)
  assert.equal(canWriteProbeBaseline({ measured: [{ ...base, errorKind: 'spacing-invalid' }] }).ok, false)

  // 比较模式：bypassRules 使 rules.off 与 warning 均无法屏蔽
  const rCmp = makeReporter(dir, { 'probe-selector-invalid': 'off' })
  await evaluateProbesAndBaseline({
    reporter: rCmp, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
    measured: [{ ...base, errorKind: 'selector-invalid', selectorErrorMessage: 'SyntaxError: invalid' }],
    probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  const mainIssue = rCmp.issues.find((i) => i.rule === 'probe-selector-invalid')
  assert.ok(mainIssue)
  assert.equal(mainIssue.severity, 'error')
  assert.match(mainIssue.message, /探针选择器语法错误/)
  assert.match(mainIssue.message, /::bad/)
  assert.match(mainIssue.message, /SyntaxError: invalid/)
  assert.equal(mainIssue.selector, '::bad')
  assert.equal(mainIssue.details.mainSelector, '::bad')
  assert.equal(mainIssue.details.spacingSelector, null)
  assert.equal(mainIssue.details.probe, 'p')
  assert.equal(rCmp.issues.some((i) => i.rule === 'probe-baseline-missing-entry'), false)
  assert.equal(rCmp.buildReport().ok, false)
  assert.equal(await fsp.readFile(baselineFile, 'utf8'), originalText)

  // update 模式：spacing 语法错也发 probe-selector-invalid 并拒绝写入
  const rUpd = makeReporter(dir, { 'probe-selector-invalid': 'off', 'probe-baseline-write-refused': 'off' })
  const resUpd = await evaluateProbesAndBaseline({
    reporter: rUpd, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: true,
    measured: [{ ...base, selector: '.box', errorKind: 'spacing-invalid', missingSelector: '.bad[', selectorErrorMessage: 'bad spacing' }],
    probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
  })
  assert.equal(resUpd.baselineUpdated, false)
  const spIssue = rUpd.issues.find((i) => i.rule === 'probe-selector-invalid')
  assert.ok(spIssue)
  assert.equal(spIssue.selector, '.bad[')
  assert.equal(spIssue.details.mainSelector, '.box')
  assert.equal(spIssue.details.spacingSelector, '.bad[')
  assert.equal(spIssue.details.errorMessage, 'bad spacing')
  assert.equal(rUpd.buildReport().ok, false)
  assert.equal(await fsp.readFile(baselineFile, 'utf8'), originalText)

  // spacing-not-found 是普通规则：selector 为缺失 spacing 选择器，details 含 mainSelector，rules.off 可关
  const rSpOff = makeReporter(dir, { 'probe-spacing-selector-not-found': 'off' })
  const rSpOn = makeReporter(dir)
  for (const rep of [rSpOff, rSpOn]) {
    await evaluateProbesAndBaseline({
      reporter: rep, cwd: dir, baselineFile, tolerancePx: 2, updateBaseline: false,
      measured: [{ ...base, selector: '.box', errorKind: 'spacing-not-found', missingSelector: '.no-ref' }],
      probeCount: 1, targetLocales: ['zh-CN'], targetSlideNumbers: [1], partialScope: false,
    })
  }
  assert.equal(rSpOff.issues.some((i) => i.rule === 'probe-spacing-selector-not-found'), false)
  const spMissIssue = rSpOn.issues.find((i) => i.rule === 'probe-spacing-selector-not-found')
  assert.equal(spMissIssue.selector, '.no-ref')
  assert.equal(spMissIssue.details.mainSelector, '.box')
  assert.equal(spMissIssue.details.spacingSelector, '.no-ref')
  assert.equal(spMissIssue.details.probe, 'p')
})

test('applyProbeIssuesToVisualPages 只回写匹配 visual 行且不改变 pagesChecked 口径', () => {
  const dir = mkSubDir('page-writeback')
  const reporter = makeReporter(dir)
  reporter.addPage({ pageId: 'cover', slideId: 'cover', pageIndex: 1, locale: 'zh-CN', phase: 'visual', ok: true, issueCount: 0, warningCount: 0 })
  reporter.addPage({ pageId: 'detail', slideId: 'detail', pageIndex: 2, locale: 'zh-CN', phase: 'visual', ok: false, issueCount: 1, warningCount: 2 })
  reporter.addPage({ pageId: 'cover', slideId: 'cover', pageIndex: 1, locale: 'zh-CN', phase: 'typography', ok: true, issueCount: 0 })
  reporter.addPage({ pageId: 'cover', slideId: 'cover', pageIndex: 1, locale: 'zh-CN', phase: 'reduced-motion', ok: true, issueCount: 0 })
  const beforeReport = reporter.buildReport()
  const pagesBeforeLen = reporter.pages.length

  applyProbeIssuesToVisualPages(reporter.pages, [
    { severity: 'error', rule: 'probe-baseline-mismatch', phase: 'probes', message: 'm1', pageId: 'cover', pageIndex: 1, locale: 'zh-CN' },
    { severity: 'warning', rule: 'probe-baseline-mismatch', phase: 'probes', message: 'w1', pageId: 'cover', pageIndex: 1, locale: 'zh-CN' },
    { severity: 'warning', rule: 'probe-baseline-mismatch', phase: 'probes', message: 'w2', pageId: 'cover', pageIndex: 1, locale: 'zh-CN' },
    // 文件级无页信息 issue 不硬塞
    { severity: 'error', rule: 'probe-baseline-file-missing', phase: 'probes', message: 'file' },
    // phase 非 probes 不回写
    { severity: 'error', rule: 'slide-overflow', phase: 'visual', message: 'ov', pageId: 'cover', pageIndex: 1, locale: 'zh-CN' },
  ])

  assert.equal(reporter.pages.length, pagesBeforeLen)
  const visualP1 = reporter.pages[0]
  assert.equal(visualP1.ok, false)
  assert.equal(visualP1.issueCount, 1)
  assert.equal(visualP1.warningCount, 2)
  const visualP2 = reporter.pages[1]
  assert.equal(visualP2.ok, false)
  assert.equal(visualP2.issueCount, 1)
  assert.equal(visualP2.warningCount, 2)
  assert.equal(reporter.pages[2].ok, true)
  assert.equal(reporter.pages[2].issueCount, 0)
  assert.equal(reporter.pages[3].ok, true)
  assert.equal(reporter.buildReport().summary.pagesChecked, beforeReport.summary.pagesChecked)
  assert.equal(reporter.buildReport().summary.pagesChecked, 2)
})

const makeFakeNavPage = (opts = {}) => {
  const calls = { goto: [], hashSets: [], selectors: [] }
  const page = {
    url: () => opts.currentUrl ?? 'http://127.0.0.1:3000/#/1',
    evaluate: async (fn, arg) => {
      const src = String(fn)
      if (src.includes('documentElement.lang')) {
        if (opts.failLangEval) throw new Error('lang evaluate failed')
        return opts.lang ?? 'zh-CN'
      }
      if (src.includes('window.location.hash')) {
        if (opts.failHashSet) throw new Error('hash assignment failed')
        calls.hashSets.push(arg)
        return undefined
      }
      if (src.includes('slidecraft-qa-capture-style')) return true
      return 'cover'
    },
    waitForFunction: async () => {
      if (opts.failWaitForFunction) throw new Error('waitForFunction timeout after 10000ms')
      return undefined
    },
    waitForSelector: async (sel) => {
      calls.selectors.push(sel)
      if (opts.failWaitSelector) throw new Error('canvas not found after reload')
      return null
    },
    goto: async (url) => {
      calls.goto.push(url)
      if (opts.failGoto) throw new Error('goto failed')
      return null
    },
    locator: (sel) => ({
      first: () => ({ screenshot: async () => { throw new Error('screenshot hung') }, _sel: sel }),
      screenshot: async () => { throw new Error('screenshot hung') },
    }),
  }
  return { page, calls }
}

test('QA-7 prepareTargetPage 区分 navigation-failed 与 locale-switch-failed，reportNavigationFailure 不可屏蔽且不伪造 pageId', async () => {
  const okNav = await prepareTargetPage(makeFakeNavPage({}).page, 2, 'zh-CN')
  assert.deepEqual(okNav, { ok: true, slideId: 'cover' })

  const badNav = await prepareTargetPage(makeFakeNavPage({ failWaitForFunction: true }).page, 3, 'zh-CN')
  assert.equal(badNav.ok, false)
  assert.equal(badNav.rule, 'navigation-failed')
  assert.match(String(badNav.error?.message), /waitForFunction timeout/)

  const badLocale = await prepareTargetPage(makeFakeNavPage({ failLangEval: true }).page, 4, 'en')
  assert.equal(badLocale.ok, false)
  assert.equal(badLocale.rule, 'locale-switch-failed')
  assert.match(String(badLocale.error?.message), /lang evaluate failed/)

  const dir = mkSubDir('nav-report')
  const reporter = makeReporter(dir, { 'navigation-failed': 'off', 'locale-switch-failed': 'off' })
  reportNavigationFailure({
    reporter, rule: badNav.rule, phase: 'visual', pageIndex: 3, locale: 'zh-CN', error: badNav.error, screenshot: undefined,
  })
  reportNavigationFailure({
    reporter, rule: badLocale.rule, phase: 'offline', pageIndex: 4, locale: 'en', error: badLocale.error, screenshot: undefined,
  })
  assert.equal(reporter.issues.length, 2)
  for (const issue of reporter.issues) {
    assert.equal(issue.severity, 'error')
    assert.equal('pageId' in issue, false)
    assert.equal('slideId' in issue, false)
    assert.equal('screenshot' in issue, false)
    assert.ok(issue.pageIndex === 3 || issue.pageIndex === 4)
  }
  assert.equal(reporter.issues[0].phase, 'visual')
  assert.equal(reporter.issues[1].phase, 'offline')
  assert.equal(reporter.issues[1].message.includes('pageIndex=4'), true)
  assert.equal(reporter.issues[1].message.includes('locale=en'), true)
  assert.equal(reporter.pages.length, 0)
  assert.equal(reporter.buildReport().ok, false)
  assert.equal(reporter.buildReport().summary.pagesChecked, 0)
})

test('QA-7 有界恢复策略与 recoverTargetPage 整页重载恢复（含失败兜底）', async () => {
  assert.equal(MAX_CONSECUTIVE_NAV_FAILURES, 3)
  assert.equal(nextNavFailureAction({ consecutiveFailures: 1, hasNextPage: true, signalAborted: false }), 'reload')
  assert.equal(nextNavFailureAction({ consecutiveFailures: 2, hasNextPage: true, signalAborted: false }), 'reload')
  assert.equal(nextNavFailureAction({ consecutiveFailures: 3, hasNextPage: true, signalAborted: false }), 'break-locale')
  assert.equal(nextNavFailureAction({ consecutiveFailures: 1, hasNextPage: false, signalAborted: false }), 'advance')
  assert.equal(nextNavFailureAction({ consecutiveFailures: 1, hasNextPage: true, signalAborted: true }), 'rethrow')

  const okFake = makeFakeNavPage({})
  const recovered = await recoverTargetPage(okFake.page, 'http://127.0.0.1:3000/?q=1#/3', 'zh-CN')
  assert.equal(recovered, true)
  assert.deepEqual(okFake.calls.goto, ['http://127.0.0.1:3000/?q=1#/3'])
  assert.ok(okFake.calls.selectors.includes('[data-slidecraft-canvas]'))

  const badGoto = makeFakeNavPage({ failGoto: true })
  assert.equal(await recoverTargetPage(badGoto.page, 'http://127.0.0.1:3000/#/2', 'zh-CN'), false)
  const badWait = makeFakeNavPage({ failWaitSelector: true })
  assert.equal(await recoverTargetPage(badWait.page, 'http://127.0.0.1:3000/#/2', 'zh-CN'), false)

  const cssFake = makeFakeNavPage({})
  // hasStyle=true 跳过 addStyleTag；若返回 false 且无 addStyleTag 则 catch 返回 false，证明异常不外抛
  cssFake.page.evaluate = async (fn) => (String(fn).includes('slidecraft-qa-capture-style') ? false : 'zh-CN')
  assert.equal(await recoverTargetPage(cssFake.page, 'http://127.0.0.1:3000/#/2', 'zh-CN'), false)
})
