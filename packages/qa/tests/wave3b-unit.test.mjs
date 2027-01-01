import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

import * as probesMod from '../src/probes.ts'
import * as contentCheckMod from '../src/content-check.ts'
import * as contentEntryMod from '../src/content-entry.ts'
import * as indexMod from '../src/index.ts'
import * as visitorMod from '../src/page-visitor.ts'
import { measureDataOverflowInBrowser, measureDomOverflowInBrowser } from '../src/metrics.ts'
import { QaReporter } from '../src/reporter.ts'
import {
  canWriteProbeBaseline,
  validateProbesConfig,
  probeEntryKey,
  isValidProbePageItem,
  normalizeProbeSpacings,
} from '../src/probes.ts'
import {
  compareProbeMeasurementsToBaseline,
  mergePartialBaselineEntries,
  recordsToBaselineEntries,
} from '../src/probes/baseline.ts'
import {
  findStaticSlideDensities,
  formatContentIssue,
  resolveDeckExport,
  validateDeckDefinition,
  REPO_ROOT,
} from '../src/content-check.ts'
import {
  createPageScreenshotter,
  handleSlideNavigationFailure,
  probeDeckRuntimeInfo,
  withLocalePageSession,
} from '../src/page-visitor.ts'

const tmpDirs = []
const makeTmpDir = async (prefix) => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), prefix))
  tmpDirs.push(dir)
  return dir
}

test.after(async () => {
  for (const dir of tmpDirs) await fsp.rm(dir, { recursive: true, force: true }).catch(() => undefined)
})

const EXPECTED_EXPORTS = {
  probes: [
    'DEFAULT_BASELINE_FILE', 'DEFAULT_PROBE_FIELDS', 'DEFAULT_PROBE_TOLERANCE_PX',
    'applyProbeIssuesToVisualPages', 'applyProbeMeasurementResult', 'canWriteProbeBaseline',
    'evaluateProbesAndBaseline', 'findOutOfRangeProbePages', 'findUnmatchedProbePageIds',
    'isProbeApplicableToPage', 'isValidProbePageItem', 'measureProbeInBrowser',
    'normalizeProbeSpacings', 'probeEntryKey', 'resolveBaselineFilePath', 'validateProbesConfig',
  ],
  contentCheck: [
    'DECK_THEMES', 'DEFAULT_CONTENT_ENTRIES', 'DEFAULT_CONTENT_ENTRY', 'REPO_ROOT',
    'SLIDE_DENSITIES', 'SUPPORTED_LOCALES', 'checkDeckContent', 'createContentCheckServer',
    'findStaticSlideDensities', 'formatContentIssue', 'resolveDeckExport', 'validateDeckDefinition',
  ],
  contentEntry: [
    'DECK_THEMES', 'DEFAULT_CONTENT_ENTRIES', 'DEFAULT_CONTENT_ENTRY', 'REPO_ROOT',
    'SLIDE_DENSITIES', 'SUPPORTED_LOCALES', 'checkDeckContent', 'createContentCheckServer',
    'formatContentIssue', 'resolveDeckExport', 'runContentCli', 'runContentCommand', 'validateDeckDefinition',
  ],
  index: [
    'QaConfigError', 'QaSetupError', 'buildSnapshotData', 'checkDeckContent', 'diffSnapshots',
    'engineeringBlueprintTypographyProfile', 'findForbiddenHtmlMarkers', 'findForbiddenModules',
    'findMatchingAllowRule', 'formatContentIssue', 'isHelpDialogOpen', 'isLanguageMenuOpen',
    'isNotesDialogOpen', 'isOverviewDialogOpen', 'launchEdge', 'loadQaConfig', 'matchesAllowPath',
    'moduleGraphGuard', 'resolveTypographyOptions', 'runCli', 'runContentCli', 'runContentCommand',
    'runOfflineCommand', 'runProbesCommand', 'runSheetsCommand', 'runSmokeCommand', 'runSnapshotCommand',
    'runVerifySnapshotCommand', 'runVisualCommand', 'settlePage', 'startQaServer', 'strictRules', 'toLogicalRect',
    'validateDeckDefinition', 'validateQaConfig',
  ],
}

