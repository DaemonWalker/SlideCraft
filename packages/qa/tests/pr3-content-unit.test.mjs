import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { extractSlideI18nCalls } from '../src/content-check/i18n-check.ts'
import { findInvalidMessageValue, validateDeckDefinition } from '../src/content-check/rules.ts'
import { checkDeckContent } from '../src/content-check.ts'
import { runContentCommand } from '../src/commands/content.ts'
import { QaReporter } from '../src/reporter.ts'

const qaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmpRoot = path.join(qaDir, 'tests', `.tmp-pr3-content-${process.pid}`)

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

let seq = 0
const writeFixture = async (name, files) => {
  const dir = path.join(tmpRoot, `${name}-${++seq}`)
  await fs.promises.mkdir(dir, { recursive: true })
  for (const [rel, content] of Object.entries(files)) {
    const target = path.join(dir, rel)
    await fs.promises.mkdir(path.dirname(target), { recursive: true })
    await fs.promises.writeFile(target, content, 'utf8')
  }
  return dir
}

const makeDeck = (overrides = {}) => ({
  id: 'pr3-unit-deck',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages: { 'zh-CN': { title: 'Deck' } },
  slides: [{
    id: 's1',
    component: { render: () => null },
    content: { 'zh-CN': { title: 'T', section: 'S', notes: 'N' } },
  }],
  ...overrides,
})

test('模板 AST 提取 t/tm 字符串首参：插值、属性、v-if、事件与三元嵌套均覆盖，动态首参跳过', () => {
  const source = `<template>
    <div v-if="enabled && tm('condList')" :title="ok ? t('a.nested') : foo(t('fallbackPath'))" @click="record(t('clickPath'))">
      <p>{{ t('title') }} {{ tm<string[]>('items') }} {{ t(\`backtickKey\`) }}</p>
      <p>{{ t(dynamicKey) }} {{ tm(dynamicKey) }} {{ t('a.b', { n: t('paramPath') }) }}</p>
    </div>
  </template>`
  const calls = extractSlideI18nCalls(source)
  const byPath = new Map(calls.map((c) => [`${c.method}:${c.path}`, c]))
  for (const [method, key] of [
    ['tm', 'condList'], ['t', 'a.nested'], ['t', 'fallbackPath'], ['t', 'clickPath'],
    ['t', 'title'], ['tm', 'items'], ['t', 'backtickKey'], ['t', 'paramPath'],
  ]) {
    assert.ok(byPath.has(`${method}:${key}`), `缺少提取 ${method}('${key}')：${JSON.stringify(calls)}`)
  }
  assert.ok(!calls.some((c) => c.path.includes('dynamic')), '非字面量首参不应提取')
})

test('validateDeckDefinition 报告 i18n 缺键/类型错（含回退语义）与自定义含点 key warning，并能被 strict 升级', async () => {
  const sfcSource = `<script setup lang="ts">
import { useSlideI18n } from '@slidecraft/core'
const { t, tm } = useSlideI18n()
const ok = true
const enabled = true
const dynamicKey = 'title'
const record = (v: string) => v
</script>
<template>
  <div v-if="enabled && tm('missingCond')" :title="ok ? t('missing.ternary') : t('title')" :aria-label="t('missing.attr')" @click="record(t('missing.click'))">
    <p>{{ t('title') }} {{ t('nested.ok') }} {{ t('missing.interp') }}</p>
    <p>{{ t('items') }} {{ tm('items') }} {{ tm('count') }} {{ tm('missingTm') }}</p>
    <p>{{ t(dynamicKey) }} {{ tm(dynamicKey) }} {{ t('app.overview') }}</p>
  </div>
</template>
`
  const dir = await writeFixture('i18n-sfc', { 'Pr3I18nProbe.vue': sfcSource })
  const sfcFile = path.join(dir, 'Pr3I18nProbe.vue')
  const deck = makeDeck({
    locales: ['zh-CN', 'en'],
    slides: [{
      id: 's1',
      component: { __file: sfcFile, render: () => null },
      content: {
        'zh-CN': {
          title: '标题',
          section: '章节',
          notes: '备注',
          nested: { ok: '嵌套' },
          items: ['a', 'b'],
          count: 3,
          'custom.dot': '点号键',
          nestedDots: { 'inner.bad': '嵌套点号', list: [{ 'arr.key': 1 }] },
        },
        en: { title: 'Title' },
      },
    }],
  })
  const issues = validateDeckDefinition(deck, { file: path.join(dir, 'index.ts'), cwd: dir })
  const missingPaths = issues.filter((i) => i.rule === 'i18n-key-missing').map((i) => i.path).sort()
  assert.deepEqual(missingPaths, [
    'content.zh-CN.missing.attr',
    'content.zh-CN.missing.click',
    'content.zh-CN.missing.interp',
    'content.zh-CN.missing.ternary',
    'content.zh-CN.missingCond',
    'content.zh-CN.missingTm',
  ].sort())
  const mismatchPaths = issues.filter((i) => i.rule === 'i18n-value-type-mismatch').map((i) => i.path)
  assert.deepEqual(mismatchPaths, ['content.zh-CN.items'])
  const keyIssues = issues.filter((i) => i.rule === 'message-key-invalid')
  assert.equal(keyIssues.length, 3)
  assert.ok(keyIssues.every((i) => i.severity === 'warning' && !i.bypassRules))
  assert.ok(!issues.some((i) => i.path.includes('app.overview')))
  assert.ok(!issues.some((i) => i.rule.startsWith('i18n-') && i.locale === 'en'), '非 default 语言缺键不报错')

  const defaultReporter = new QaReporter({ command: 'content', outDir: path.join(dir, 'r1'), config: {} })
  for (const issue of keyIssues) defaultReporter.addIssue({ rule: issue.rule, phase: 'content', severity: issue.severity, message: issue.message })
  assert.equal(defaultReporter.buildReport().ok, true)
  assert.equal(defaultReporter.issues[0].severity, 'warning')

  const strictReporter = new QaReporter({ command: 'content', outDir: path.join(dir, 'r2'), config: { preset: 'strict' } })
  for (const issue of keyIssues) strictReporter.addIssue({ rule: issue.rule, phase: 'content', severity: issue.severity, message: issue.message })
  assert.equal(strictReporter.buildReport().ok, false)
  assert.ok(strictReporter.issues.every((i) => i.severity === 'error'))
})

