export interface LogicalRect {
  top: number
  left: number
  width: number
  height: number
  right: number
  bottom: number
  overflowPx: { top: number; left: number; right: number; bottom: number }
  overflows: boolean
}

export interface ClientRectLike {
  top: number
  left: number
  width: number
  height: number
  right: number
  bottom: number
}

const round2 = (value: number) => Math.round(value * 100) / 100

export function toLogicalRect(rect: ClientRectLike, canvasRect: ClientRectLike, designWidth = 1920, designHeight = 1080, tolerancePx = 2): LogicalRect | null {
  const scale = canvasRect.width / designWidth
  if (!Number.isFinite(scale) || scale <= 0 || !canvasRect.width || !canvasRect.height) return null
  const left = (rect.left - canvasRect.left) / scale
  const top = (rect.top - canvasRect.top) / scale
  const right = (rect.right - canvasRect.left) / scale
  const bottom = (rect.bottom - canvasRect.top) / scale
  const overflowLeft = Math.max(0, -left)
  const overflowTop = Math.max(0, -top)
  const overflowRight = Math.max(0, right - designWidth)
  const overflowBottom = Math.max(0, bottom - designHeight)
  return {
    top: round2(top),
    left: round2(left),
    width: round2(rect.width / scale),
    height: round2(rect.height / scale),
    right: round2(right),
    bottom: round2(bottom),
    overflowPx: {
      top: round2(overflowTop),
      left: round2(overflowLeft),
      right: round2(overflowRight),
      bottom: round2(overflowBottom),
    },
    overflows: Math.max(overflowLeft, overflowTop, overflowRight, overflowBottom) * scale > tolerancePx,
  }
}

export function measureDomOverflowInBrowser(options: { excludeSelectors: string[] }) {
  const canvas = document.querySelector('[data-slidecraft-canvas]') as HTMLElement | null
  if (!canvas) return []
  const cRect = canvas.getBoundingClientRect()
  const scale = cRect.width / 1920
  if (scale <= 0) return []

  const candidates = Array.from(canvas.querySelectorAll('img, button, a, p, h1, h2, h3, h4, li, blockquote, pre, table, figure'))
  const entries = candidates.map((el) => {
    if (el.closest('[data-qa-allow-overflow]') || el.hasAttribute('data-qa-allow-overflow')) return null
    if (options.excludeSelectors.some((sel) => {
      try { return el.matches(sel) } catch { return false }
    })) return null
    const htmlEl = el as HTMLElement
    const style = window.getComputedStyle(htmlEl)
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return null
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return null
    const left = (r.left - cRect.left) / scale
    const top = (r.top - cRect.top) / scale
    const right = (r.right - cRect.left) / scale
    const bottom = (r.bottom - cRect.top) / scale
    const overflow = {
      top: Math.max(0, -top),
      left: Math.max(0, -left),
      right: Math.max(0, right - 1920),
      bottom: Math.max(0, bottom - 1080),
    }
    const isOut = Math.max(overflow.top, overflow.left, overflow.right, overflow.bottom) * scale > 2
    return { el, isOut, rect: { top, left, width: r.width / scale, height: r.height / scale, right, bottom }, overflow }
  }).filter(Boolean) as Array<{ el: Element; isOut: boolean; rect: Record<string, number>; overflow: Record<string, number> }>

  const outSet = new Set(entries.filter((e) => e.isOut).map((e) => e.el))
  const results: Array<{ selector: string; tag: string; text: string; logicalRect: Record<string, number>; overflowPx: Record<string, number> }> = []
  for (const entry of entries) {
    if (!entry.isOut) continue
    let parent = entry.el.parentElement
    let coveredByOuter = false
    while (parent && parent !== canvas) {
      if (outSet.has(parent)) {
        coveredByOuter = true
        break
      }
      parent = parent.parentElement
    }
    if (coveredByOuter) continue
    const cls = typeof entry.el.className === 'string' && entry.el.className
      ? '.' + entry.el.className.trim().split(/\s+/).slice(0, 2).join('.')
      : ''
    const round = (n: number) => Math.round(n * 100) / 100
    results.push({
      selector: `${entry.el.tagName.toLowerCase()}${cls}`,
      tag: entry.el.tagName.toLowerCase(),
      text: (entry.el.textContent || '').trim().slice(0, 80),
      logicalRect: Object.fromEntries(Object.entries(entry.rect).map(([k, v]) => [k, round(v)])),
      overflowPx: Object.fromEntries(Object.entries(entry.overflow).map(([k, v]) => [k, round(v)])),
    })
  }
  return results
}
