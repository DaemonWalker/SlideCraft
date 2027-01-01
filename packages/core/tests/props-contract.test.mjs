import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const coreDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readCore = (relPath) => fs.readFileSync(path.join(coreDir, relPath), 'utf8')

const extractDefaultsBlock = (source, label) => {
  const marker = source.indexOf('withDefaults(defineProps<')
  assert.notEqual(marker, -1, `${label} 应使用 withDefaults`)
  const defaultsStart = source.indexOf('>(), {', marker)
  assert.notEqual(defaultsStart, -1, `${label} 应有 withDefaults 默认值对象`)
  const openBrace = source.indexOf('{', defaultsStart + 3)
  let depth = 0
  for (let index = openBrace; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1
    if (source[index] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(openBrace + 1, index)
    }
  }
  assert.fail(`${label} defaults 对象未闭合`)
}

test('列表组件 items 均为可选且配 () => [] 工厂默认', () => {
  for (const [file, itemType] of [
    ['components/content/TagList.vue', 'string'],
    ['components/content/FlowDiagram.vue', 'FlowItem'],
    ['components/content/Timeline.vue', 'TimelineItem'],
    ['components/layout/ProcessLayout.vue', 'ProcessStep'],
  ]) {
    const source = readCore(`src/${file}`)
    assert.match(source, new RegExp(`items\\?: ${itemType}\\[\\]`), `${file} items 应为可选`)
    const defaults = extractDefaultsBlock(source, file)
    assert.match(defaults, /items:\s*\(\)\s*=>\s*\[\]/, `${file} items 默认应为工厂函数`)
  }

  const tagList = readCore('src/components/content/TagList.vue')
  assert.match(tagList, /ariaLabel\?: string/)
  assert.match(extractDefaultsBlock(tagList, 'TagList'), /ariaLabel:\s*''/)
  assert.match(tagList, /:aria-label="ariaLabel \|\| t\('app\.tagList\.ariaLabel'\)"/)

  for (const file of ['components/content/FlowDiagram.vue', 'components/content/Timeline.vue']) {
    const source = readCore(`src/${file}`)
    assert.ok(source.includes(':key="`${item.title}-${index}`"'), `${file} 列表 key 应包含 index`)
    assert.ok(!source.includes(':key="item.title"'), `${file} 不应仅用 item.title 作 key`)
  }
})

test('SectionLayout description 运行时默认值为空串且 v-if 不变', () => {
  const source = readCore('src/components/layout/SectionLayout.vue')
  assert.match(extractDefaultsBlock(source, 'SectionLayout'), /description:\s*''/)
  assert.ok(source.includes('<p v-if="description">{{ description }}</p>'))
})

test('RequestResponse label props 可选、用 ?? 回退字典且 response 无冗余默认', () => {
  const source = readCore('src/components/content/RequestResponse.vue')
  for (const prop of ['requestLabel', 'responseLabel', 'headersLabel', 'bodyLabel']) {
    assert.match(source, new RegExp(`${prop}\\?: string`), `缺少 ${prop}?: string`)
  }
  const defaults = extractDefaultsBlock(source, 'RequestResponse')
  assert.doesNotMatch(defaults, /\bresponse\s*:/, 'withDefaults 不应保留 response: undefined')
  assert.doesNotMatch(defaults, /requestLabel\s*:|responseLabel\s*:/, 'request/response label 不应写死默认值')
  for (const [prop, key] of [
    ['requestLabel', 'requestLabel'],
    ['responseLabel', 'responseLabel'],
    ['headersLabel', 'headersLabel'],
    ['bodyLabel', 'bodyLabel'],
  ]) {
    assert.ok(
      source.includes(`props.${prop} ?? t('app.requestResponse.${key}')`),
      `${prop} 应通过 ?? 回退到 app.requestResponse.${key}`,
    )
  }
  assert.ok(source.includes(':aria-label="caption || `${resolvedRequestLabel} / ${resolvedResponseLabel}`"'))
  assert.equal((source.match(/<h3>\{\{ resolvedHeadersLabel \}\}<\/h3>/g) ?? []).length, 2)
  assert.equal((source.match(/<h3>\{\{ resolvedBodyLabel \}\}<\/h3>/g) ?? []).length, 2)
})

