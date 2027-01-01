import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import {
  checkDeckContent,
  createContentCheckServer,
  findStaticSlideDensities,
  resolveDeckExport,
  validateDeckDefinition,
  REPO_ROOT,
} from '../src/content-check.ts'
import { QaPeerMissingError } from '../src/errors.ts'
import { measureDataOverflowInBrowser } from '../src/metrics.ts'
import * as contentBarrel from '../src/content-entry.ts'
import * as rootBarrel from '../src/index.ts'

const qaRoot = fileURLToPath(new URL('..', import.meta.url))
const cliBin = path.join(qaRoot, 'bin', 'slidecraft-qa.mjs')
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-wave3a-unit-'))

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

const validSlide = (component = { render: () => null }) => ({
  id: 's1',
  component,
  content: { 'zh-CN': { title: '标题', section: '章节' } },
})

const baseDeck = (overrides = {}) => ({
  id: 'wave3a-deck',
  defaultLocale: 'zh-CN',
  messages: { 'zh-CN': { title: '课件' } },
  slides: [validSlide()],
  ...overrides,
})

test('findStaticSlideDensities 引号感知、跳过注释/script/style/<SlideX> 并支持多行属性与绑定字面量', () => {
  const source = [
    '<script setup lang="ts">',
    'const demo = \'<Slide density="bad-script">\'',
    'const gt = 1 > 0',
    '</script>',
    '<style scoped>',
    '/* <Slide density="bad-style"> */',
    '</style>',
    '<template>',
    '  <!-- <Slide density="bad-comment"> -->',
    '  <SlideX density="bad-slide-x" />',
    '  <Slide title="a > b" :x="a > b" density="low" />',
    '  <Slide',
    '    title="multi',
    '    line"',
    '    :x="1 > 2"',
    '    :density="\'medium\'"',
    '  >',
    '    <p>内容</p>',
    '  </Slide>',
    '  <Slide :density=\'"regular"\' />',
    '  <Slide :density="dynamicVar">x</Slide>',
    '</template>',
  ].join('\n')

  const found = findStaticSlideDensities(source)
  assert.equal(found.length, 4, JSON.stringify(found))
  assert.deepEqual(found, [
    { density: 'low', isBound: false },
    { density: 'medium', isBound: true },
    { density: 'regular', isBound: true },
    { density: null, isBound: true },
  ])
})

test('invalid-density 指向真实 .vue 文件（支持相对路径与 ?query），合法 density 与 title 含 > 不误报', () => {
  const vueRel = 'DensityCase.vue'
  const vueAbs = path.join(tmpRoot, vueRel)
  fs.writeFileSync(vueAbs, [
    '<template>',
    '  <Slide',
    '    title="a > b"',
    '    :x="left > right"',
    '    density="medium"',
    '  ><p>bad</p></Slide>',
    '</template>',
  ].join('\n'), 'utf8')

  const badIssues = validateDeckDefinition(
    baseDeck({ slides: [validSlide({ __file: vueRel })] }),
    { file: path.join(tmpRoot, 'entry.ts'), cwd: tmpRoot },
  )
  const densityIssues = badIssues.filter((i) => i.rule === 'invalid-density')
  assert.equal(densityIssues.length, 1, JSON.stringify(badIssues))
  assert.equal(densityIssues[0].file, vueAbs)
  assert.ok(densityIssues[0].suggestion.includes(vueAbs))
  assert.ok(densityIssues[0].suggestion.includes('中 <Slide> 的 density'))

  const queryIssues = validateDeckDefinition(
    baseDeck({ slides: [validSlide({ __file: `${vueAbs}?vue&type=template` })] }),
    { file: path.join(tmpRoot, 'entry.ts'), cwd: tmpRoot },
  ).filter((i) => i.rule === 'invalid-density')
  assert.equal(queryIssues.length, 1)
  assert.equal(queryIssues[0].file, vueAbs)

  const goodVue = path.join(tmpRoot, 'GoodDensity.vue')
  fs.writeFileSync(goodVue, '<template><Slide title="a > b" density="low"></Slide><Slide :density="\'regular\'" /></template>', 'utf8')
  const goodIssues = validateDeckDefinition(
    baseDeck({ slides: [validSlide({ __file: goodVue })] }),
    { file: path.join(tmpRoot, 'entry.ts') },
  )
  assert.deepEqual(goodIssues, [])
})

