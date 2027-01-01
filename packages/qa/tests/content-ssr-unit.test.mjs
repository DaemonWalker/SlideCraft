import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { checkDeckContent } from '../src/content-check.ts'
import { findSlideSelfReferenceTags } from '../src/content-check/static.ts'
import { runContentCommand } from '../src/commands/content.ts'
import { KNOWN_RULE_NAMES, QaConfigError, validateQaConfig } from '../src/config.ts'

const qaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(qaDir, '../..')
const binPath = path.join(qaDir, 'bin', 'slidecraft-qa.mjs')
const tmpRoot = path.join(qaDir, 'tests', `.tmp-content-ssr-${process.pid}`)

const writeCourse = async (name, files) => {
  const dir = path.join(tmpRoot, name)
  await fsp.mkdir(dir, { recursive: true })
  for (const [fileName, content] of Object.entries(files)) {
    const full = path.join(dir, fileName)
    await fsp.mkdir(path.dirname(full), { recursive: true })
    await fsp.writeFile(full, content, 'utf8')
  }
  return path.join(dir, 'entry.ts')
}

const deckEntry = (slidesCode) => `
  export default {
    id: 'ssr-unit-deck',
    defaultLocale: 'zh-CN',
    locales: ['zh-CN'],
    messages: { 'zh-CN': { title: '烟测单元课件' } },
    slides: [${slidesCode}],
  }
`

const resetExitCode = async () => {
  process.exitCode = 0
}

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

test('slide-self-reference / slide-render-failed 登记进 KNOWN_RULE_NAMES，ssrSmoke 配置 schema 校验', () => {
  assert.ok(KNOWN_RULE_NAMES.has('slide-self-reference'))
  assert.ok(KNOWN_RULE_NAMES.has('slide-render-failed'))
  assert.doesNotThrow(() => validateQaConfig({ ssrSmoke: true, rules: { 'slide-render-failed': 'off', 'slide-self-reference': 'error' } }))
  assert.doesNotThrow(() => validateQaConfig({ ssrSmoke: false }))
  assert.throws(
    () => validateQaConfig({ ssrSmoke: 'false' }),
    (err) => err instanceof QaConfigError && err.message.includes('config.ssrSmoke'),
  )
})

test('findSlideSelfReferenceTags：stem 匹配、大小写/kebab、普通 script import、动态 component 排除与豁免注释', () => {
  assert.deepEqual(findSlideSelfReferenceTags('<template><Slide><p>x</p></Slide></template>', '/a/Slide.vue'), ['Slide'])
  assert.deepEqual(findSlideSelfReferenceTags('<template><slide /></template>', '/a/Slide.vue'), ['slide'])
  assert.deepEqual(findSlideSelfReferenceTags('<template><component :is="comp" /><component :is="\'Slide\'" /></template>', '/a/Slide.vue'), [])
  assert.deepEqual(findSlideSelfReferenceTags(`
    <script setup lang="ts">import { Slide } from '@slidecraft/core'</script>
    <template><Slide /></template>
  `, '/a/Slide.vue'), [])
  assert.deepEqual(findSlideSelfReferenceTags(`
    <script setup lang="ts">import { Slide as SlideLayout } from '@slidecraft/core'</script>
    <template><SlideLayout /></template>
  `, '/a/Slide.vue'), [])
  assert.deepEqual(findSlideSelfReferenceTags('<template><CoverSlide /></template>', '/a/CoverSlide.vue'), ['CoverSlide'])
  assert.deepEqual(findSlideSelfReferenceTags(`
    <script lang="ts">import CoverSlide from './Other.vue'; export default {}</script>
    <template><CoverSlide /></template>
  `, '/a/CoverSlide.vue'), [])
  assert.deepEqual(findSlideSelfReferenceTags(`
    <template><!-- slidecraft-allow-self-reference --><TreeNode><TreeNode /></TreeNode></template>
  `, '/a/TreeNode.vue'), [])
  assert.deepEqual(findSlideSelfReferenceTags('<template><Slide /></template>', '/a/OtherSlide.vue'), [])
})

