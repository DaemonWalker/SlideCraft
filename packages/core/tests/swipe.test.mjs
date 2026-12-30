import test from 'node:test'
import assert from 'node:assert/strict'
import { createSwipeState, reduceSwipe } from '../src/core/swipe.ts'

const pt = (identifier, clientX, clientY = 0) => ({ identifier, clientX, clientY })
const touchEvent = (type, touches, changedTouches = []) => ({ type, touches, changedTouches })

test('single-finger horizontal swipes navigate left to next and right to previous', () => {
  const start = reduceSwipe(createSwipeState(), touchEvent('touchstart', [pt(1, 200, 100)]))
  assert.deepEqual(start.state, { identifier: 1, x: 200, y: 100 })
  assert.equal(start.action, null)

  const left = reduceSwipe(start.state, touchEvent('touchend', [], [pt(1, 100, 110)]))
  assert.equal(left.action, 'next')
  assert.equal(left.state, null)

  const right = reduceSwipe(start.state, touchEvent('touchend', [], [pt(1, 300, 90)]))
  assert.equal(right.action, 'previous')
  assert.equal(right.state, null)
})

test('thresholds require abs(deltaX) > 60 and abs(deltaX) > abs(deltaY) * 1.3', () => {
  const state = { identifier: 1, x: 100, y: 100 }
  const swipe = (dx, dy) => reduceSwipe(state, touchEvent('touchend', [], [pt(1, 100 + dx, 100 + dy)])).action

  assert.equal(swipe(60, 0), null)
  assert.equal(swipe(-60, 0), null)
  assert.equal(swipe(61, 47), null)
  assert.equal(swipe(61, 46), 'previous')
  assert.equal(swipe(-61, -46), 'next')
  assert.equal(swipe(78, 60), null)
  assert.equal(swipe(78, -60), null)
  assert.equal(swipe(79, 60), 'previous')
  assert.equal(swipe(100, 80), null)
  assert.equal(swipe(0, -200), null)
})

test('multi-finger touchstart and mid-gesture second finger clear swipe state', () => {
  const multiStart = reduceSwipe(createSwipeState(), touchEvent('touchstart', [pt(1, 0, 0), pt(2, 50, 0)]))
  assert.equal(multiStart.state, null)
  assert.equal(multiStart.action, null)

  const single = reduceSwipe(null, touchEvent('touchstart', [pt(1, 200, 0)]))
  const secondFinger = reduceSwipe(single.state, touchEvent('touchstart', [pt(1, 200, 0), pt(2, 300, 0)]))
  assert.equal(secondFinger.state, null)
  const end = reduceSwipe(secondFinger.state, touchEvent('touchend', [], [pt(1, 50, 0)]))
  assert.equal(end.action, null)
})

test('touchend with remaining touches does not navigate', () => {
  const state = { identifier: 1, x: 200, y: 0 }
  const result = reduceSwipe(state, touchEvent('touchend', [pt(2, 150, 0)], [pt(1, 50, 0)]))
  assert.equal(result.action, null)
  assert.equal(result.state, null)
})

test('changedTouches are matched by identifier even out of order or incomplete', () => {
  const state = { identifier: 2, x: 300, y: 10 }
  const outOfOrder = reduceSwipe(
    state,
    touchEvent('touchend', [], [pt(1, 999, 999), pt(2, 100, 20)]),
  )
  assert.equal(outOfOrder.action, 'next')
  assert.equal(outOfOrder.state, null)

  const missing = reduceSwipe(state, touchEvent('touchend', [], [pt(1, 0, 0)]))
  assert.equal(missing.action, null)
  assert.equal(missing.state, null)

  const noStart = reduceSwipe(null, touchEvent('touchend', [], [pt(2, 0, 0)]))
  assert.equal(noStart.action, null)
})

test('touchcancel clears state without navigation', () => {
  const started = reduceSwipe(null, touchEvent('touchstart', [pt(1, 200, 0)]))
  const cancelled = reduceSwipe(started.state, touchEvent('touchcancel', [pt(1, 190, 0)], [pt(1, 50, 0)]))
  assert.equal(cancelled.state, null)
  assert.equal(cancelled.action, null)
  const afterCancel = reduceSwipe(cancelled.state, touchEvent('touchend', [], [pt(1, 0, 0)]))
  assert.equal(afterCancel.action, null)
})