test('ContentIssue.path 新约定：字段含语言段、MessageValue 前缀不重复、deck 元数据带 deck. 前缀，基础缺失保持不变', () => {
  const entryFile = path.join(tmpRoot, 'entry-path.ts')
  const deck = baseDeck({
    theme: 'neon-theme',
    locales: ['en', 'en', 'fr'],
    messages: { 'zh-CN': { title: 42, nested: { fn: () => 1 } } },
    slides: [{
      id: 'page-a',
      component: { render: () => null },
      content: {
        'zh-CN': { title: 'T', section: 'S' },
        en: { title: 123, duration: 10, nested: { fn: () => 1 } },
      },
    }],
  })
  const issues = validateDeckDefinition(deck, { file: entryFile })
  const byRule = (rule) => issues.filter((i) => i.rule === rule)

  assert.equal(byRule('invalid-theme')[0].path, 'deck.theme')
  const localePaths = byRule('duplicate-locale').map((i) => i.path)
  assert.deepEqual(localePaths, ['deck.locales[1]'])
  const invalidLocaleItem = byRule('invalid-locales').find((i) => i.path.includes('['))
  assert.equal(invalidLocaleItem.path, 'deck.locales[2]')
  assert.equal(byRule('locales-missing-default')[0].path, 'deck.locales')

  const msgTypePaths = byRule('messages-field-type').map((i) => i.path)
  assert.deepEqual(msgTypePaths, ['messages.zh-CN.title'])
  const badMsgPaths = byRule('message-value-invalid').map((i) => i.path)
  assert.ok(badMsgPaths.includes('messages.zh-CN.nested.fn'), JSON.stringify(badMsgPaths))
  assert.ok(badMsgPaths.includes('content.en.nested.fn'), JSON.stringify(badMsgPaths))
  assert.ok(!badMsgPaths.some((p) => p.includes('.content.') || p === 'content'), JSON.stringify(badMsgPaths))

  const contentTypePaths = byRule('content-field-type').map((i) => i.path)
  assert.deepEqual(contentTypePaths, ['content.en.title', 'content.en.duration'])
  for (const issue of issues.filter((i) => i.rule !== 'invalid-density')) {
    assert.equal(issue.file, entryFile)
  }

  const missingBase = validateDeckDefinition(baseDeck({
    slides: [{ id: 'm', component: { render: () => null }, content: { 'zh-CN': { section: 'S' } } }],
  }), { file: entryFile })
  assert.ok(missingBase.some((i) => i.rule === 'content-base-field-missing' && i.path === 'content.title'))

  const emptyLocales = validateDeckDefinition(baseDeck({ locales: [] }), { file: entryFile })
  assert.ok(emptyLocales.some((i) => i.rule === 'invalid-locales' && i.path === 'deck.locales'))

  const badDefaultLocale = validateDeckDefinition(baseDeck({ defaultLocale: 'fr' }), { file: entryFile })
  assert.ok(badDefaultLocale.some((i) => i.rule === 'invalid-default-locale' && i.path === 'deck.defaultLocale'))
})

test('resolveDeckExport 严格匹配 default.slides，仅 default 为 undefined 时回退具名导出', () => {
  const named = { id: 'named', slides: [{ id: 'n' }] }
  const def = { id: 'def', slides: [{ id: 'd' }] }
  assert.equal(resolveDeckExport({ default: def, named }), def)
  assert.equal(resolveDeckExport({ default: { id: 'no-slides' }, named }), undefined)
  assert.equal(resolveDeckExport({ default: {}, named }), undefined)
  assert.equal(resolveDeckExport({ default: null, named }), undefined)
  assert.equal(resolveDeckExport({ default: undefined, named }), named)
  assert.equal(resolveDeckExport({ named }), named)
  assert.equal(resolveDeckExport({}), undefined)
})