test('probes/content-check/content-entry/index facade 值导出键集合与基线完全一致', async () => {
  const freshProbes = await import('../src/probes.ts')
  const freshContent = await import('../src/content-check.ts')
  assert.deepEqual(Object.keys(probesMod).sort(), EXPECTED_EXPORTS.probes)
  assert.deepEqual(Object.keys(freshProbes).sort(), EXPECTED_EXPORTS.probes)
  assert.deepEqual(Object.keys(contentCheckMod).sort(), EXPECTED_EXPORTS.contentCheck)
  assert.deepEqual(Object.keys(freshContent).sort(), EXPECTED_EXPORTS.contentCheck)
  assert.deepEqual(Object.keys(contentEntryMod).sort(), EXPECTED_EXPORTS.contentEntry)
  assert.deepEqual(Object.keys(indexMod).sort(), EXPECTED_EXPORTS.index)

  for (const name of EXPECTED_EXPORTS.probes) {
    assert.notEqual(typeof probesMod[name], 'undefined', `probes 缺少 ${name}`)
  }
  assert.equal(typeof probesMod.measureProbeInBrowser, 'function')
  assert.equal(typeof probesMod.evaluateProbesAndBaseline, 'function')
  assert.equal(typeof contentCheckMod.findStaticSlideDensities, 'function')
  assert.equal(typeof contentCheckMod.validateDeckDefinition, 'function')
  assert.equal(typeof contentCheckMod.checkDeckContent, 'function')

  const qaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const repoRoot = path.resolve(qaDir, '../..')
  assert.equal(path.resolve(REPO_ROOT), repoRoot)
  assert.equal(contentCheckMod.DEFAULT_CONTENT_ENTRY, path.join(repoRoot, 'decks/demo/index.ts'))
  assert.deepEqual(contentCheckMod.DEFAULT_CONTENT_ENTRIES, [
    path.join(repoRoot, 'decks/demo/index.ts'),
    path.join(repoRoot, 'decks/blueprint/index.ts'),
  ])

  const probesSrc = fs.readFileSync(path.join(qaDir, 'src/probes.ts'), 'utf8')
  const contentSrc = fs.readFileSync(path.join(qaDir, 'src/content-check.ts'), 'utf8')
  for (const src of [probesSrc, contentSrc]) {
    assert.ok(!src.includes('export *'), 'facade 不得使用 export *')
  }
})

const runSerialized = (fn, sandbox, ...args) => {
  const ctx = vm.createContext({ Error, ...sandbox })
  const fnInVm = vm.runInContext(`(${fn.toString()})`, ctx)
  return fnInVm(...args)
}

test('measureProbeInBrowser 经 fn.toString() 序列化后在 vm 沙箱自包含执行', () => {
  const missingCanvas = runSerialized(probesMod.measureProbeInBrowser, {
    document: { querySelector: () => null },
  }, { probeName: 'p', selector: '.x', fields: ['top'], spacings: [] })
  assert.deepEqual({ ...missingCanvas, values: { ...missingCanvas.values } }, { found: false, canvasMissing: true, values: {} })

  const canvas = {
    getBoundingClientRect: () => ({ top: 100, left: 50, right: 1970, bottom: 1180, width: 1920, height: 1080 }),
    querySelector: (sel) => {
      if (sel === '.target') {
        return { getBoundingClientRect: () => ({ top: 160, left: 110, right: 310, bottom: 210, width: 200, height: 50 }) }
      }
      if (sel === '.ref') {
        return { getBoundingClientRect: () => ({ top: 20, left: 0, right: 80, bottom: 60, width: 80, height: 40 }) }
      }
      return null
    },
  }
  const measured = runSerialized(probesMod.measureProbeInBrowser, {
    document: { querySelector: (sel) => (sel === '[data-slidecraft-canvas]' ? canvas : null) },
  }, {
    probeName: 'title',
    selector: '.target',
    fields: ['top', 'left', 'width', 'height'],
    spacings: [{ key: 'spacing', selector: '.ref', axis: 'vertical' }],
  })
  assert.equal(measured.found, true)
  assert.deepEqual({ ...measured.values }, { top: 60, left: 60, width: 200, height: 50, spacing: 100 })

  const invalid = runSerialized(probesMod.measureProbeInBrowser, {
    document: {
      querySelector: (sel) => (sel === '[data-slidecraft-canvas]' ? {
        ...canvas,
        querySelector: () => { throw new Error('bad selector') },
      } : null),
    },
  }, { probeName: 'bad', selector: '[[', fields: ['top'], spacings: [] })
  assert.equal(invalid.found, false)
  assert.equal(invalid.selectorInvalid, true)
  assert.equal(invalid.selectorError, 'bad selector')
})

