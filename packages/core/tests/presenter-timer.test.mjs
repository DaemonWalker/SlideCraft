import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advanceSlideTimer,
  currentSlideElapsed,
  formatDuration,
} from '../src/core/presenterTimer.ts'

test('formatDuration formats mm:ss and hh:mm:ss with negative clamping', () => {
  assert.equal(formatDuration(0), '00:00')
  assert.equal(formatDuration(999), '00:00')
  assert.equal(formatDuration(1000), '00:01')
  assert.equal(formatDuration(59_000), '00:59')
  assert.equal(formatDuration(60_000), '01:00')
  assert.equal(formatDuration(65_000), '01:05')
  assert.equal(formatDuration(3_599_000), '59:59')
  assert.equal(formatDuration(3_600_000), '01:00:00')
  assert.equal(formatDuration(3_661_000), '01:01:01')
  assert.equal(formatDuration(36_061_000), '10:01:01')
  assert.equal(formatDuration(-5_000), '00:00')
  assert.equal(formatDuration(Number.NaN), '00:00')
})

test('advanceSlideTimer accumulates per slide id across A -> B -> A transitions immutably', () => {
  const initial = {}
  const step1 = advanceSlideTimer(initial, undefined, 'A', 0, 0)
  assert.deepEqual(step1, { A: 0 })
  assert.deepEqual(initial, {})

  const step2 = advanceSlideTimer(step1, 'A', 'B', 0, 10_000)
  assert.deepEqual(step2, { A: 10_000, B: 0 })
  assert.deepEqual(step1, { A: 0 })

  const step3 = advanceSlideTimer(step2, 'B', 'A', 10_000, 25_000)
  assert.deepEqual(step3, { A: 10_000, B: 15_000 })
  assert.equal(currentSlideElapsed(step3, 'A', 25_000, 35_000), 20_000)
  assert.equal(formatDuration(currentSlideElapsed(step3, 'A', 25_000, 35_000)), '00:20')
})

test('advanceSlideTimer clamps clock rollback to zero delta', () => {
  const existing = { A: 4_000 }
  const next = advanceSlideTimer(existing, 'A', 'B', 10_000, 4_000)
  assert.deepEqual(next, { A: 4_000, B: 0 })
  assert.equal(currentSlideElapsed(next, 'B', 10_000, 2_000), 0)
  assert.equal(currentSlideElapsed({}, 'new-slide', 0, 3_000), 3_000)
})