test('checkDeckContent 对 default 非 deck 对象报 deck-export-missing 而非刷字段错误', async () => {
  const dir = path.join(tmpRoot, 'export-missing-case')
  fs.mkdirSync(dir, { recursive: true })
  const entry = path.join(dir, 'entry.ts')
  fs.writeFileSync(entry, 'export default { id: "broken-default" }\nexport const other = { slides: [{ id: "x" }] }\n', 'utf8')
  const res = await checkDeckContent({ entry, cwd: dir })
  assert.equal(res.ok, false)
  assert.deepEqual(res.errors.map((i) => i.rule), ['deck-export-missing'])
  assert.equal(res.errors[0].path, 'default')
})

test('content-entry 与 index barrel 运行时导出集合完整，runContentCli 薄包装可用，package exports/bin/engines 有效', async () => {
  const expectedContentKeys = [
    'DECK_THEMES',
    'DEFAULT_CONTENT_ENTRIES',
    'DEFAULT_CONTENT_ENTRY',
    'REPO_ROOT',
    'SLIDE_DENSITIES',
    'SUPPORTED_LOCALES',
    'checkDeckContent',
    'createContentCheckServer',
    'formatContentIssue',
    'resolveDeckExport',
    'runContentCli',
    'runContentCommand',
    'validateDeckDefinition',
  ]
  assert.deepEqual(Object.keys(contentBarrel).sort(), expectedContentKeys)
  assert.equal(contentBarrel.runContentCli, rootBarrel.runContentCli)
  assert.equal(typeof rootBarrel.runContentCli, 'function')
  for (const key of [
    'runCli', 'loadQaConfig', 'validateQaConfig', 'QaConfigError', 'runContentCommand', 'runVisualCommand',
    'runSmokeCommand', 'isOverviewDialogOpen', 'isLanguageMenuOpen', 'runOfflineCommand', 'runSheetsCommand',
    'runProbesCommand', 'runSnapshotCommand', 'runVerifySnapshotCommand', 'checkDeckContent',
    'validateDeckDefinition', 'formatContentIssue', 'findForbiddenModules', 'findForbiddenHtmlMarkers',
    'moduleGraphGuard', 'settlePage', 'toLogicalRect', 'launchEdge', 'QaSetupError', 'startQaServer',
    'engineeringBlueprintTypographyProfile', 'resolveTypographyOptions', 'buildSnapshotData', 'diffSnapshots',
    'matchesAllowPath', 'findMatchingAllowRule', 'strictRules',
  ]) {
    assert.ok(key in rootBarrel, `根 barrel 缺少导出 ${key}`)
  }

  const originalLog = console.log
  console.log = () => {}
  try {
    assert.equal(await contentBarrel.runContentCli(['--help']), 0)
    assert.equal(await contentBarrel.runContentCli(['--unknown-wave3a-flag']), 2)
  } finally {
    console.log = originalLog
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(qaRoot, 'package.json'), 'utf8'))
  assert.deepEqual(pkg.engines, { node: '>=22.18' })
  const exportTargets = []
  const collectTargets = (value) => {
    if (typeof value === 'string') exportTargets.push(value)
    else if (value && typeof value === 'object') Object.values(value).forEach(collectTargets)
  }
  collectTargets(pkg.exports)
  for (const target of [...exportTargets, ...Object.values(pkg.bin)]) {
    assert.ok(fs.existsSync(path.resolve(qaRoot, String(target))), `目标文件不存在：${target}`)
  }

  const err = new QaPeerMissingError('@vitejs/plugin-vue')
  assert.ok(err instanceof Error)
  assert.equal(err.name, 'QaPeerMissingError')
  assert.equal(err.code, 'qa-peer-missing')
  assert.equal(err.packageName, '@vitejs/plugin-vue')
})

