import test from 'node:test'
import assert from 'node:assert/strict'
import { locales } from '../src/core/locales.ts'
import {
  findFirst,
  interpolateMessage,
  readMessageTree,
  resolveStringWithFallback,
} from '../src/i18n/messageUtils.ts'

test('locales 单源数组保持框架三语言且只读元组顺序', () => {
  assert.deepEqual([...locales], ['zh-CN', 'ja', 'en'])
  assert.equal(locales.length, 3)
  assert.deepEqual(locales, ['zh-CN', 'ja', 'en'])
})

test('interpolateMessage 替换参数且保留未提供参数的占位符', () => {
  assert.equal(
    interpolateMessage('Hello {name}, you have {count} items ({missing})', { name: 'Ada', count: 3 }),
    'Hello Ada, you have 3 items ({missing})',
  )
  assert.equal(interpolateMessage('{a}/{a}', { a: 'x' }), 'x/x')
  assert.equal(interpolateMessage('Hello {name}'), 'Hello {name}')
  assert.equal(interpolateMessage('no placeholders', { a: 'x' }), 'no placeholders')
})

test('interpolateMessage 不把替换值里的 $ 特殊模式当作替换语法', () => {
  const replacement = { name: "$& $' $` $$" }
  assert.equal(
    interpolateMessage('value={name}!', replacement),
    'value=$& $\' $` $$!',
  )
  assert.equal(interpolateMessage('{a} {b}', { a: '$&', b: "$'" }), "$& $'")
})

test('readMessageTree 按点分路径读取嵌套对象并拒绝数组索引穿透', () => {
  const tree = {
    app: {
      title: 'Hello',
      nested: { count: 0, list: ['a', 'b'], empty: '' },
    },
  }
  assert.equal(readMessageTree(tree, 'app.title'), 'Hello')
  assert.equal(readMessageTree(tree, 'app.nested.count'), 0)
  assert.equal(readMessageTree(tree, 'app.nested.empty'), '')
  assert.deepEqual(readMessageTree(tree, 'app.nested.list'), ['a', 'b'])
  assert.equal(readMessageTree(tree, 'app.nested.list.0'), undefined)
  assert.equal(readMessageTree(tree, 'app.missing.deep'), undefined)
  assert.equal(readMessageTree(tree, 'app.title.x'), undefined)
  assert.equal(readMessageTree(null, 'a.b'), undefined)
  assert.equal(readMessageTree(tree, ''), undefined)
})

test('候选查找跳过 undefined/null/数字/对象等非字符串值', () => {
  assert.equal(resolveStringWithFallback([123, undefined, null, { a: 1 }, ['x'], 'found', 'later']), 'found')
  assert.equal(resolveStringWithFallback([undefined, null, 42, '', {}].slice(0, 4).concat('after-empty')), '')
  assert.equal(resolveStringWithFallback([undefined, null, 42, {}]), undefined)
  assert.equal(resolveStringWithFallback([]), undefined)
})

test('findFirst 支持自定义类型守卫', () => {
  const isNumber = (value) => typeof value === 'number'
  assert.equal(findFirst(['a', null, 7, 9], isNumber), 7)
  assert.equal(findFirst(['a', null], isNumber), undefined)
})
