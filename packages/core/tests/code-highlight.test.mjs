import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  highlightLine,
  normalizeCode,
  tokenizeLine,
} from '../src/components/content/codeHighlight.ts'
import {
  createJsonPathHighlightRanges,
  parseHighlightPath,
} from '../src/components/content/jsonPathHighlight.ts'

const sliceRanges = (code, ranges) => {
  const lines = normalizeCode(code).split('\n')
  return ranges.map((range) => ({
    line: range.line,
    text: lines[range.line - 1].slice(range.start, range.end),
  }))
}

test('number tokens recognize negative, decimal and scientific notation', () => {
  const tokens = highlightLine('a = -12; b = 1.5e-3; c = -2E+4; d = 3.14', 'python')
  const numbers = tokens.filter((token) => token.tone === 'number').map((token) => token.text)
  assert.deepEqual(numbers, ['-12', '1.5e-3', '-2E+4', '3.14'])
})

test('numbers inside identifiers are not split and 1.2.3 stays uncolored', () => {
  for (const sample of ['foo123', 'v2', '$x1']) {
    const tokens = highlightLine(sample, 'javascript')
    assert.equal(tokens.some((token) => token.tone === 'number'), false)
    assert.equal(tokens.map((token) => token.text).join(''), sample)
  }
  const versionTokens = highlightLine('1.2.3', 'javascript')
  assert.equal(versionTokens.some((token) => token.tone === 'number'), false)
  assert.equal(versionTokens.map((token) => token.text).join(''), '1.2.3')
  assert.equal(highlightLine('1.2.3 4.5', 'javascript').filter((t) => t.tone === 'number').length, 1)
})

test('numbers inside strings and comments keep string/comment tone', () => {
  const stringTokens = highlightLine('const s = "-12 1.5e-3"', 'typescript')
  assert.deepEqual(stringTokens.filter((t) => t.tone === 'number'), [])
  assert.ok(stringTokens.some((t) => t.tone === 'string' && t.text.includes('-12')))

  const commentTokens = highlightLine('# -42', 'python')
  assert.deepEqual(commentTokens, [{ text: '# -42', tone: 'comment' }])
  const slashComment = highlightLine('// -99', 'javascript')
  assert.ok(slashComment.every((t) => t.tone === 'comment'))
})

test('highlightLine and tokenizeLine preserve exact text on multiline, empty and CRLF input', () => {
  const crlfCode = 'const a = -12\r\n\r\n  return "x2"  // 99\r\n'
  const normalized = normalizeCode(crlfCode)
  assert.equal(normalized, 'const a = -12\n\n  return "x2"  // 99\n')

  for (const line of normalized.split('\n')) {
    assert.equal(highlightLine(line, 'typescript').map((t) => t.text).join(''), line)
    assert.equal(tokenizeLine(line, 1, 'typescript', true, []).map((t) => t.text).join(''), line)
    assert.equal(tokenizeLine(line, 1, 'typescript', false, []).map((t) => t.text).join(''), line)
  }
  assert.deepEqual(highlightLine(''), [{ text: '' }])
})

test('tokenizeLine splits at highlightRanges boundaries with correct columns and line numbers', () => {
  const line = 'const x = 42'
  const ranges = [
    { line: 2, start: 6, end: 11 },
    { line: 1, start: 0, end: 5 },
    { line: 2, start: 0, end: 0 },
  ]
  const tokens = tokenizeLine(line, 2, 'typescript', true, ranges)
  assert.equal(tokens.map((t) => t.text).join(''), line)
  const highlightedText = tokens.filter((t) => t.rangeHighlighted).map((t) => t.text).join('')
  assert.equal(highlightedText, 'x = 4')
  assert.ok(tokens.some((token) => token.text === 'const' && token.tone === 'keyword'))

  const plainTokens = tokenizeLine(line, 2, 'typescript', false, ranges)
  assert.ok(plainTokens.every((t) => t.tone === undefined))
  assert.equal(plainTokens.filter((t) => t.rangeHighlighted).map((t) => t.text).join(''), 'x = 4')
})

