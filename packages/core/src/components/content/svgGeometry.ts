export interface BoxRect {
  x: number
  y: number
  width: number
  height: number
}

export function boundaryPoint(box: BoxRect, target: { x: number; y: number }): { x: number; y: number } {
  const deltaX = target.x - box.x
  const deltaY = target.y - box.y
  const scaleX = deltaX === 0 ? Number.POSITIVE_INFINITY : box.width / 2 / Math.abs(deltaX)
  const scaleY = deltaY === 0 ? Number.POSITIVE_INFINITY : box.height / 2 / Math.abs(deltaY)
  const scale = Math.min(scaleX, scaleY)
  if (!Number.isFinite(scale)) return { x: box.x, y: box.y }
  return { x: box.x + deltaX * scale, y: box.y + deltaY * scale }
}