test('共享类型 StepItem / SemanticTone 定义与收敛一致', () => {
  const typesSource = readCore('src/components/types.ts')
  assert.match(typesSource, /export interface StepItem \{\s*title: string\s*description\?: string\s*\}/)
  assert.match(typesSource, /export type SemanticTone = 'default' \| 'accent' \| 'warning' \| 'success'/)

  for (const [file, name] of [
    ['components/content/CycleDiagram.vue', 'CycleStep'],
    ['components/content/FlowDiagram.vue', 'FlowItem'],
    ['components/content/StepReveal.vue', 'StepRevealStep'],
    ['components/layout/ProcessLayout.vue', 'ProcessStep'],
  ]) {
    const source = readCore(`src/${file}`)
    assert.ok(source.includes("import type { StepItem } from '../types'"), `${file} 应从 ../types 导入 StepItem`)
    assert.ok(source.includes(`export interface ${name} extends StepItem {}`), `${file} ${name} 应继承 StepItem`)
  }

  assert.match(readCore('src/components/content/Card.vue'), /type: String as PropType<SemanticTone>/)
  assert.match(readCore('src/components/content/Card.vue'), /validator: \(value: string\)/)
  assert.match(readCore('src/components/content/Callout.vue'), /PropType<Exclude<SemanticTone, 'default'>>/)
  assert.match(readCore('src/components/content/Callout.vue'), /validator: \(value: string\)/)
  assert.match(readCore('src/components/content/SequenceDiagram.vue'), /tone\?: SemanticTone/)
})

test('公共入口导出清理与保留项符合契约', () => {
  const indexSource = readCore('src/index.ts')
  assert.ok(indexSource.includes("export * from './components'"))
  assert.ok(!indexSource.includes("export { LanguagePicker } from './components'"))
  assert.ok(readCore('src/components/index.ts').includes("export { default as LanguagePicker } from './LanguagePicker.vue'"))
  assert.ok(indexSource.includes("export type { StepItem, SemanticTone } from './components/types'"))
  assert.ok(indexSource.includes("export type { CodeHighlightRange } from './components/content/CodeBlock.vue'"))
  assert.ok(indexSource.includes("export type { SlideInput } from './core/define'"))
  for (const legacy of [
    "export type { CycleStep } from './components/content/CycleDiagram.vue'",
    "export type { FlowItem } from './components/content/FlowDiagram.vue'",
    "export type { StepRevealChange, StepRevealStep } from './components/content/StepReveal.vue'",
    "export type { ProcessStep } from './components/layout/ProcessLayout.vue'",
  ]) {
    assert.ok(indexSource.includes(legacy), `index.ts 应保留 ${legacy}`)
  }

  const defineSource = readCore('src/core/define.ts')
  assert.ok(!defineSource.includes('export type { DeckMessages'))
  assert.ok(!defineSource.includes('DeckMessages'))
  assert.ok(!defineSource.includes('Locale,'))

  const i18nSource = readCore('src/i18n/index.ts')
  assert.ok(i18nSource.includes('type AppDictShape = WidenStrings<typeof zhAppDict>'))
  assert.ok(i18nSource.includes('const jaAppDict: AppDictShape = {'))
  assert.ok(i18nSource.includes('const enAppDict: AppDictShape = {'))
  assert.ok(i18nSource.includes("export type MessageTree = { [key: string]: MessageValue }"))
  assert.ok(i18nSource.includes("const messages = reactive<Record<Locale, MessageTree>>({ 'zh-CN': zhCN, ja, en })"))
})

test('UI-1 状态修复分支落在源码 watch 与生命周期中', () => {
  const typewriter = readCore('src/components/content/TypewriterText.vue')
  assert.match(typewriter, /const showFullStatic = \(\) => \{[\s\S]*setProgress\(props\.tokens\.length\)/)
  assert.match(typewriter, /watch\(\(\) => props\.tokens, \(\) => \{\s*if \(props\.autoPlay\) reset\(\)\s*else showFullStatic\(\)/)
  assert.match(typewriter, /watch\(\(\) => props\.autoPlay, \(enabled\) => \{\s*if \(enabled\) play\(\)\s*else showFullStatic\(\)/)
  assert.ok(typewriter.includes("'update:progress': [count: number]"))
  assert.ok(!typewriter.includes('progress?: number'), '不应新增 progress prop')
  assert.ok(typewriter.includes('defineExpose({ play, pause, reset })'))

  const stepReveal = readCore('src/components/content/StepReveal.vue')
  assert.match(stepReveal, /onActivated\(\(\) => \{\s*if \(props\.restartOnEnter\) reset\(\)\s*\}\)/)
  assert.ok(stepReveal.includes("const initialStep = clampStep(props.activeStep)"))
  assert.ok(stepReveal.includes("setStep(initialStep, currentStep.value > initialStep ? 'backward' : 'forward')"))
  assert.ok(stepReveal.includes("document.addEventListener('keydown', onKeydown, true)"))
})