test('measureDataOverflowInBrowser 自包含且能在缩放画布下识别超界盒子、跳过隐藏与零尺寸元素', () => {
  const fnSource = `(${measureDataOverflowInBrowser.toString()})(arg)`

  const emptyResult = vm.runInNewContext(fnSource, {
    arg: { maxOffenders: 10 },
    document: { querySelectorAll: () => [] },
    window: { getComputedStyle: () => ({}) },
  })
  assert.deepEqual(JSON.parse(JSON.stringify(emptyResult)), { count: 0, items: [] })

  const makeRect = (left, top, width, height) => ({
    left, top, width, height, right: left + width, bottom: top + height,
  })
  const canvas = {
    tagName: 'DIV', className: 'slide-canvas', offsetWidth: 1920, parentElement: null,
    getBoundingClientRect: () => makeRect(0, 0, 960, 540),
  }
  const host = {
    tagName: 'ARTICLE', className: 'slide',
    scrollWidth: 2300, clientWidth: 1920, scrollHeight: 1300, clientHeight: 1080,
    getBoundingClientRect: () => makeRect(0, 0, 960, 540),
    closest: (sel) => (sel === '[data-slidecraft-canvas]' ? canvas : null),
    parentElement: canvas,
    querySelectorAll: () => children,
  }
  canvas.children = [host]
  const sibling = {
    tagName: 'DIV', className: 'normal-box', textContent: 'ok', _style: { display: 'block', visibility: 'visible', opacity: '1' },
    getBoundingClientRect: () => makeRect(36, 20, 400, 200),
    parentElement: host,
  }
  const edgeBox = {
    tagName: 'DIV', className: 'edge-overflow-box', textContent: '超界盒子的内容'.repeat(20), _style: { display: 'block', visibility: 'visible', opacity: '1' },
    getBoundingClientRect: () => makeRect(36, 20, 1300, 1200),
    parentElement: host,
  }
  const hiddenEl = {
    tagName: 'DIV', className: 'hidden-box', textContent: 'hidden', _style: { display: 'none', visibility: 'visible', opacity: '1' },
    getBoundingClientRect: () => makeRect(0, 0, 2000, 2000),
    parentElement: host,
  }
  const zeroEl = {
    tagName: 'DIV', className: 'zero-box', textContent: 'zero', _style: { display: 'block', visibility: 'visible', opacity: '1' },
    getBoundingClientRect: () => makeRect(0, 0, 0, 0),
    parentElement: host,
  }
  const children = [sibling, edgeBox, hiddenEl, zeroEl]
  host.children = children

  const result = vm.runInNewContext(fnSource, {
    arg: { maxOffenders: 10 },
    document: { querySelectorAll: (sel) => (sel === '[data-slidecraft-canvas] [data-overflow]' ? [host] : []) },
    window: { getComputedStyle: (el) => el._style || { display: 'block', visibility: 'visible', opacity: '1' } },
  })
  assert.equal(result.count, 1)
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].scrollWidth, 2300)
  assert.equal(result.items[0].clientWidth, 1920)
  assert.equal(result.items[0].offenders.length, 1, JSON.stringify(result.items[0].offenders))
  const off = result.items[0].offenders[0]
  assert.ok(off.selector.includes('div.edge-overflow-box'), off.selector)
  assert.equal(off.tag, 'div')
  assert.ok(off.text.length <= 60)
  assert.equal(off.overflowPx.right, 752)
  assert.equal(off.overflowPx.bottom, 1360)
})

