export interface WrappedTextResult {
  lines: string[]
  truncated: boolean
}

const isCjk = (char: string): boolean => (char.codePointAt(0) ?? 0) >= 0x2e80

const charWidthEm = (char: string): number => {
  if (isCjk(char)) return 1
  if (/\s/.test(char)) return 0.3
  if (/[ilIjt.,:;'!|()\[\]\-\/]/.test(char)) return 0.34
  if (/[mwMW@%]/.test(char)) return 0.88
  if (/[A-Z]/.test(char)) return 0.66
  return 0.52
}

export const estimateTextWidthEm = (text: string): number => {
  let width = 0
  for (const char of text) width += charWidthEm(char)
  return width
}

const fitWithEllipsis = (text: string, maxWidthEm: number): string => {
  const ellipsisWidth = charWidthEm('…')
  let width = 0
  let result = ''
  for (const char of text) {
    const nextWidth = charWidthEm(char)
    if (width + nextWidth + ellipsisWidth > maxWidthEm) break
    width += nextWidth
    result += char
  }
  return `${result.trimEnd()}…`
}

const tokenize = (text: string): string[] => text.match(/[A-Za-z0-9_][A-Za-z0-9_.-]*|\s+|./gu) ?? []

const splitOversizedToken = (token: string, maxWidthEm: number): string[] => {
  const parts: string[] = []
  let current = ''
  let width = 0
  for (const char of token) {
    const w = charWidthEm(char)
    if (current && width + w > maxWidthEm) {
      parts.push(current)
      current = ''
      width = 0
    }
    current += char
    width += w
  }
  if (current) parts.push(current)
  return parts
}

export const wrapNodeText = (text: string, fontSize: number, maxWidthPx: number, maxLines: number, wrap: boolean): WrappedTextResult => {
  const value = text ?? ''
  if (!wrap || !value) return { lines: value ? [value] : [], truncated: false }

  const maxWidthEm = Math.max(1, maxWidthPx / fontSize)
  const tokens: string[] = []
  for (const token of tokenize(value)) {
    if (estimateTextWidthEm(token) > maxWidthEm) tokens.push(...splitOversizedToken(token, maxWidthEm))
    else tokens.push(token)
  }

  const lines: string[] = []
  let current = ''
  let currentWidth = 0
  let index = 0

  while (index < tokens.length) {
    const token = tokens[index]
    const width = estimateTextWidthEm(token)
    if (token.trim() === '') {
      if (current && currentWidth + width <= maxWidthEm) {
        current += ' '
        currentWidth += width
      }
      index += 1
      continue
    }
    if (current && currentWidth + width > maxWidthEm) {
      if (lines.length + 1 >= maxLines) {
        const remaining = `${current}${tokens.slice(index).join('')}`
        lines.push(fitWithEllipsis(remaining, maxWidthEm))
        return { lines: lines.slice(0, maxLines), truncated: true }
      }
      lines.push(current.trimEnd())
      current = ''
      currentWidth = 0
      continue
    }
    current += token
    currentWidth += width
    index += 1
  }

  if (current.trim() || !lines.length) lines.push(current.trimEnd())
  return { lines: lines.slice(0, maxLines), truncated: false }
}
