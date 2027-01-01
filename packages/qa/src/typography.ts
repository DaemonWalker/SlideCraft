import type { Severity } from './types.ts'

export interface BlueprintTypographyProfile {
  allowedFontWeights: number[]
  minFontSize: number
  exceptions: string[]
  scopeSelector?: string
  severity: Severity
}

export const engineeringBlueprintTypographyProfile: BlueprintTypographyProfile = {
  allowedFontWeights: [400, 600, 700, 800],
  minFontSize: 20,
  exceptions: [
    '.slide__eyebrow',
    '.slide__duration',
    '.slide__footer',
    '.title-layout__eyebrow',
    '.tag-list',
    '.callout strong',
    '.metric__label',
    '.process-layout__number',
    '.bp-number',
    '.code-block__caption',
    '.code-diff__caption',
    '.code-diff__versions',
    '.terminal-block__header',
    '.terminal-block__exit',
    '.config-block__header',
    '.config-block__secret',
    '.request-response__caption',
    '.http-panel__label',
    '.http-panel__method',
    '.http-panel__duration',
    '.http-panel__section h3',
    '.attachment-download__meta',
    '.image-figure__caption',
    '.timeline__meta',
    '.example-flow__unified-heading',
    '.architecture-diagram figcaption',
    '.sequence-diagram figcaption',
    '.cycle-diagram__figure figcaption',
    '.cycle-diagram__truncation',
    '.sequence-diagram__message-label',
    '.sequence-diagram__participant-subtitle',
    '.architecture-diagram__edge-label',
    '.architecture-diagram__node-description',
    '.cycle-diagram__number',
    '.cycle-diagram__description',
    '.bp-svg-subtext',
    '[data-font-size-exception]',
  ],
  severity: 'error',
}

export interface TypographyUserConfig {
  enabled?: boolean
  preset?: 'engineering-blueprint'
  allowedFontWeights?: number[]
  minFontSize?: number
  exceptions?: string[]
  exceptionMinFontSize?: number
  scopeSelector?: string
  severity?: Severity
  excludeSlides?: string[]
}

export interface ResolvedTypographyOptions {
  enabled?: boolean
  scopeSelector: string
  allowedFontWeights: number[]
  minFontSize: number
  exceptions: string[]
  exceptionMinFontSize?: number
  severity: Severity
}

export function resolveTypographyOptions(
  config: TypographyUserConfig = {},
  overrides: { enabled?: boolean; preset?: 'engineering-blueprint' } = {},
): ResolvedTypographyOptions {
  const presetName = overrides.preset ?? config.preset
  const preset = presetName === 'engineering-blueprint' ? engineeringBlueprintTypographyProfile : undefined
  return {
    enabled: isTypographyEnabled(config, overrides.enabled),
    scopeSelector: config.scopeSelector ?? preset?.scopeSelector ?? '[data-slidecraft-canvas]',
    allowedFontWeights: config.allowedFontWeights ?? [...(preset?.allowedFontWeights ?? [400, 500, 600, 700, 800])],
    minFontSize: config.minFontSize ?? preset?.minFontSize ?? 20,
    exceptions: [...(preset?.exceptions ?? []), ...(config.exceptions ?? [])],
    exceptionMinFontSize: config.exceptionMinFontSize,
    severity: config.severity ?? preset?.severity ?? 'error',
  }
}

export function isTypographyEnabled(config: TypographyUserConfig | undefined, override?: boolean): boolean {
  if (override !== undefined) return override
  return config?.enabled === true
}

export function shouldSkipTypographySlide(excludeSlides: string[] | undefined, pageId: string, pageIndex: number): boolean {
  return Boolean(excludeSlides?.some((s) => s === pageId || String(s) === String(pageIndex)))
}

export interface TypographyBrowserFinding {
  rule: 'typography-font-weight' | 'typography-font-size'
  selector: string
  text: string
  fontWeight: number
  fontSize: number
  expectedMinFontSize?: number
  expectedFontWeights?: number[]
}

