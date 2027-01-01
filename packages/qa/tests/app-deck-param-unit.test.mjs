import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { resolveDeckParam } from '../../../app/src/deckParam.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

test('resolveDeckParam：无参/空字符串映射 demo，blueprint 映射蓝图，其余非空值明确返回 unknown', () => {
  assert.deepEqual(resolveDeckParam(''), { kind: 'demo', value: null })
  assert.deepEqual(resolveDeckParam('?foo=1'), { kind: 'demo', value: null })
  assert.deepEqual(resolveDeckParam('?deck='), { kind: 'demo', value: null })
  assert.deepEqual(resolveDeckParam('?deck=blueprint'), { kind: 'blueprint', value: 'blueprint' })
  for (const value of ['demo', 'missing', 'blueprint2', 'unknown%20deck']) {
    const expected = decodeURIComponent(value)
    assert.deepEqual(resolveDeckParam(`?deck=${value}`), { kind: 'unknown', value: expected })
  }
})

test('main.ts 对 unknown 分支渲染提示页且不挂载 demo 外壳', () => {
  const source = fs.readFileSync(path.join(repoRoot, 'app/src/main.ts'), 'utf8')
  assert.ok(source.includes("resolution.kind === 'unknown'"))
  assert.ok(source.includes('未知课件参数'))
  assert.ok(source.includes("resolution.kind === 'blueprint' ? blueprintDeck : demoDeck"))
  assert.ok(!path.join(repoRoot, 'app/src/deckParam.ts').includes('/src/showcase/'))
})
