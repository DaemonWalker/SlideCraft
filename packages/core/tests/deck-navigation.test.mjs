import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clampSlideIndex,
  computeProgress,
  formatSlideHash,
  parseSlideHash,
} from '../src/core/deckNavigation.ts'

test('clampSlideIndex handles empty decks, non-finite inputs and bounds', () => {
  assert.equal(clampSlideIndex(3, 0), 0)
  assert.equal(clampSlideIndex(3, -2), 0)
  assert.equal(clampSlideIndex(Number.NaN, 10), 0)
  assert.equal(clampSlideIndex(Number.POSITIVE_INFINITY, 10), 0)
  assert.equal(clampSlideIndex(Number.NEGATIVE_INFINITY, 10), 0)
  assert.equal(clampSlideIndex(0, Number.NaN), 0)
  assert.equal(clampSlideIndex(-5, 10), 0)
  assert.equal(clampSlideIndex(999999, 5), 4)
  assert.equal(clampSlideIndex(2.4, 10), 2)
  assert.equal(clampSlideIndex(2.6, 10), 3)
  assert.equal(clampSlideIndex(0, 1), 0)
})

test('parseSlideHash parses 1-based hashes with clamping and rejects invalid hashes', () => {
  assert.equal(parseSlideHash('#/1', 10), 0)
  assert.equal(parseSlideHash('#/12', 20), 11)
  assert.equal(parseSlideHash('#/0', 10), 0)
  assert.equal(parseSlideHash('#/999999', 5), 4)
  assert.equal(parseSlideHash('#/12', 0), 0)
  assert.equal(parseSlideHash('#/abc', 10), null)
  assert.equal(parseSlideHash('#/-3', 10), null)
  assert.equal(parseSlideHash('#/1.5', 10), null)
  assert.equal(parseSlideHash('#/', 10), null)
  assert.equal(parseSlideHash('#12', 10), null)
  assert.equal(parseSlideHash('', 10), null)
  assert.equal(parseSlideHash('#/12/extra', 10), null)
})

test('formatSlideHash formats 1-based slide hashes', () => {
  assert.equal(formatSlideHash(0), '#/1')
  assert.equal(formatSlideHash(11), '#/12')
})

test('computeProgress matches existing percentage and never yields NaN or Infinity', () => {
  assert.equal(computeProgress(0, 10), 10)
  assert.equal(computeProgress(4, 10), 50)
  assert.equal(computeProgress(4, 5), 100)
  assert.equal(computeProgress(0, 1), 100)
  assert.equal(computeProgress(0, 0), 0)
  assert.equal(computeProgress(2, -1), 0)
  assert.equal(computeProgress(Number.NaN, 5), 0)
  assert.equal(computeProgress(1, Number.NaN), 0)
  assert.equal(computeProgress(Number.POSITIVE_INFINITY, 5), 0)
})