test('漏 import 的 Slide.vue：content 报 slide-self-reference（bypassRules 不可被 rules 关闭），CLI 退出 1，正常对照通过', async () => {
  const badEntry = await writeCourse('self-ref-bad', {
    'Slide.vue': `
      <script setup lang="ts">
      import { useSlideI18n } from '@slidecraft/core'
      const { t } = useSlideI18n()
      </script>
      <template><Slide><h2>{{ t('title') }}</h2></Slide></template>
    `,
    'entry.ts': `
      import Page from './Slide.vue'
      ${deckEntry(`{ id: 'cover', component: Page, content: { 'zh-CN': { title: '封面', section: '开场' } } }`)}
    `,
  })
  const badDir = path.dirname(badEntry)
  const check = await checkDeckContent({ entry: badEntry, root: repoRoot })
  assert.equal(check.ok, false)
  const selfIssues = check.errors.filter((e) => e.rule === 'slide-self-reference')
  assert.equal(selfIssues.length, 1, JSON.stringify(check.errors))
  assert.equal(selfIssues[0].slideId, 'cover')
  assert.equal(selfIssues[0].severity, 'error')
  assert.equal(selfIssues[0].bypassRules, true)
  assert.ok(selfIssues[0].file.endsWith('Slide.vue'))
  assert.match(selfIssues[0].message, /自递归|栈溢出/)
  assert.ok(selfIssues[0].suggestion.includes('import { Slide } from \'@slidecraft/core\''))
  assert.ok(selfIssues[0].suggestion.includes('Slide as SlideLayout'))
  assert.equal(check.errors.some((e) => e.rule === 'slide-render-failed'), false, '静态校验失败时不应叠加 SSR 烟测噪音')

  const outDir = path.join(badDir, 'qa-out')
  const cmd = await runContentCommand({
    cwd: repoRoot,
    entries: [badEntry],
    outDir,
    config: { rules: { 'slide-self-reference': 'off' } },
  })
  await resetExitCode()
  assert.equal(cmd.exitCode, 1, 'slide-self-reference bypassRules 不应被 rules.off 屏蔽')
  assert.equal(cmd.report.ok, false)
  assert.ok(cmd.report.issues.some((i) => i.rule === 'slide-self-reference' && i.severity === 'error'))

  const cliOutDir = path.join(badDir, 'cli-out')
  const cli = spawnSync(process.execPath, [binPath, 'content', '--entry', badEntry, '--out-dir', cliOutDir], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 90_000,
  })
  assert.equal(cli.status, 1, `${cli.stdout}\n${cli.stderr}`)
  const report = JSON.parse(fs.readFileSync(path.join(cliOutDir, 'report.json'), 'utf8'))
  assert.equal(report.ok, false)
  assert.ok(report.issues.some((i) => i.rule === 'slide-self-reference' && i.severity === 'error'))

  const goodEntry = await writeCourse('self-ref-good', {
    'ExplicitSlide.vue': `
      <script setup lang="ts">
      import { Slide } from '@slidecraft/core'
      </script>
      <template><Slide title="显式导入"><p>ok</p></Slide></template>
    `,
    'RenamedLayout.vue': `
      <script setup lang="ts">
      import { Slide as SlideLayout } from '@slidecraft/core'
      </script>
      <template><SlideLayout title="别名"><p>ok</p></SlideLayout></template>
    `,
    'entry.ts': `
      import ExplicitPage from './ExplicitSlide.vue'
      import RenamedPage from './RenamedLayout.vue'
      ${deckEntry(`
        { id: 'explicit', component: ExplicitPage, content: { 'zh-CN': { title: 'A', section: 'S' } } },
        { id: 'alias', component: RenamedPage, content: { 'zh-CN': { title: 'B', section: 'S' } } }
      `)}
    `,
  })
  // 将别名对照文件也命名为 Slide.vue 验证 <SlideLayout> 不误报
  const aliasDir = path.join(tmpRoot, 'self-ref-alias-slidename')
  await fsp.mkdir(aliasDir, { recursive: true })
  await fsp.writeFile(path.join(aliasDir, 'Slide.vue'), `
    <script setup lang="ts">import { Slide as SlideLayout } from '@slidecraft/core'</script>
    <template><SlideLayout title="别名外壳"><p>ok</p></SlideLayout></template>
  `, 'utf8')
  const aliasEntry = path.join(aliasDir, 'entry.ts')
  await fsp.writeFile(aliasEntry, `
    import Page from './Slide.vue'
    ${deckEntry(`{ id: 'alias-layout', component: Page, content: { 'zh-CN': { title: 'A', section: 'S' } } }`)}
  `, 'utf8')
  const aliasCheck = await checkDeckContent({ entry: aliasEntry, root: repoRoot })
  assert.equal(aliasCheck.ok, true, JSON.stringify(aliasCheck.errors))

  const goodCheck = await checkDeckContent({ entry: goodEntry, root: repoRoot })
  assert.equal(goodCheck.ok, true, JSON.stringify(goodCheck.errors))
})

