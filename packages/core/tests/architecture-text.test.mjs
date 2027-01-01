import test from 'node:test'
import assert from 'node:assert/strict'
import { estimateTextWidthEm, wrapNodeText } from '../src/components/content/architectureText.ts'

test('ArchitectureDiagram 短标题与常见 ASCII 标题在默认 190 宽度下不折行', () => {
  assert.deepEqual(wrapNodeText('API service', 20, 190 - 24, 2, true), { lines: ['API service'], truncated: false })
  assert.deepEqual(wrapNodeText('身份认证服务', 20, 166, 2, true), { lines: ['身份认证服务'], truncated: false })
})

test('ArchitectureDiagram 超长文本最多折 2 行、末行带省略号且宽度预算内', () => {
  const longTitle = '分布式订单履约与库存协同治理平台核心引擎架构设计'
  const title = wrapNodeText(longTitle, 20, 166, 2, true)
  assert.equal(title.truncated, true)
  assert.equal(title.lines.length, 2)
  assert.ok(title.lines[1].endsWith('…'))

  const asciiDesc = 'Handles synchronous request validation, idempotency checks and persistent order storage for every tenant.'
  const desc = wrapNodeText(asciiDesc, 14, 166, 2, true)
  assert.equal(desc.truncated, true)
  assert.equal(desc.lines.length, 2)
  assert.ok(desc.lines[1].endsWith('…'))
  for (const line of desc.lines) {
    assert.ok(estimateTextWidthEm(line) * 14 <= 166, `line width ${estimateTextWidthEm(line) * 14}`)
  }
  const joinedCjk = title.lines.join('')
  assert.ok(longTitle.startsWith(joinedCjk.replace('…', '')) || title.lines.every((line) => longTitle.includes(line.replace('…', ''))))
})

test('ArchitectureDiagram wrap=false 保持单行原文且不报截断', () => {
  const text = '一段非常长不需要自动折行的说明文字'
  assert.deepEqual(wrapNodeText(text, 14, 166, 2, false), { lines: [text], truncated: false })
  assert.deepEqual(wrapNodeText('', 14, 166, 2, true), { lines: [], truncated: false })
})