test('json paths with dots in keys do not collide and use bracket quoting', () => {
  const code = '{"a.b": {"c": 1}, "a": {"b": {"c": 2}}}'
  const nested = createJsonPathHighlightRanges(code, ['a.b.c'])
  const dotted = createJsonPathHighlightRanges(code, ['["a.b"].c'])
  assert.deepEqual(sliceRanges(code, nested).map((item) => item.text), ['"c": 2'])
  assert.deepEqual(sliceRanges(code, dotted).map((item) => item.text), ['"c": 1'])

  assert.deepEqual(parseHighlightPath('items[0].id'), ['items', 0, 'id'])
  assert.deepEqual(parseHighlightPath("['a.b']"), ['a.b'])
  assert.deepEqual(parseHighlightPath('a["x.y"]'), ['a', 'x.y'])
  assert.deepEqual(parseHighlightPath('["a\\"b"]'), ['a"b'])
})

test('json array indices, key+value range semantics and root path highlight', () => {
  const code = '{\n  "items": [\n    { "id": 7, "name": "x" }\n  ],\n  "user": { "name": "Ann" }\n}'
  const itemRanges = createJsonPathHighlightRanges(code, ['items[0].id'])
  assert.deepEqual(sliceRanges(code, itemRanges), [{ line: 3, text: '"id": 7' }])

  const userRanges = createJsonPathHighlightRanges(code, ['user'])
  assert.deepEqual(sliceRanges(code, userRanges), [{ line: 5, text: '"user": { "name": "Ann" }' }])

  const rootRanges = createJsonPathHighlightRanges(code, [''])
  assert.ok(rootRanges.length >= 5)
  assert.equal(rootRanges[0].line, 1)
  assert.equal(rootRanges[0].start, 0)
  assert.equal(createJsonPathHighlightRanges('  42\n', [''])[0].start, 2)
  assert.deepEqual(createJsonPathHighlightRanges(code, ['   ']), [])
  assert.deepEqual(createJsonPathHighlightRanges(code, ['foo.bar']), [])
  assert.deepEqual(parseHighlightPath(''), [])
  assert.throws(() => parseHighlightPath('   '))
})

test('json path highlight produces equivalent ranges for LF and CRLF', () => {
  const lf = '{\n  "a.b": [\n    -1.5e-2,\n    20\n  ]\n}\n'
  const crlf = lf.replace(/\n/g, '\r\n')
  const paths = ['["a.b"]', '["a.b"][0]', '']
  assert.deepEqual(
    createJsonPathHighlightRanges(crlf, paths),
    createJsonPathHighlightRanges(lf, paths),
  )
})

test('invalid paths are skipped independently without breaking valid paths', () => {
  const code = '{\n  "a": { "b": 1 },\n  "items": [10]\n}'
  const baseline = createJsonPathHighlightRanges(code, ['a.b', 'items[0]'])
  assert.ok(baseline.length > 0)
  const mixed = createJsonPathHighlightRanges(code, [
    'a.b',
    'a["b',
    'foo[',
    'items[0]',
    'a..b',
    '',
    '   ',
  ])
  assert.deepEqual(mixed.filter((_, index) => index < 2), baseline.slice(0, 2))
  assert.ok(mixed.length > baseline.length)
  assert.deepEqual(createJsonPathHighlightRanges(code, ['a["b', 'foo[', '   ']), [])
  assert.doesNotThrow(() => parseHighlightPath('items[0]'))
  assert.throws(() => parseHighlightPath('a["b'))
  assert.throws(() => parseHighlightPath('foo['))
})

test('CodeBlock.vue re-exports CodeHighlightRange and index.ts path stays valid', () => {
  const componentUrl = new URL('../src/components/content/CodeBlock.vue', import.meta.url)
  const componentSource = readFileSync(componentUrl, 'utf8')
  assert.match(componentSource, /import type \{ CodeHighlightRange \} from '\.\/codeHighlight'/)
  assert.match(componentSource, /export type \{ CodeHighlightRange \}/)
  assert.ok(!componentSource.includes('const tokenizeLine ='))

  const jsonSource = readFileSync(
    fileURLToPath(new URL('../src/components/content/jsonPathHighlight.ts', import.meta.url)),
    'utf8',
  )
  assert.ok(!jsonSource.includes("from './CodeBlock.vue'"))

  const indexSource = readFileSync(
    fileURLToPath(new URL('../src/index.ts', import.meta.url)),
    'utf8',
  )
  assert.ok(indexSource.includes("export type { CodeHighlightRange } from './components/content/CodeBlock.vue'"))
})