test('SSR 烟测捕获 CodeDiff lines 类型错误与 tm() 返回 undefined 后 .map，带第一手原因并按页/语言隔离', async () => {
  const entry = await writeCourse('ssr-render-failures', {
    'BadDiff.vue': `
      <script setup lang="ts">
      import { CodeDiff, Slide } from '@slidecraft/core'
      const badLines = { not: 'array' }
      </script>
      <template><Slide title="T"><CodeDiff :lines="(badLines as any)" language="ts" /></Slide></template>
    `,
    'BadTm.vue': `
      <script setup lang="ts">
      import { Slide, useSlideI18n } from '@slidecraft/core'
      const { tm } = useSlideI18n()
      const list = tm<string[]>('missingList')
      const first = list.map((x) => x)
      </script>
      <template><Slide title="T"><p>{{ first }}</p></Slide></template>
    `,
    'entry.ts': `
      import BadDiff from './BadDiff.vue'
      import BadTm from './BadTm.vue'
      export default {
        id: 'ssr-failures',
        defaultLocale: 'zh-CN',
        locales: ['zh-CN', 'en'],
        messages: { 'zh-CN': { title: 'T' }, en: { title: 'T en' } },
        slides: [
          { id: 'bad-diff', component: BadDiff, content: { 'zh-CN': { title: 'A', section: 'S' }, en: { title: 'A en', section: 'S' } } },
          { id: 'bad-tm', component: BadTm, content: { 'zh-CN': { title: 'B', section: 'S' }, en: { title: 'B en', section: 'S' } } },
        ],
      }
    `,
  })
  const check = await checkDeckContent({ entry, root: repoRoot })
  assert.equal(check.ok, false)
  const failures = check.errors.filter((e) => e.rule === 'slide-render-failed')
  assert.equal(failures.length, 4, JSON.stringify(failures))
  const diffZh = failures.find((e) => e.slideId === 'bad-diff' && e.locale === 'zh-CN')
  assert.ok(diffZh, '应包含 zh-CN 的 CodeDiff 失败')
  assert.match(diffZh.message, /CodeDiff lines 必须是代码字符串或 DiffLine 数组/)
  assert.ok(diffZh.file.endsWith('BadDiff.vue'))
  assert.ok(
    typeof diffZh.details?.stack === 'string' &&
      (diffZh.details.stack.includes('CodeDiff.vue') || diffZh.details.stack.includes('core/dist/')),
    `失败堆栈应包含 CodeDiff.vue 源码帧或预构建 core dist 帧：${diffZh.details?.stack}`,
  )
  const tmZh = failures.find((e) => e.slideId === 'bad-tm' && e.locale === 'zh-CN')
  assert.ok(tmZh)
  assert.match(tmZh.message, /Cannot read properties of undefined \(reading 'map'\)/)
  assert.ok(failures.some((e) => e.slideId === 'bad-tm' && e.locale === 'en'), '单页单语言失败不应阻断其它语言烟测')

  const smokeOff = await checkDeckContent({ entry, root: repoRoot, config: { ssrSmoke: false } })
  assert.equal(smokeOff.ok, true, `ssrSmoke:false 应跳过烟测：${JSON.stringify(smokeOff.errors)}`)
  const optionOff = await checkDeckContent({ entry, root: repoRoot, ssrSmoke: false })
  assert.equal(optionOff.ok, true)

  const cmdDefault = await runContentCommand({ cwd: repoRoot, entries: [entry], outDir: path.join(tmpRoot, 'out-default') })
  await resetExitCode()
  assert.equal(cmdDefault.exitCode, 1)
  assert.ok(cmdDefault.report.issues.some((i) => i.rule === 'slide-render-failed' && i.severity === 'error'))

  const cmdRuleOff = await runContentCommand({
    cwd: repoRoot,
    entries: [entry],
    outDir: path.join(tmpRoot, 'out-rule-off'),
    config: { rules: { 'slide-render-failed': 'off' } },
  })
  await resetExitCode()
  assert.equal(cmdRuleOff.exitCode, 0, JSON.stringify(cmdRuleOff.report.issues))
})

