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

export function measureDataOverflowInBrowser(arg: { maxOffenders?: number } = { maxOffenders: 10 }): {
  count: number
  items: Array<{
    hostSelector: string
    scrollWidth: number
    clientWidth: number
    scrollHeight: number
    clientHeight: number
    offenders: Array<{
      selector: string
      tag: string
      text: string
      overflowPx: { left: number; right: number; top: number; bottom: number }
    }>
  }>
} {
  const round = (n: number) => Math.round(n * 100) / 100
  const buildSelector = (target: Element, boundary: Element | null): string => {
    const parts: string[] = []
    let node: Element | null = target
    while (node && node !== boundary && parts.length < 5) {
      const tag = node.tagName.toLowerCase()
      const cls = typeof (node as HTMLElement).className === 'string'
        ? (node as HTMLElement).className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
        : ''
      let part = tag + (cls ? '.' + cls : '')
      const parent = node.parentElement
      if (parent && parent.children) {
        const sameTag = Array.from(parent.children).filter((child) => child.tagName === node!.tagName)
        if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(node) + 1})`
      }
      parts.unshift(part)
      node = node.parentElement
    }
    return parts.join(' > ')
  }

  const maxOffenders = Number.isFinite(arg?.maxOffenders) && (arg?.maxOffenders ?? 0) > 0
    ? Math.floor(Number(arg?.maxOffenders))
    : 10
  const hosts = Array.from(document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]'))
  const items: Array<{
    hostSelector: string
    scrollWidth: number
    clientWidth: number
    scrollHeight: number
    clientHeight: number
    offenders: Array<{
      selector: string
      tag: string
      text: string
      overflowPx: { left: number; right: number; top: number; bottom: number }
    }>
  }> = []

  for (const host of hosts) {
    const hostRect = host.getBoundingClientRect()
    const canvas = typeof host.closest === 'function' ? host.closest('[data-slidecraft-canvas]') : null
    const canvasWidth = canvas ? canvas.getBoundingClientRect().width : 0
    const canvasOffsetWidth = canvas ? (canvas as HTMLElement).offsetWidth : 0
    const rawScale = canvasWidth > 0 && canvasOffsetWidth > 0 ? canvasWidth / canvasOffsetWidth : canvasWidth > 0 ? canvasWidth / 1920 : 1
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1
    const clientWidthPx = host.clientWidth > 0 ? host.clientWidth * scale : hostRect.width
    const clientHeightPx = host.clientHeight > 0 ? host.clientHeight * scale : hostRect.height

    const candidates: Array<{
      el: Element
      overflowPx: { left: number; right: number; top: number; bottom: number }
      score: number
    }> = []
    for (const el of Array.from(host.querySelectorAll('*'))) {
      if (el === host) continue
      let style: { display?: string; visibility?: string; opacity?: string } | null = null
      try {
        style = window.getComputedStyle(el)
      } catch {
        style = null
      }
      if (style && (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0)) continue
      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) continue
      const overflowLeftPx = Math.max(0, hostRect.left - r.left)
      const overflowTopPx = Math.max(0, hostRect.top - r.top)
      const overflowRightPx = Math.max(0, r.right - hostRect.right, r.right - hostRect.left - clientWidthPx)
      const overflowBottomPx = Math.max(0, r.bottom - hostRect.bottom, r.bottom - hostRect.top - clientHeightPx)
      if (Math.max(overflowLeftPx, overflowRightPx, overflowTopPx, overflowBottomPx) <= 2 * scale) continue
      candidates.push({
        el,
        overflowPx: {
          left: round(overflowLeftPx / scale),
          right: round(overflowRightPx / scale),
          top: round(overflowTopPx / scale),
          bottom: round(overflowBottomPx / scale),
        },
        score: (overflowLeftPx + overflowRightPx + overflowTopPx + overflowBottomPx) / scale,
      })
    }
    candidates.sort((a, b) => b.score - a.score)
    items.push({
      hostSelector: buildSelector(host, canvas),
      scrollWidth: host.scrollWidth,
      clientWidth: host.clientWidth,
      scrollHeight: host.scrollHeight,
      clientHeight: host.clientHeight,
      offenders: candidates.slice(0, maxOffenders).map((item) => ({
        selector: buildSelector(item.el, host),
        tag: item.el.tagName.toLowerCase(),
        text: (item.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        overflowPx: item.overflowPx,
      })),
    })
  }

  return { count: hosts.length, items }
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