test('findInvalidMessageValue 对自引用对象、数组自引用报路径且不抛错，共享非循环子对象放行', () => {
  const selfObj = { label: 'self' }
  selfObj.self = selfObj
  const selfArr = []
  selfArr.push(selfArr)
  assert.match(findInvalidMessageValue(selfObj, 'root'), /^root\.self/)
  assert.match(findInvalidMessageValue(selfArr, 'rootArr'), /^rootArr\[0\]/)

  const shared = { label: 'shared', values: [1, 2] }
  const sharedHolder = { first: shared, second: shared, list: [shared, shared] }
  assert.equal(findInvalidMessageValue(sharedHolder, 'shared'), null)

  const deckWithCycle = makeDeck({ locales: ['zh-CN', 'en'] })
  deckWithCycle.slides[0].content['zh-CN'] = { title: 'T', section: 'S', loop: selfObj }
  deckWithCycle.slides[0].content.en = { title: 'EN', section: 'S', arrLoop: selfArr }
  const cycleIssues = validateDeckDefinition(deckWithCycle)
  const valueIssues = cycleIssues.filter((i) => i.rule === 'message-value-invalid')
  assert.equal(valueIssues.length, 2)
  assert.deepEqual(valueIssues.map((i) => i.locale).sort(), ['en', 'zh-CN'])
  assert.ok(!cycleIssues.some((i) => i.rule === 'module-load-failed'))

  const deckShared = makeDeck()
  deckShared.slides[0].content['zh-CN'] = { title: 'T', section: 'S', ...sharedHolder }
  assert.ok(!validateDeckDefinition(deckShared).some((i) => i.rule === 'message-value-invalid'))
})

test('checkDeckContent 区分 warnings/errors，i18n 静态 error 阻止 SSR tm(...).map 二次噪音', async () => {
  const badSfc = `<script setup lang="ts">
import { useSlideI18n } from '@slidecraft/core'
const { t, tm } = useSlideI18n()
const broken = tm('missingList')
broken.map((item) => item)
</script>
<template><div>{{ t('missingTitle2') }}{{ broken.length }}</div></template>
`
  const warnSfc = `<script setup lang="ts">
import { useSlideI18n } from '@slidecraft/core'
const { t } = useSlideI18n()
</script>
<template><div>{{ t('title') }}</div></template>
`
  const badDir = await writeFixture('i18n-ssr-gate', {
    'BadI18nSlide.vue': badSfc,
    'entry.ts': `
import Comp from './BadI18nSlide.vue'
export default {
  id: 'bad-i18n-deck',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages: { 'zh-CN': { title: 'Deck' } },
  slides: [{ id: 's1', component: Comp, content: { 'zh-CN': { title: 'T', section: 'S', notes: 'N' } } }],
}
`,
  })
  const badRes = await checkDeckContent({ entry: path.join(badDir, 'entry.ts'), cwd: badDir })
  assert.equal(badRes.ok, false)
  assert.ok(badRes.errors.some((i) => i.rule === 'i18n-key-missing'))
  assert.ok(!badRes.errors.some((i) => i.rule === 'slide-render-failed'), `SSR 不应重复报烟测异常：${JSON.stringify(badRes.errors)}`)

  const warnDir = await writeFixture('warning-only-deck', {
    'WarnOnlySlide.vue': warnSfc,
    'entry.ts': `
import Comp from './WarnOnlySlide.vue'
export default {
  id: 'warn-only-deck',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages: { 'zh-CN': { title: 'Deck' } },
  slides: [{ id: 's1', component: Comp, content: { 'zh-CN': { title: 'T', section: 'S', notes: 'N', 'custom.dot': 'v' } } }],
}
`,
  })
  const warnEntry = path.join(warnDir, 'entry.ts')
  const warnRes = await checkDeckContent({ entry: warnEntry, cwd: warnDir })
  assert.equal(warnRes.ok, true)
  assert.deepEqual(warnRes.errors, [])
  assert.deepEqual(warnRes.warnings.map((i) => i.rule), ['message-key-invalid'])

  const defaultOut = path.join(warnDir, 'out-default')
  const defaultRun = await runContentCommand({ cwd: warnDir, outDir: defaultOut, entries: [warnEntry] })
  process.exitCode = 0
  assert.equal(defaultRun.exitCode, 0)
  assert.equal(defaultRun.report.ok, true)
  assert.equal(defaultRun.report.summary.warnings, 1)

  const strictRun = await runContentCommand({ cwd: warnDir, outDir: path.join(warnDir, 'out-strict'), entries: [warnEntry], config: { preset: 'strict' } })
  process.exitCode = 0
  assert.equal(strictRun.exitCode, 1)
  assert.equal(strictRun.report.ok, false)
  assert.ok(strictRun.report.issues.some((i) => i.rule === 'message-key-invalid' && i.severity === 'error'))

  const overrideRun = await runContentCommand({
    cwd: warnDir,
    outDir: path.join(warnDir, 'out-override'),
    entries: [warnEntry],
    config: { preset: 'strict', rules: { 'message-key-invalid': 'warning' } },
  })
  process.exitCode = 0
  assert.equal(overrideRun.exitCode, 0)
})

