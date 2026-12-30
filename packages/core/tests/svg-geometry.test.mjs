import test from 'node:test'
import assert from 'node:assert/strict'
import { boundaryPoint } from '../src/components/content/svgGeometry.ts'

const legacyBoundaryPoint = (box, target) => {
  const deltaX = target.x - box.x
  const deltaY = target.y - box.y
  const scaleX = deltaX === 0 ? Number.POSITIVE_INFINITY : box.width / 2 / Math.abs(deltaX)
  const scaleY = deltaY === 0 ? Number.POSITIVE_INFINITY : box.height / 2 / Math.abs(deltaY)
  const scale = Math.min(scaleX, scaleY)
  return { x: box.x + deltaX * scale, y: box.y + deltaY * scale }
}

test('boundaryPoint matches legacy formula for cardinal and diagonal targets', () => {
  const box = { x: 300, y: 200, width: 200, height: 100 }
  const targets = [
    { x: 0, y: 200 },
    { x: 800, y: 200 },
    { x: 300, y: -100 },
    { x: 300, y: 600 },
    { x: 600, y: 350 },
    { x: 0, y: 0 },
    { x: 600, y: 0 },
    { x: 0, y: 400 },
  ]
  const expected = [
    { x: 200, y: 200 },
    { x: 400, y: 200 },
    { x: 300, y: 150 },
    { x: 300, y: 250 },
    { x: 400, y: 250 },
    { x: 225, y: 150 },
    { x: 375, y: 150 },
    { x: 225, y: 250 },
  ]

  targets.forEach((target, index) => {
    assert.deepEqual(boundaryPoint(box, target), expected[index])
    assert.deepEqual(boundaryPoint(box, target), legacyBoundaryPoint(box, target))
  })
})

test('boundaryPoint supports boxes anchored by center as used by diagram nodes', () => {
  const node = { x: 250, y: 140, width: 190, height: 112 }
  assert.deepEqual(boundaryPoint(node, { x: 700, y: 140 }), { x: 345, y: 140 })
  assert.deepEqual(boundaryPoint(node, { x: 700, y: 500 }), legacyBoundaryPoint(node, { x: 700, y: 500 }))
})

test('boundaryPoint never returns NaN for zero-sized boxes or coincident targets', () => {
  const cases = [
    [{ x: 10, y: 20, width: 0, height: 100 }, { x: 110, y: 20 }],
    [{ x: 10, y: 20, width: 0, height: 100 }, { x: 110, y: 120 }],
    [{ x: 10, y: 20, width: 100, height: 0 }, { x: 10, y: 220 }],
    [{ x: 10, y: 20, width: 100, height: 0 }, { x: 210, y: 220 }],
    [{ x: 10, y: 20, width: 0, height: 0 }, { x: 110, y: 20 }],
    [{ x: 10, y: 20, width: 0, height: 0 }, { x: 10, y: 20 }],
    [{ x: 10, y: 20, width: 100, height: 80 }, { x: 10, y: 20 }],
  ]

  for (const [box, target] of cases) {
    const point = boundaryPoint(box, target)
    assert.ok(Number.isFinite(point.x), `point.x should be finite for ${JSON.stringify([box, target])}`)
    assert.ok(Number.isFinite(point.y), `point.y should be finite for ${JSON.stringify([box, target])}`)
  }

  assert.deepEqual(boundaryPoint({ x: 10, y: 20, width: 0, height: 0 }, { x: 110, y: 20 }), { x: 10, y: 20 })
  assert.deepEqual(boundaryPoint({ x: 10, y: 20, width: 100, height: 80 }, { x: 10, y: 20 }), { x: 10, y: 20 })
})