test('无限自递归组件在 SSR 下捕获栈溢出不炸掉 content 进程；豁免注释仅跳过静态规则', async () => {
  const entry = await writeCourse('ssr-infinite-recursion', {
    'InfiniteNode.vue': `
      <template>
        <!-- slidecraft-allow-self-reference -->
        <div class="loop"><InfiniteNode /></div>
      </template>
    `,
    'GoodSlide.vue': `
      <script setup lang="ts">import { Slide } from '@slidecraft/core'</script>
      <template><Slide title="正常页"><p>healthy sibling</p></Slide></template>
    `,
    'entry.ts': `
      import InfiniteNode from './InfiniteNode.vue'
      import GoodSlide from './GoodSlide.vue'
      ${deckEntry(`
        { id: 'infinite', component: InfiniteNode, content: { 'zh-CN': { title: 'A', section: 'S' } } },
        { id: 'good', component: GoodSlide, content: { 'zh-CN': { title: 'B', section: 'S' } } }
      `)}
    `,
  })
  const check = await checkDeckContent({ entry, root: repoRoot })
  assert.equal(check.ok, false)
  assert.equal(check.errors.filter((e) => e.rule === 'slide-self-reference').length, 0)
  const failures = check.errors.filter((e) => e.rule === 'slide-render-failed')
  assert.equal(failures.length, 1, JSON.stringify(failures))
  assert.equal(failures[0].slideId, 'infinite')
  assert.match(failures[0].message, /Maximum call stack size exceeded/)

  const siblingOnly = await writeCourse('ssr-after-crash', {
    'OkSlide.vue': '<template><div>still alive</div></template>',
    'entry.ts': `
      import Ok from './OkSlide.vue'
      ${deckEntry(`{ id: 'after-crash', component: Ok, content: { 'zh-CN': { title: 'OK', section: 'S' } } }`)}
    `,
  })
  const afterCheck = await checkDeckContent({ entry: siblingOnly, root: repoRoot })
  assert.equal(afterCheck.ok, true, JSON.stringify(afterCheck.errors))
})

test('静态结构校验未通过时跳过 SSR 烟测避免噪音', async () => {
  const entry = await writeCourse('static-fail-skips-ssr', {
    'ThrowsInSsr.vue': `
      <script setup lang="ts">throw new Error('should-not-run-ssr-smoke')</script>
      <template><div>never</div></template>
    `,
    'entry.ts': `
      import Bad from './ThrowsInSsr.vue'
      ${deckEntry(`{ id: 'missing-section', component: Bad, content: { 'zh-CN': { title: '只有标题' } } }`)}
    `,
  })
  const check = await checkDeckContent({ entry, root: repoRoot })
  assert.equal(check.ok, false)
  assert.ok(check.errors.some((e) => e.rule === 'content-base-field-missing'))
  assert.equal(check.errors.some((e) => e.rule === 'slide-render-failed'), false)
})