test('metrics 浏览器函数在 vm 沙箱早退与纯计算分支均无外部闭包引用', () => {
  const empty = runSerialized(measureDataOverflowInBrowser, {
    document: { querySelectorAll: () => [] },
  }, { maxOffenders: 10 })
  assert.deepEqual({ ...empty, items: [...empty.items] }, { count: 0, items: [] })

  const canvasRect = { top: 0, left: 0, right: 1920, bottom: 1080, width: 1920, height: 1080 }
  const canvas = { tagName: 'DIV', className: 'canvas', children: [], parentElement: null, getBoundingClientRect: () => canvasRect }
  const hostRect = { top: 0, left: 0, right: 400, bottom: 200, width: 400, height: 200 }
  const childRect = { top: 10, left: 350, right: 500, bottom: 60, width: 150, height: 50 }
  const child = {
    tagName: 'SPAN', className: 'inner', textContent: '  超出文字  ', parentElement: null, children: [],
    getBoundingClientRect: () => childRect,
  }
  const host = {
    tagName: 'DIV', className: 'box', clientWidth: 400, clientHeight: 200, scrollWidth: 500, scrollHeight: 200,
    getBoundingClientRect: () => hostRect,
    closest: () => canvas,
    querySelectorAll: () => [child],
  }
  canvas.children = [host]
  host.parentElement = canvas
  child.parentElement = host
  host.children = [child]

  const overflow = runSerialized(measureDataOverflowInBrowser, {
    document: { querySelectorAll: () => [host] },
    window: { getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) },
  }, { maxOffenders: 5 })
  assert.equal(overflow.count, 1)
  assert.equal(overflow.items.length, 1)
  assert.equal(overflow.items[0].offenders.length, 1)
  assert.equal(overflow.items[0].offenders[0].overflowPx.right, 100)
  assert.equal(overflow.items[0].offenders[0].text, '超出文字')

  const noCanvasDom = runSerialized(measureDomOverflowInBrowser, {
    document: { querySelector: () => null },
  }, { excludeSelectors: [] })
  assert.deepEqual(Array.from(noCanvasDom), [])
})

