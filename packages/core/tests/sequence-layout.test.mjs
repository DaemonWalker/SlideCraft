import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SEQUENCE_BASE_HEIGHT,
  SEQUENCE_MIN_MESSAGE_GAP,
  SEQUENCE_START_Y,
  computeSequenceLayout,
} from '../src/components/content/sequenceLayout.ts'

const ids = new Set(['a', 'b', 'c'])
const msg = (from, to, label = `${from}->${to}`) => ({ from, to, label })

test('SequenceDiagram 默认 gap=76 且无自调用紧邻时保持原坐标、标签基线与总高度公式', () => {
  const result = computeSequenceLayout({
    participantIds: ids,
    messages: [msg('a', 'b'), msg('b', 'c'), msg('c', 'a', 'return')],
    messageGap: 76,
  })
  assert.equal(result.droppedCount, 0)
  assert.equal(result.effectiveGap, 76)
  assert.deepEqual(result.items.map((item) => item.y), [128, 204, 280])
  assert.deepEqual(result.items.map((item) => item.labelY), [117, 193, 269])
  assert.equal(result.items[0].slot, 76)
  assert.equal(result.items[0].self, false)
  assert.equal(result.height, SEQUENCE_BASE_HEIGHT + 3 * 76)
  assert.equal(result.items[0].labelTop, 102)
  assert.equal(result.items[0].labelBottom, 122)
})

test('SequenceDiagram 自调用紧跟普通消息且 gap 收敛到 56 时标签行盒净距 >=16px、基线差 >=32px', () => {
  const result = computeSequenceLayout({
    participantIds: ids,
    messages: [msg('a', 'a', 'self'), msg('a', 'b', 'next'), msg('b', 'b', 'self2'), msg('a', 'b', 'last')],
    messageGap: 44,
  })
  assert.equal(result.effectiveGap, SEQUENCE_MIN_MESSAGE_GAP)
  assert.deepEqual(result.items.map((item) => item.slot), [72, 56, 72, 56])
  assert.deepEqual(result.items.map((item) => item.y), [128, 200, 256, 328])

  const selfItem = result.items[0]
  const nextItem = result.items[1]
  assert.equal(selfItem.self, true)
  assert.equal(selfItem.labelY, selfItem.y + 22)
  assert.equal(nextItem.labelY, nextItem.y - 11)
  assert.ok(nextItem.labelTop - selfItem.labelBottom >= 16, `净距 ${nextItem.labelTop - selfItem.labelBottom}`)
  assert.ok(nextItem.labelY - selfItem.labelY >= 32, `基线差 ${nextItem.labelY - selfItem.labelY}`)
  assert.equal(result.height, SEQUENCE_BASE_HEIGHT + 72 + 56 + 72 + 56)

  const defaultGapSelf = computeSequenceLayout({
    participantIds: ids,
    messages: [msg('a', 'a'), msg('a', 'b')],
    messageGap: 76,
  })
  assert.deepEqual(defaultGapSelf.items.map((item) => item.y), [128, 204])
})

test('SequenceDiagram 非法 from/to 消息被过滤、不计入行高并返回 droppedCount', () => {
  const result = computeSequenceLayout({
    participantIds: ids,
    messages: [msg('a', 'b'), msg('missing', 'b'), msg('a', 'ghost'), msg('b', 'a')],
    messageGap: 76,
  })
  assert.equal(result.items.length, 2)
  assert.equal(result.validMessages.length, 2)
  assert.equal(result.droppedCount, 2)
  assert.deepEqual(result.items.map((item) => item.sourceIndex), [0, 3])
  assert.deepEqual(result.items.map((item) => item.index), [0, 1])
  assert.deepEqual(result.items.map((item) => item.y), [128, 204])
  assert.equal(result.height, 164 + 2 * 76)
})

test('SequenceDiagram 无消息与未传 messageGap 时行为稳定', () => {
  const empty = computeSequenceLayout({ participantIds: ids, messages: [] })
  assert.equal(empty.height, SEQUENCE_BASE_HEIGHT)
  assert.equal(empty.effectiveGap, 76)
  assert.equal(empty.items.length, 0)
  const nanGap = computeSequenceLayout({ participantIds: ids, messages: [msg('a', 'b')], messageGap: Number.NaN })
  assert.equal(nanGap.effectiveGap, 76)
  assert.equal(SEQUENCE_START_Y, 128)
})