test('createContentCheckServer 不自动 listen、fs.allow 完整；checkDeckContent 对 zh-only fixture 默认 root 与显式 root 均通过', async () => {
  const fixtureEntry = path.join(REPO_ROOT, 'packages', 'qa', 'fixtures', 'zh-only', 'src', 'deck', 'index.ts')
  const defaultRootRes = await checkDeckContent({ entry: fixtureEntry, cwd: REPO_ROOT })
  assert.equal(defaultRootRes.ok, true, JSON.stringify(defaultRootRes.errors))
  const cwdFixtureRes = await checkDeckContent({ entry: fixtureEntry, cwd: path.dirname(fixtureEntry) })
  assert.equal(cwdFixtureRes.ok, true, JSON.stringify(cwdFixtureRes.errors))

  const server = await createContentCheckServer(tmpRoot, { extraAllow: [REPO_ROOT] })
  try {
    assert.equal(server.httpServer?.listening ?? false, false)
    const allow = server.config.server.fs.allow.map((item) => item.replace(/\\/g, '/'))
    const normRepo = REPO_ROOT.replace(/\\/g, '/').replace(/\/$/, '')
    assert.ok(allow.some((item) => item.replace(/\/$/, '') === normRepo), JSON.stringify(allow))
    assert.ok(allow.some((item) => path.resolve(item) === path.resolve(tmpRoot)), JSON.stringify(allow))
    assert.ok(allow.some((item) => path.resolve(item) === path.resolve(os.tmpdir())), JSON.stringify(allow))
  } finally {
    await server.close()
  }
})

test('附件超限独立归因为 attachment-limit-exceeded（含大小与文件、非 module-load-failed）', async () => {
  const dir = path.join(tmpRoot, 'attachment-limit-case')
  fs.mkdirSync(dir, { recursive: true })
  const bigFile = path.join(dir, 'huge.txt')
  fs.writeFileSync(bigFile, Buffer.alloc(11 * 1024 * 1024, 65))
  const entry = path.join(dir, 'entry.ts')
  fs.writeFileSync(entry, [
    'import attachmentUrl from "./huge.txt?attachment"',
    'export default {',
    '  id: "big-attachment",',
    '  messages: { "zh-CN": { title: "T" } },',
    '  slides: [{ id: "s1", component: { render: () => null }, content: { "zh-CN": { title: "T", section: "S", attachmentUrl } } }],',
    '}',
    '',
  ].join('\n'), 'utf8')

  const res = await checkDeckContent({ entry, cwd: dir })
  assert.equal(res.ok, false)
  assert.equal(res.errors.length, 1, JSON.stringify(res.errors))
  assert.equal(res.errors[0].rule, 'attachment-limit-exceeded')
  assert.match(res.errors[0].message, /10\.0 MiB/)
  assert.match(res.errors[0].message, /11\.0 MiB/)
  assert.equal(res.errors[0].file, bigFile)
  assert.ok(res.errors[0].suggestion.includes('attachmentLimits'))
})

test('CLI content：rules 过滤后 PASS/FAIL 与退出码一致，正式 bin 输出含完整 formatContentIssue 字段', () => {
  const dir = path.join(tmpRoot, 'cli-rules-case')
  fs.mkdirSync(dir, { recursive: true })
  const entry = path.join(dir, 'entry.ts')
  fs.writeFileSync(entry, 'export default { id: "bad-theme", theme: "neon", messages: { "zh-CN": { title: "T" } }, slides: [{ id: "p1", component: { render: () => null }, content: { "zh-CN": { title: "T", section: "S" } } }] }\n', 'utf8')
  const offConfig = path.join(dir, 'off.config.ts')
  fs.writeFileSync(offConfig, 'export default { rules: { "invalid-theme": "off" } }\n', 'utf8')

  const run = (extra) => {
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-wave3a-out-'))
    try {
      const r = spawnSync(process.execPath, [cliBin, 'content', '--entry', entry, '--out-dir', outDir, ...extra], {
        cwd: dir, encoding: 'utf8', timeout: 90_000,
      })
      const reportPath = path.join(outDir, 'report.json')
      const report = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null
      return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', report }
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true })
    }
  }

  const failed = run([])
  assert.equal(failed.status, 1, failed.stderr)
  assert.match(failed.stderr, /content FAIL/)
  assert.match(failed.stderr, /path=deck\.theme/)
  assert.match(failed.stderr, /修复建议/)
  assert.equal(failed.report?.ok, false)

  const filtered = run(['--config', offConfig])
  assert.equal(filtered.status, 0, filtered.stderr + filtered.stdout)
  assert.match(filtered.stdout, /content PASS/)
  assert.doesNotMatch(filtered.stdout + filtered.stderr, /content FAIL/)
  assert.equal(filtered.report?.ok, true)
})