test('probe 纯配置、纯 baseline diff 与合并 helper 行为不变', () => {
  assert.deepEqual(validateProbesConfig([{ name: 'p', selector: '.a', pages: [1, '2', 'cover'], spacing: { selector: '.s', axis: 'horizontal' } }]), [])
  assert.ok(validateProbesConfig([{ name: 'p', selector: '.a', pages: [0] }]).length === 1)
  assert.equal(isValidProbePageItem('01'), true)
  assert.equal(probeEntryKey({ locale: 'zh-CN', pageIndex: 2, pageId: 'a', probe: 'p' }), 'zh-CN#2:a:p')
  assert.deepEqual(normalizeProbeSpacings({ name: 'p', selector: '.a', spacing: { selector: '.b' } }), [
    { key: 'spacing', selector: '.b', axis: 'vertical' },
  ])
  assert.equal(canWriteProbeBaseline({ measured: [{ probe: 'p', selector: '.a', pageId: 'a', pageIndex: 1, locale: 'zh-CN', values: {} }] }).ok, true)

  const baseEntry = (values) => ({ probe: 'p', selector: '.old', pageId: 'a', pageIndex: 1, locale: 'zh-CN', values })
  const base = (entries) => ({ version: 1, updatedAt: '', tolerancePx: 2, entries })
  const record = (extra) => ({ probe: 'p', selector: '.old', pageId: 'a', pageIndex: 1, locale: 'zh-CN', values: { top: 100 }, ...extra })

  const cmp = compareProbeMeasurementsToBaseline(base({
    'zh-CN#1:a:p': baseEntry({ top: 98, left: 10 }),
    'zh-CN#2:b:p': baseEntry({ top: 0 }),
  }), [
    record({}),
    record({ pageId: 'b', pageIndex: 2, values: { top: 50 } }),
    record({ pageId: 'missing', selector: '.m' }),
    record({ selector: '.new' }),
    record({ probe: 'err', errorKind: 'spacing-not-found', missingSelector: '.ref' }),
  ], 2)
  // 第 1 条 top delta=2 容差内，但 baseline 有 left=10 当前缺失 → left mismatch 1 条
  // 第 2 条 pageId=b 但 key 相同（pageIndex=2,pageId=b → key zh-CN#2:b:p）命中 selector '.old'，top delta=50 → 1 条
  assert.deepEqual(cmp.issues.map((d) => d.issue.rule), [
    'probe-baseline-mismatch',
    'probe-baseline-mismatch',
    'probe-baseline-missing-entry',
    'probe-selector-changed',
    'probe-spacing-selector-not-found',
  ])
  assert.equal(cmp.mismatchCount, 5)
  assert.equal(cmp.comparedCount, 4)
  assert.equal(cmp.issues[4].options, undefined)
  assert.deepEqual(cmp.issues[0].options, undefined)

  const entries = recordsToBaselineEntries([record({ values: { top: 120 } })])
  const merged = mergePartialBaselineEntries(
    { 'other': { ...baseEntry({ top: 1 }), locale: 'en' }, 'zh-CN#1:a:p': baseEntry({ top: 1 }) },
    entries,
    ['zh-CN'],
    [1],
  )
  assert.deepEqual(Object.keys(merged), ['other', 'zh-CN#1:a:p'])
  assert.equal(merged['zh-CN#1:a:p'].values.top, 120)
})

test('content-check 纯规则、静态 density 扫描、导出解析与格式化行为不变', () => {
  const validDeck = {
    id: 'course-1',
    messages: { 'zh-CN': { title: '标题' } },
    slides: [{ id: 's1', component: {}, content: { 'zh-CN': { title: 'T', section: 'S' } } }],
  }
  assert.deepEqual(validateDeckDefinition(validDeck), [])

  const bad = validateDeckDefinition({
    id: 'a.b', theme: 'weird', defaultLocale: 'fr', messages: {}, slides: [],
  }, { file: 'deck.ts' })
  assert.deepEqual(bad.map((i) => i.rule), [
    'invalid-deck-id', 'invalid-theme', 'invalid-default-locale', 'deck-title-missing', 'slides-empty',
  ])
  const nonObjMessages = validateDeckDefinition({ id: 'ok', messages: null, slides: [1] })
  assert.ok(nonObjMessages.some((i) => i.rule === 'messages-invalid'))
  assert.ok(bad.every((i) => i.file === 'deck.ts' && typeof i.suggestion === 'string'))

  const densities = findStaticSlideDensities(`
    <script setup>const x = '<Slide density="script-bad" />'</script>
    <template>
      <Slide title="包含 > 引号" density="compact" />
      <Slide :density="'full'">body</Slide>
      <Slide :density="computedDensity" density="low"></Slide>
      <!-- <Slide density="comment-bad" /> -->
    </template>
  `)
  assert.deepEqual(densities, [
    { density: 'compact', isBound: false },
    { density: 'full', isBound: true },
    { density: 'low', isBound: true },
  ])

  const def = { slides: [1] }
  assert.equal(resolveDeckExport({ default: def }), def)
  assert.equal(resolveDeckExport({ named: def }), def)
  assert.equal(resolveDeckExport({ default: 'bad', named: def }), undefined)

  assert.equal(formatContentIssue(bad[0]), [
    '[invalid-deck-id]', 'file=deck.ts', `pageId=${bad[0].slideId}`, `locale=${bad[0].locale}`,
    'path=deck.id', `- ${bad[0].message}`, `修复建议：${bad[0].suggestion}`,
  ].join(' '))
})

