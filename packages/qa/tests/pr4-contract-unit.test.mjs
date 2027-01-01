import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateDeckDefinition } from '../src/content-check/rules.ts'
import { KNOWN_RULE_NAMES, validateQaConfig } from '../src/config.ts'
import { engineeringBlueprintTypographyProfile } from '../src/typography.ts'
import { collectDiagramMarkerFindingsInBrowser } from '../src/diagram-markers.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-pr4-unit-'))

function makeDeck(source) {
  const file = path.join(tmpRoot, `Case${Math.random().toString(36).slice(2)}.vue`)
  fs.writeFileSync(file, source, 'utf8')
  return {
    id: 'pr4-unit',
    defaultLocale: 'zh-CN',
    messages: { 'zh-CN': { title: '课件标题' } },
    slides: [{
      id: 's1',
      component: { __file: file },
      content: { 'zh-CN': { title: '标题', section: '章节', notes: '备注' } },
    }],
  }
}

test('checkStaticProps：tone 字面量白名单、复杂表达式跳过与 Sequence/Architecture 对象字面量解析', () => {
  const bad = validateDeckDefinition(makeDeck(`
    <template>
      <Card tone="blue" />
      <Card tone="success" />
      <Card :tone="'green'" />
      <Card :tone="dynamicTone" />
      <Callout tone="default" />
      <Callout tone="accent" />
      <SequenceDiagram :participants="[{ id: 'a', tone: 'blue' }, { id: 'b', tone: dynamicTone }]" />
      <ArchitectureDiagram :edges="[{ from: 'a', to: 'b', tone: 'accent' }, { from: 'b', to: 'c', tone: 'warning' }]" />
    </template>
  `), { cwd: tmpRoot })
  const tones = bad.filter((issue) => issue.rule === 'invalid-tone')
  assert.equal(tones.length, 5, JSON.stringify(tones))
  assert.ok(tones.every((issue) => issue.severity === 'error' && !issue.bypassRules))
  assert.ok(tones.some((issue) => issue.path === 'participants[].tone' && issue.message.includes('blue')))
  assert.ok(tones.some((issue) => issue.path === 'edges[].tone' && issue.message.includes('accent') && issue.message.includes("'success'")))
  assert.ok(tones.every((issue) => issue.message.includes("蓝色用 'accent'，绿色用 'success'")))

  const staticOnly = bad.filter((issue) => issue.rule !== 'slide-self-reference')
  assert.equal(staticOnly.length, 5, JSON.stringify(staticOnly))
})

test('CycleDiagram 静态 :items 数组 >5 报 diagram-items-limit，动态或复杂表达式跳过', () => {
  const issues = validateDeckDefinition(makeDeck(`
    <template>
      <CycleDiagram :items="[1, 2, 3, 4, 5, 6]" />
      <CycleDiagram :items="['a', 'b', 'c', 'd', 'e']" />
      <CycleDiagram :items="steps" />
      <CycleDiagram :items="[...base, 7, 8]" />
    </template>
  `), { cwd: tmpRoot })
  const limits = issues.filter((issue) => issue.rule === 'diagram-items-limit')
  assert.equal(limits.length, 1, JSON.stringify(issues))
  assert.equal(limits[0].details.count, 6)
})

test('新增 4 个规则均登记 KNOWN_RULE_NAMES 且可被 validateQaConfig 的 rules 覆盖', () => {
  for (const rule of ['invalid-tone', 'diagram-items-limit', 'diagram-items-truncated', 'diagram-invalid-reference']) {
    assert.ok(KNOWN_RULE_NAMES.has(rule), rule)
    assert.deepEqual(validateQaConfig({ rules: { [rule]: 'warning' } }), { rules: { [rule]: 'warning' } })
    assert.deepEqual(validateQaConfig({ rules: { [rule]: 'off' } }), { rules: { [rule]: 'off' } })
  }
})

test('engineeringBlueprintTypographyProfile exceptions 全部非空、去重且 word-weight 白名单固定', () => {
  assert.deepEqual(engineeringBlueprintTypographyProfile.allowedFontWeights, [400, 600, 700, 800])
  const { exceptions } = engineeringBlueprintTypographyProfile
  assert.ok(exceptions.length >= 30)
  for (const selector of exceptions) {
    assert.equal(typeof selector, 'string')
    assert.ok(selector.trim().length > 0)
    assert.equal(selector, selector.trim())
  }
  assert.equal(new Set(exceptions).size, exceptions.length)
})

test('collectDiagramMarkerFindingsInBrowser 自包含且只上报有效截断/丢弃标记', () => {
  const previousDocument = globalThis.document
  const fakeElement = (attrs) => ({ getAttribute: (key) => (key in attrs ? attrs[key] : null) })
  try {
    globalThis.document = {
      querySelectorAll: (selector) => {
        if (selector === '[data-cycle-truncated="true"]') return [fakeElement({ 'data-item-count': '7' })]
        if (selector === '[data-sequence-dropped-messages]') {
          return [fakeElement({ 'data-sequence-dropped-messages': '2' }), fakeElement({ 'data-sequence-dropped-messages': '0' })]
        }
        return []
      },
    }
    const findings = collectDiagramMarkerFindingsInBrowser()
    assert.equal(findings.length, 2)
    assert.deepEqual(findings.map((f) => f.rule), ['diagram-items-truncated', 'diagram-invalid-reference'])
    assert.equal(findings[0].details.itemCount, 7)
    assert.equal(findings[1].details.droppedCount, 2)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  }
})

test('core 源码所有显式 font-weight 数值都在 [400,600,700,800] 白名单内', () => {
  const coreSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../core/src')
  const allowed = new Set([400, 600, 700, 800])
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(vue|css|ts)$/.test(entry.name)) {
        const content = fs.readFileSync(full, 'utf8')
        for (const match of content.matchAll(/font-weight:\s*(\d+)/g)) {
          assert.ok(allowed.has(Number(match[1])), `${full}: font-weight ${match[1]}`)
        }
      }
    }
  }
  walk(coreSrc)
})

process.on('exit', () => {
  fs.rmSync(tmpRoot, { recursive: true, force: true })
})
