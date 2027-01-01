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

export function measureTextClippedInBrowser(options: { excludeSelectors: string[]; maxItems?: number }): Array<{
  selector: string
  tag: string
  text: string
  direction: 'vertical' | 'horizontal' | 'both'
  scrollHeight: number
  clientHeight: number
  scrollWidth: number
  clientWidth: number
  verticalOverflowPx: number
  horizontalOverflowPx: number
  lineClamp: string
}> {
  const canvas = document.querySelector('[data-slidecraft-canvas]') as HTMLElement | null
  if (!canvas) return []
  const excludeSelectors = Array.isArray(options?.excludeSelectors) ? options.excludeSelectors : []
  const maxItems = options?.maxItems && options.maxItems > 0 ? Math.floor(options.maxItems) : 20

  const matchesAny = (el: Element): boolean => excludeSelectors.some((sel) => {
    try { return el.matches(sel) } catch { return false }
  })

  const isVisibleInTree = (el: Element): boolean => {
    let node: Element | null = el
    while (node) {
      if (node.getAttribute('aria-hidden') === 'true') return false
      let style: CSSStyleDeclaration
      try { style = window.getComputedStyle(node) } catch { return false }
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
      if (node === canvas) break
      node = node.parentElement
    }
    return true
  }

  const findVisibleText = (root: Element): string => {
    let out = ''
    const visit = (node: Node) => {
      if (out.length >= 120) return
      if (node.nodeType === Node.TEXT_NODE) {
        const piece = (node.textContent || '').replace(/\s+/g, ' ').trim()
        if (piece) out = out ? `${out} ${piece}` : piece
        return
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return
      const child = node as Element
      const tag = child.tagName.toLowerCase()
      if (tag === 'script' || tag === 'style' || tag === 'template') return
      if (child.getAttribute('aria-hidden') === 'true') return
      if (!isVisibleInTree(child)) return
      for (const sub of Array.from(child.childNodes)) {
        visit(sub)
        if (out.length >= 120) break
      }
    }
    visit(root)
    return out.slice(0, 120).trim()
  }

  const buildSelector = (target: Element): string => {
    const parts: string[] = []
    let node: Element | null = target
    while (node && node !== canvas && parts.length < 4) {
      const tag = node.tagName.toLowerCase()
      const cls = typeof (node as HTMLElement).className === 'string'
        ? (node as HTMLElement).className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
        : ''
      parts.unshift(tag + (cls ? '.' + cls : ''))
      node = node.parentElement
    }
    return parts.join(' > ')
  }

  const results: Array<{
    selector: string
    tag: string
    text: string
    direction: 'vertical' | 'horizontal' | 'both'
    scrollHeight: number
    clientHeight: number
    scrollWidth: number
    clientWidth: number
    verticalOverflowPx: number
    horizontalOverflowPx: number
    lineClamp: string
  }> = []

  const elements = Array.from(canvas.querySelectorAll('*'))
  for (const el of elements) {
    if (results.length >= maxItems) break
    if (el === canvas || el.hasAttribute('data-slide-id') || el.hasAttribute('data-slidecraft-canvas')) continue
    if (el.closest('[data-qa-allow-overflow]') || el.closest('[data-qa-ignore]')) continue
    if (matchesAny(el)) continue

    const htmlEl = el as HTMLElement
    const clientHeight = htmlEl.clientHeight
    const clientWidth = htmlEl.clientWidth
    if (clientHeight <= 0 || clientWidth <= 0) continue

    let style: CSSStyleDeclaration
    try { style = window.getComputedStyle(el) } catch { continue }
    const overflowYHidden = style.overflowY === 'hidden'
    const overflowXHidden = style.overflowX === 'hidden'
    const lineClamp = style.getPropertyValue('-webkit-line-clamp') || style.webkitLineClamp || 'none'
    const lineClampActive = Boolean(lineClamp && lineClamp !== 'none' && lineClamp !== 'auto' && Number(lineClamp) !== 0)
    if (!overflowYHidden && !overflowXHidden && !lineClampActive) continue

    const verticalDelta = el.scrollHeight - clientHeight
    const horizontalDelta = el.scrollWidth - clientWidth
    const verticalHit = (overflowYHidden || lineClampActive) && verticalDelta > 2
    const horizontalHit = overflowXHidden && horizontalDelta > 2
    if (!verticalHit && !horizontalHit) continue

    const cls = typeof htmlEl.className === 'string' ? htmlEl.className : ''
    if (cls.includes('sr-only')) continue
    const rect = el.getBoundingClientRect()
    if (rect.width <= 2 && rect.height <= 2) continue
    if (!isVisibleInTree(el)) continue

    const visibleText = findVisibleText(el)
    if (!visibleText) continue

    results.push({
      selector: buildSelector(el),
      tag: el.tagName.toLowerCase(),
      text: visibleText,
      direction: verticalHit && horizontalHit ? 'both' : (verticalHit ? 'vertical' : 'horizontal'),
      scrollHeight: el.scrollHeight,
      clientHeight,
      scrollWidth: el.scrollWidth,
      clientWidth,
      verticalOverflowPx: verticalHit ? verticalDelta : 0,
      horizontalOverflowPx: horizontalHit ? horizontalDelta : 0,
      lineClamp: lineClampActive ? lineClamp : '',
    })
  }
  return results
}

export function measureSvgTextOverlapInBrowser(options: { excludeSelectors: string[]; threshold?: number; maxItems?: number }): Array<{
  textA: string
  textB: string
  selectorA: string
  selectorB: string
  overlapRatio: number
  rectA: { left: number; top: number; width: number; height: number }
  rectB: { left: number; top: number; width: number; height: number }
}> {
  const canvas = document.querySelector('[data-slidecraft-canvas]') as HTMLElement | null
  if (!canvas) return []
  const cRect = canvas.getBoundingClientRect()
  const scale = cRect.width > 0 ? cRect.width / 1920 : 1
  const excludeSelectors = Array.isArray(options?.excludeSelectors) ? options.excludeSelectors : []
  const threshold = typeof options?.threshold === 'number' && Number.isFinite(options.threshold)
    ? options.threshold
    : 0.15
  const maxItems = options?.maxItems && options.maxItems > 0 ? Math.floor(options.maxItems) : 20

  const isVisible = (el: Element): boolean => {
    let node: Element | null = el
    while (node) {
      const style = window.getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false
      if (node === canvas) break
      node = node.parentElement
    }
    return true
  }

  const clsSelector = (el: Element): string => {
    const cls = typeof el.getAttribute === 'function' ? (el.getAttribute('class') || '') : ''
    const clean = cls.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
    return el.tagName.toLowerCase() + (clean ? '.' + clean : '')
  }

  const round2 = (n: number) => Math.round(n * 100) / 100
  const round3 = (n: number) => Math.round(n * 1000) / 1000

  const entries: Array<{
    el: Element
    text: string
    selector: string
    rect: { left: number; top: number; width: number; height: number }
    area: number
  }> = []

  for (const el of Array.from(canvas.querySelectorAll('text'))) {
    if (el.closest('[data-qa-ignore]') || el.closest('[data-qa-allow-overflow]') || el.closest('[aria-hidden="true"]')) continue
    if (excludeSelectors.some((sel) => { try { return el.matches(sel) } catch { return false } })) continue
    if (!isVisible(el)) continue
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim()
    if (!text) continue

    let box: { x: number; y: number; width: number; height: number }
    try {
      const bbox = (el as SVGGraphicsElement).getBBox()
      if (!bbox || !(bbox.width > 0) || !(bbox.height > 0)) continue
      box = { x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height }
    } catch {
      continue
    }

    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    let maxX = Number.NEGATIVE_INFINITY
    let maxY = Number.NEGATIVE_INFINITY
    const ctm = (el as SVGGraphicsElement).getScreenCTM()
    if (ctm && typeof DOMPoint !== 'undefined') {
      for (const [px, py] of [
        [box.x, box.y],
        [box.x + box.width, box.y],
        [box.x, box.y + box.height],
        [box.x + box.width, box.y + box.height],
      ]) {
        const pt = new DOMPoint(px, py).matrixTransform(ctm)
        minX = Math.min(minX, pt.x)
        minY = Math.min(minY, pt.y)
        maxX = Math.max(maxX, pt.x)
        maxY = Math.max(maxY, pt.y)
      }
    } else {
      const r = el.getBoundingClientRect()
      minX = r.left
      minY = r.top
      maxX = r.right
      maxY = r.bottom
    }
    const left = (minX - cRect.left) / scale
    const top = (minY - cRect.top) / scale
    const width = (maxX - minX) / scale
    const height = (maxY - minY) / scale
    if (!(width > 0 && height > 0)) continue
    entries.push({
      el,
      text: text.slice(0, 60),
      selector: clsSelector(el),
      rect: { left: round2(left), top: round2(top), width: round2(width), height: round2(height) },
      area: width * height,
    })
  }

  const results: Array<{
    textA: string
    textB: string
    selectorA: string
    selectorB: string
    overlapRatio: number
    rectA: { left: number; top: number; width: number; height: number }
    rectB: { left: number; top: number; width: number; height: number }
  }> = []

  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      if (results.length >= maxItems) return results
      const a = entries[i].rect
      const b = entries[j].rect
      const w = Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
      const h = Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top))
      if (w <= 0 || h <= 0) continue
      const smallerArea = Math.min(entries[i].area, entries[j].area)
      if (!(smallerArea > 0)) continue
      const ratio = (w * h) / smallerArea
      if (ratio <= threshold) continue
      results.push({
        textA: entries[i].text,
        textB: entries[j].text,
        selectorA: entries[i].selector,
        selectorB: entries[j].selector,
        overlapRatio: round3(ratio),
        rectA: entries[i].rect,
        rectB: entries[j].rect,
      })
    }
  }
  return results
}