test('page-visitor 模块可直接由 Node 加载，probeDeckRuntimeInfo 管理临时 context 生命周期', async () => {
  const mod = await import('../src/page-visitor.ts')
  for (const name of ['probeDeckRuntimeInfo', 'withLocalePageSession', 'handleSlideNavigationFailure', 'createPageScreenshotter', 'installOfflineRouteGuard']) {
    assert.equal(typeof mod[name], 'function', `page-visitor 缺少 ${name}`)
  }

  const events = []
  const makeBrowser = (failGoto = false) => ({
    newContext: async (opts) => {
      events.push(['newContext', opts])
      return {
        addInitScript: async () => {},
        route: async () => {},
        newPage: async () => ({
          goto: async (url, opts2) => {
            events.push(['goto', url, opts2])
            if (failGoto) throw new Error('goto failed')
          },
          waitForSelector: async () => {},
          waitForFunction: async () => {},
          evaluate: async () => ({ slideCount: 4, locales: ['zh-CN', 'en'], defaultLocale: 'zh-CN' }),
        }),
        close: async () => { events.push(['close']) },
      }
    },
  })

  const info = await probeDeckRuntimeInfo({
    browser: makeBrowser(),
    baseUrl: 'http://127.0.0.1:1234/',
    query: 'foo=bar',
    viewport: { width: 1920, height: 1080 },
  })
  assert.deepEqual(info, { slideCount: 4, locales: ['zh-CN', 'en'], defaultLocale: 'zh-CN' })
  assert.equal(events[1][1], 'http://127.0.0.1:1234/?foo=bar#/1')
  assert.deepEqual(events.at(-1), ['close'])

  events.length = 0
  await assert.rejects(probeDeckRuntimeInfo({
    browser: makeBrowser(true),
    baseUrl: 'http://127.0.0.1:1234/',
  }), /goto failed/)
  assert.deepEqual(events.at(-1), ['close'])
})

test('withLocalePageSession 按原顺序初始化 context 并在回调异常时关闭 context', async () => {
  const order = []
  const browser = {
    newContext: async (opts) => {
      order.push(['newContext', opts])
      return {
        addInitScript: async () => { order.push('seed') },
        newPage: async () => ({
          on: () => {},
          goto: async (url) => { order.push(['goto', url]) },
          waitForSelector: async () => { order.push('waitCanvas') },
          evaluate: async () => 'zh-CN',
        }),
        close: async () => { order.push('close') },
      }
    },
  }

  await withLocalePageSession({
    browser,
    locale: 'zh-CN',
    baseUrl: 'http://example.test/',
    firstSlide: 3,
    query: 'q=1',
    reducedMotion: 'no-preference',
    signalOptions: { warnings: true },
    run: async ({ page, signals }) => {
      assert.ok(page)
      assert.equal(typeof signals.drain, 'function')
      order.push('body')
    },
  })
  assert.equal(order[0][1].reducedMotion, 'no-preference')
  assert.ok(order.indexOf('seed') < order.indexOf('body'))
  assert.ok(order.indexOf('close') > order.indexOf('body'))
  assert.deepEqual(order.filter((x) => Array.isArray(x) && x[0] === 'goto')[0], ['goto', 'http://example.test/?q=1#/3'])

  order.length = 0
  await assert.rejects(withLocalePageSession({
    browser,
    locale: 'zh-CN',
    baseUrl: 'http://example.test/',
    applyCss: false,
    run: async ({ signals }) => {
      assert.equal(signals, undefined)
      throw new Error('body-error')
    },
  }), /body-error/)
  assert.equal(order.at(-1), 'close')
})

test('createPageScreenshotter 同路径并发请求复用同一个 Promise 且只写一次截图', async () => {
  const outDir = await makeTmpDir('wave3b-shot-')
  const written = []
  const page = {
    locator: () => ({
      first: () => ({
        screenshot: async ({ path: file }) => {
          written.push(file)
          await fsp.writeFile(file, 'fake-png')
        },
      }),
    }),
  }
  const getShot = createPageScreenshotter(page, outDir)
  const rel = path.posix.join('screenshots', 'visual', '01-a-zh-CN.png')
  const p1 = getShot(rel)
  const p2 = getShot(rel)
  assert.equal(p1, p2)
  assert.equal(await p1, rel)
  assert.equal(await p2, rel)
  assert.equal(written.length, 1)
  assert.ok(fs.existsSync(path.join(outDir, rel)))
})