test('content 外部真值 expectedSlides/expectedDeckId（bypassRules）与 requireNotes 正反例', async () => {
  const dir = await writeFixture('content-truth-notes', {
    'entry.ts': `
const Comp = { render: () => null }
export default {
  id: 'truth-deck',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'en'],
  messages: { 'zh-CN': { title: 'Deck' } },
  slides: [{ id: 's1', component: Comp, content: {
    'zh-CN': { title: 'T', section: 'S', notes: '  ' },
    en: { title: 'EN' },
  } }],
}
`,
  })
  const entry = path.join(dir, 'entry.ts')

  const slideMismatch = await runContentCommand({
    cwd: dir,
    outDir: path.join(dir, 'out-slide-mismatch'),
    entries: [entry],
    config: { expectedSlides: 2, rules: { 'slide-count-mismatch': 'off' } },
  })
  process.exitCode = 0
  assert.equal(slideMismatch.exitCode, 1)
  assert.equal(slideMismatch.report.ok, false)
  const slideIssue = slideMismatch.report.issues.find((i) => i.rule === 'slide-count-mismatch')
  assert.ok(slideIssue)
  assert.equal(slideIssue.severity, 'error')
  assert.equal(slideIssue.details.expected, 2)
  assert.equal(slideIssue.details.actual, 1)

  const deckMismatch = await runContentCommand({
    cwd: dir,
    outDir: path.join(dir, 'out-deck-mismatch'),
    entries: [entry],
    config: { expectedDeckId: 'expected-other', rules: { 'deck-id-mismatch': 'off' } },
  })
  process.exitCode = 0
  assert.equal(deckMismatch.exitCode, 1)
  assert.ok(deckMismatch.report.issues.some((i) => i.rule === 'deck-id-mismatch' && i.severity === 'error'))
  assert.ok(!deckMismatch.report.issues.some((i) => i.rule === 'qa-exception'))

  const notesRun = await runContentCommand({
    cwd: dir,
    outDir: path.join(dir, 'out-notes'),
    entries: [entry],
    config: { requireNotes: true },
  })
  process.exitCode = 0
  assert.equal(notesRun.exitCode, 1)
  const noteIssues = notesRun.report.issues.filter((i) => i.rule === 'content-notes-missing')
  assert.deepEqual(noteIssues.map((i) => i.locale).sort(), ['en', 'zh-CN'])
  assert.ok(noteIssues.every((i) => i.severity === 'error'))

  const notesWarning = await runContentCommand({
    cwd: dir,
    outDir: path.join(dir, 'out-notes-warning'),
    entries: [entry],
    config: { requireNotes: true, rules: { 'content-notes-missing': 'warning' } },
  })
  process.exitCode = 0
  assert.equal(notesWarning.exitCode, 0)

  const okDir = await writeFixture('content-truth-ok', {
    'entry.ts': `
const Comp = { render: () => null }
export default {
  id: 'truth-deck',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN', 'en'],
  messages: { 'zh-CN': { title: 'Deck' } },
  slides: [{ id: 's1', component: Comp, content: {
    'zh-CN': { title: 'T', section: 'S', notes: '中文备注' },
    en: { title: 'EN', notes: ' English notes ' },
  } }],
}
`,
  })
  const okRun = await runContentCommand({
    cwd: okDir,
    outDir: path.join(okDir, 'out-ok'),
    entries: [path.join(okDir, 'entry.ts')],
    config: { expectedSlides: 1, expectedDeckId: 'truth-deck', requireNotes: true },
  })
  process.exitCode = 0
  assert.equal(okRun.exitCode, 0, JSON.stringify(okRun.report.issues))
  assert.equal(okRun.report.ok, true)
})