export function collectTypographyFindingsInBrowser(options: ResolvedTypographyOptions): TypographyBrowserFinding[] {
  let root: Element | null = null
  try {
    root = document.querySelector(options.scopeSelector)
  } catch {
    throw new Error(`typography scopeSelector 语法无效：${options.scopeSelector}`)
  }
  if (!root) throw new Error(`typography scopeSelector 未匹配到元素：${options.scopeSelector}`)
  for (const sel of options.exceptions ?? []) {
    try {
      document.querySelector(sel)
    } catch {
      throw new Error(`typography exceptions 含无效选择器：${sel}`)
    }
  }

  const safeMatches = (el: Element, selector: string): boolean => {
    try {
      return el.matches(selector)
    } catch {
      return false
    }
  }

  const isHidden = (el: Element): boolean => {
    let node: Element | null = el
    while (node && node.nodeType === 1) {
      if (node.nodeType === 1 && (node as Element).hasAttribute('data-qa-ignore')) return true
      if (node.getAttribute('aria-hidden') === 'true') return true
      const style = window.getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return true
      const opacity = Number.parseFloat(style.opacity)
      if (Number.isFinite(opacity) && opacity < 0.05) return true
      node = node.parentElement
    }
    const rect = el.getBoundingClientRect()
    const rootStyle = window.getComputedStyle(el)
    if (rootStyle.position === 'absolute' && rect.width <= 2 && rect.height <= 2) return true
    if (rootStyle.clip && rootStyle.clip.startsWith('rect(0')) return true
    return rect.width <= 0 || rect.height <= 0 || el.getClientRects().length === 0
  }

  const buildSelector = (el: Element): string => {
    const parts: string[] = []
    let node: Element | null = el
    while (node && node !== root && parts.length < 5) {
      const tag = node.tagName.toLowerCase()
      const classNames = typeof (node as HTMLElement).className === 'string'
        ? (node as HTMLElement).className.trim().split(/\s+/).filter(Boolean).slice(0, 2)
        : []
      let part = tag + (classNames.length ? '.' + classNames.join('.') : '')
      const parent = node.parentElement
      if (parent) {
        const siblings = Array.from(parent.children).filter((child) => child.tagName === node!.tagName)
        if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(node) + 1})`
      }
      parts.unshift(part)
      node = node.parentElement
    }
    if (node === root) {
      const rootTag = root.tagName.toLowerCase()
      parts.unshift(rootTag === 'body' || rootTag === 'html' ? '' : rootTag)
    }
    return parts.filter(Boolean).join(' > ')
  }

  const candidates: Array<{ el: Element; directText: string; fullText: string }> = []
  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    const directText = Array.from(el.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    if (!directText) continue
    if (isHidden(el)) continue
    candidates.push({ el, directText, fullText: (el.textContent ?? '').replace(/\s+/g, ' ').trim() })
  }

  const exceptionSelectors = options.exceptions ?? []
  const results: TypographyBrowserFinding[] = []
  const reportedKeys = new Set<string>()

  for (const item of candidates) {
    const coveredBySameTextChild = candidates.some((other) => (
      other.el !== item.el
      && item.el.contains(other.el)
      && item.fullText.length > 0
      && other.fullText === item.fullText
    ))
    if (coveredBySameTextChild) continue

    const isException = exceptionSelectors.some((sel) => {
      try {
        return item.el.closest(sel) !== null || safeMatches(item.el, sel)
      } catch {
        return false
      }
    })

    const style = window.getComputedStyle(item.el)
    const fontWeight = Number.parseInt(style.fontWeight, 10)
    const fontSize = Math.round(Number.parseFloat(style.fontSize) * 100) / 100
    if (!Number.isFinite(fontSize) || fontSize <= 0) continue
    const weight = Number.isFinite(fontWeight) ? fontWeight : 400
    const selector = buildSelector(item.el)

    if (options.allowedFontWeights.length > 0 && !options.allowedFontWeights.includes(weight)) {
      const key = `${selector}|typography-font-weight`
      if (!reportedKeys.has(key)) {
        reportedKeys.add(key)
        results.push({
          rule: 'typography-font-weight',
          selector,
          text: item.directText.slice(0, 80),
          fontWeight: weight,
          fontSize,
          expectedFontWeights: options.allowedFontWeights,
        })
      }
    }

    const minAllowed = isException ? (options.exceptionMinFontSize ?? 0) : options.minFontSize
    if (minAllowed > 0 && fontSize < minAllowed - 0.01) {
      const key = `${selector}|typography-font-size`
      if (!reportedKeys.has(key)) {
        reportedKeys.add(key)
        results.push({
          rule: 'typography-font-size',
          selector,
          text: item.directText.slice(0, 80),
          fontWeight: weight,
          fontSize,
          expectedMinFontSize: minAllowed,
        })
      }
    }
  }

  return results
}