test('handleSlideNavigationFailure 保持失败截图/上报/drain/恢复顺序与中断抛出', async () => {
  const outDir = await makeTmpDir('wave3b-navfail-')
  const reporter = new QaReporter({ command: 'probes', outDir, config: {} })
  const calls = []
  const page = {
    locator: () => ({ first: () => ({ screenshot: async () => { calls.push('shot') } }) }),
    goto: async () => { calls.push('goto') },
    waitForSelector: async () => { calls.push('wait') },
    evaluate: async () => 'zh-CN',
  }
  let drains = 0
  const signals = { drain: () => { drains += 1; calls.push('drain'); return {} } }
  const signal = new AbortController().signal

  const outcome = await handleSlideNavigationFailure({
    page,
    prep: { ok: false, rule: 'navigation-failed', error: new Error('timeout') },
    reporter,
    phase: 'probes',
    pageIndex: 4,
    locale: 'zh-CN',
    consecutiveFailures: 1,
    hasNextPage: true,
    nextPageNumber: 5,
    signal,
    outDir,
    baseUrl: 'http://example.test/',
    signals,
  })
  assert.equal(outcome, 'continue')
  assert.equal(reporter.issues.length, 1)
  assert.equal(reporter.issues[0].rule, 'navigation-failed')
  assert.equal(reporter.issues[0].phase, 'probes')
  assert.equal(reporter.issues[0].pageIndex, 4)
  assert.equal(reporter.issues[0].screenshot, 'screenshots/probes/nav-failed-04-zh-CN.png')
  assert.equal(reporter.issues[0].pageId, undefined)
  assert.ok(calls.indexOf('shot') < calls.indexOf('drain') && calls.indexOf('drain') < calls.indexOf('goto'))
  assert.equal(drains, 1)

  reporter.issues.length = 0
  const ac = new AbortController()
  ac.abort()
  const boom = new Error('aborted-nav')
  await assert.rejects(handleSlideNavigationFailure({
    page, prep: { ok: false, rule: 'navigation-failed', error: boom },
    reporter, phase: 'visual', pageIndex: 1, locale: 'zh-CN', consecutiveFailures: 1,
    hasNextPage: true, nextPageNumber: 2, signal: ac.signal, outDir, baseUrl: 'http://example.test/',
  }), (err) => err === boom)
  assert.equal(reporter.issues.length, 0)
})

test('QA src 源码卫生：相对 import 带 .ts、子模块不自引 facade、无禁用字符串', () => {
  const qaSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src')
  const files = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.ts')) files.push(full)
    }
  }
  walk(qaSrc)

  const forbiddenA = 'create' + 'Require'
  const forbiddenB = '.qa/' + 'node_modules'
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8')
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.[^'"]+)['"]/g)) {
      assert.ok(m[1].endsWith('.ts'), `${file} 相对导入缺少 .ts：${m[1]}`)
    }
    if (path.basename(file) !== 'resolve-peer.ts') {
      assert.ok(!src.includes(forbiddenA), file)
    }
    assert.ok(!src.includes(forbiddenB), file)
    if (file.includes(`${path.sep}probes${path.sep}`)) {
      assert.ok(!src.includes(`from '../probes.ts'`), `${file} 不应回引 probes facade`)
    }
    if (file.includes(`${path.sep}content-check${path.sep}`)) {
      assert.ok(!src.includes(`from '../content-check.ts'`), `${file} 不应回引 content-check facade`)
    }
  }
  const visitorSrc = fs.readFileSync(path.join(qaSrc, 'page-visitor.ts'), 'utf8')
  assert.ok(!/from\s+['"][^'"]*commands\//.test(visitorSrc), 'page-visitor 不应 import commands/*')
})
