import test from 'node:test'
import assert from 'node:assert/strict'
import { computeContentHeight, resolveAutoDensity } from '../src/core/slideMeasurement.ts'

test('resolveAutoDensity passes through explicit non-auto density values', () => {
  for (const density of ['low', 'regular', 'full']) {
    assert.equal(resolveAutoDensity({
      heights: [10],
      rowGap: 0,
      availableHeight: 1000,
      contentAlign: 'center',
      density,
    }), density)
    assert.equal(resolveAutoDensity({
      heights: [5000],
      rowGap: 100,
      availableHeight: 0,
      contentAlign: 'start',
      density,
    }), density)
  }
})

test('resolveAutoDensity forces regular for contentAlign start in auto mode', () => {
  assert.equal(resolveAutoDensity({
    heights: [100, 50],
    rowGap: 10,
    availableHeight: 1000,
    contentAlign: 'start',
    density: 'auto',
  }), 'regular')
})

test('computeContentHeight includes rowGap per gap, not after last child', () => {
  assert.equal(computeContentHeight([100, 200, 300], 50), 700)
  assert.equal(computeContentHeight([100], 50), 100)
  assert.equal(computeContentHeight([], 50), 0)
  assert.equal(computeContentHeight([100, 100], Number.NaN), 200)

  const base = { rowGap: 200, availableHeight: 1000, contentAlign: 'center', density: 'auto' }
  assert.equal(resolveAutoDensity({ ...base, heights: [200, 200] }), 'low')
  assert.equal(resolveAutoDensity({ ...base, rowGap: 400, heights: [200, 200] }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, rowGap: 100, heights: [200, 200, 200] }), 'regular')
})

test('resolveAutoDensity keeps exact 0.78 boundary inclusive', () => {
  const base = { rowGap: 0, availableHeight: 1000, contentAlign: 'center', density: 'auto' }
  assert.equal(resolveAutoDensity({ ...base, heights: [780] }), 'low')
  assert.equal(resolveAutoDensity({ ...base, heights: [781] }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, heights: [380, 400], rowGap: 0 }), 'low')
})

test('resolveAutoDensity never produces NaN for empty or degenerate geometry', () => {
  const base = { rowGap: 0, contentAlign: 'center', density: 'auto' }
  assert.equal(resolveAutoDensity({ ...base, heights: [], availableHeight: 1000 }), 'low')
  assert.equal(resolveAutoDensity({ ...base, heights: [], availableHeight: 0 }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, heights: [500], availableHeight: 0 }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, heights: [500], availableHeight: -20 }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, heights: [500], availableHeight: Number.NaN }), 'regular')
  assert.equal(resolveAutoDensity({ ...base, heights: [Number.NaN, 10], availableHeight: 1000 }), 'low')
})
