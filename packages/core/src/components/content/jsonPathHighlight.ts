import { normalizeCode } from './codeHighlight.ts'
import type { CodeHighlightRange } from './codeHighlight.ts'

export type PathSegment = string | number

interface JsonNodeRange {
  start: number
  end: number
}

const serializePath = (segments: PathSegment[]) => JSON.stringify(segments)

export const parseHighlightPath = (path: string): PathSegment[] => {
  if (path === '') return []
  if (!path.trim()) throw new Error('Invalid highlight path')

  const segments: PathSegment[] = []
  let index = 0

  const skipSpaces = () => {
    while (index < path.length && /\s/.test(path[index])) index += 1
  }

  const parseBracket = () => {
    index += 1
    skipSpaces()
    const quote = path[index]
    if (quote === '"' || quote === "'") {
      index += 1
      let value = ''
      let closed = false
      while (index < path.length) {
        const character = path[index]
        if (character === '\\') {
          const next = path[index + 1]
          if (next === undefined) break
          value += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next
          index += 2
          continue
        }
        index += 1
        if (character === quote) {
          closed = true
          break
        }
        value += character
      }
      if (!closed) throw new Error('Unterminated quoted key')
      skipSpaces()
      if (path[index] !== ']') throw new Error('Expected closing bracket')
      index += 1
      segments.push(value)
      return
    }

    const start = index
    while (index < path.length && /\d/.test(path[index])) index += 1
    const digits = path.slice(start, index)
    skipSpaces()
    if (!digits || path[index] !== ']') throw new Error('Invalid array index')
    index += 1
    segments.push(Number(digits))
  }

  const parseBareKey = () => {
    const start = index
    while (index < path.length && path[index] !== '.' && path[index] !== '[' && path[index] !== ']') {
      if (path[index] === '"' || path[index] === "'") throw new Error('Unexpected quote in bare key')
      index += 1
    }
    const key = path.slice(start, index)
    if (!key.trim()) throw new Error('Empty path segment')
    segments.push(key)
  }

  while (index < path.length) {
    if (path[index] === '[') parseBracket()
    else parseBareKey()

    if (index >= path.length) break
    if (path[index] === '.') {
      index += 1
      if (index >= path.length) throw new Error('Trailing dot in highlight path')
      continue
    }
    if (path[index] !== '[') throw new Error('Unexpected character in highlight path')
  }

  return segments
}

class JsonRangeParser {
  private index = 0
  private readonly source: string
  private readonly nodes = new Map<string, JsonNodeRange>()

  constructor(source: string) {
    this.source = source
  }

  parse() {
    this.skipWhitespace()
    this.parseValue([])
    this.skipWhitespace()
    return this.nodes
  }

  private parseValue(path: PathSegment[]) {
    this.skipWhitespace()
    const start = this.index
    const character = this.source[this.index]
    if (character === '{') this.parseObject(path)
    else if (character === '[') this.parseArray(path)
    else if (character === '"') this.parseString()
    else if (character === '-' || /\d/.test(character)) this.parseNumber()
    else this.parseLiteral()
    this.nodes.set(serializePath(path), { start, end: this.index })
  }

  private parseObject(path: PathSegment[]) {
    this.index += 1
    this.skipWhitespace()
    if (this.source[this.index] === '}') {
      this.index += 1
      return
    }

    while (this.index < this.source.length) {
      this.skipWhitespace()
      const keyStart = this.index
      const key = this.parseString()
      this.skipWhitespace()
      if (this.source[this.index] !== ':') throw new Error('Invalid object property')
      this.index += 1
      const propertyPath = [...path, key]
      this.parseValue(propertyPath)
      this.nodes.set(serializePath(propertyPath), { start: keyStart, end: this.index })
      this.skipWhitespace()
      if (this.source[this.index] === ',') {
        this.index += 1
        continue
      }
      if (this.source[this.index] !== '}') throw new Error('Invalid object')
      this.index += 1
      return
    }
    throw new Error('Unterminated object')
  }

  private parseArray(path: PathSegment[]) {
    this.index += 1
    this.skipWhitespace()
    if (this.source[this.index] === ']') {
      this.index += 1
      return
    }

    let itemIndex = 0
    while (this.index < this.source.length) {
      this.parseValue([...path, itemIndex])
      itemIndex += 1
      this.skipWhitespace()
      if (this.source[this.index] === ',') {
        this.index += 1
        continue
      }
      if (this.source[this.index] !== ']') throw new Error('Invalid array')
      this.index += 1
      return
    }
    throw new Error('Unterminated array')
  }

  private parseString() {
    const start = this.index
    if (this.source[this.index] !== '"') throw new Error('Expected string')
    this.index += 1
    while (this.index < this.source.length) {
      const character = this.source[this.index]
      if (character === '\\') {
        this.index += 2
        continue
      }
      this.index += 1
      if (character === '"') return JSON.parse(this.source.slice(start, this.index)) as string
    }
    throw new Error('Unterminated string')
  }

  private parseNumber() {
    const match = this.source.slice(this.index).match(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/)
    if (!match) throw new Error('Invalid number')
    this.index += match[0].length
  }

  private parseLiteral() {
    const literal = ['true', 'false', 'null'].find((value) => this.source.startsWith(value, this.index))
    if (!literal) throw new Error('Invalid value')
    this.index += literal.length
  }

  private skipWhitespace() {
    while (/\s/.test(this.source[this.index] ?? '')) this.index += 1
  }
}

const findLine = (lineStarts: number[], offset: number) => {
  let low = 0
  let high = lineStarts.length - 1
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    if (lineStarts[middle] <= offset) low = middle + 1
    else high = middle - 1
  }
  return Math.max(0, high)
}

export const createJsonPathHighlightRanges = (code: string, paths: string[]): CodeHighlightRange[] => {
  const source = normalizeCode(code)
  if (!paths.length) return []

  let nodes: Map<string, JsonNodeRange>
  try {
    JSON.parse(source)
    nodes = new JsonRangeParser(source).parse()
  } catch {
    return []
  }

  const lineStarts = [0]
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === '\n') lineStarts.push(index + 1)
  }

  return paths.flatMap((path) => {
    try {
      const node = nodes.get(serializePath(parseHighlightPath(path)))
      if (!node || node.end <= node.start) return []

      const firstLine = findLine(lineStarts, node.start)
      const lastLine = findLine(lineStarts, node.end - 1)
      const ranges: CodeHighlightRange[] = []
      for (let lineIndex = firstLine; lineIndex <= lastLine; lineIndex += 1) {
        const lineStart = lineStarts[lineIndex]
        const lineEnd = lineStarts[lineIndex + 1] === undefined
          ? source.length
          : lineStarts[lineIndex + 1] - 1
        const start = Math.max(node.start, lineStart)
        const end = Math.min(node.end, lineEnd)
        if (end > start) ranges.push({ line: lineIndex + 1, start: start - lineStart, end: end - lineStart })
      }
      return ranges
    } catch {
      return []
    }
  })
}
