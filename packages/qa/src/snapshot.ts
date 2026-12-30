import path from 'node:path'
import type { ViteDevServer } from 'vite'
import { createContentCheckServer, resolveDeckExport, validateDeckDefinition } from './content-check.ts'
import { allocateOsPort, getViteServerUrl } from './server.ts'

export const DEFAULT_SNAPSHOT_FILE = 'qa-snapshot.json'

export interface DeckSnapshotFile {
  version: 1
  createdAt: string
  entry: string
  deck: {
    id: string
    theme?: string
    defaultLocale: string
    locales?: string[]
  }
  slideIds: string[]
  components: Record<string, string>
  content: Record<string, Record<string, unknown>>
  messages: Record<string, unknown>
  allowChanges: string[]
}

export interface LoadedDeckForSnapshot {
  deck: Record<string, any>
  entry: string
  closeServer: () => Promise<void>
}

export async function loadDeckForSnapshot(options: {
  entry: string
  cwd: string
  onServer?: (server: ViteDevServer, port: number, closeServer: () => Promise<void>) => void
}): Promise<LoadedDeckForSnapshot> {
  const entry = path.resolve(options.cwd, options.entry)
  let server: ViteDevServer | undefined
  let closed = false
  let closingPromise: Promise<void> | null = null
  const closeServer = (): Promise<void> => {
    if (closed) return Promise.resolve()
    if (closingPromise) return closingPromise
    closingPromise = (async () => {
      if (server) await server.close()
      closed = true
    })().catch((error) => {
      closingPromise = null
      throw error
    })
    return closingPromise
  }
  try {
    server = await createContentCheckServer(options.cwd)
    const port = await allocateOsPort()
    options.onServer?.(server, port, closeServer)
    await server.listen(port)
    const listening = getViteServerUrl(server)
    options.onServer?.(server, listening.port, closeServer)
    const mod = await server.ssrLoadModule(entry)
    const deck = resolveDeckExport(mod as Record<string, unknown>)
    if (!deck) throw new Error(`课件入口未导出包含 slides 数组的 DeckDefinition：${entry}`)
    const contentIssues = validateDeckDefinition(deck, { file: entry, cwd: options.cwd })
    if (contentIssues.length) {
      const summary = contentIssues.slice(0, 5).map((i) => `${i.path} (${i.rule})`).join('; ')
      throw new Error(`课件内容结构不合法，拒绝生成/核对快照（共 ${contentIssues.length} 项：${summary}）`)
    }
    return { deck, entry, closeServer }
  } catch (error) {
    await closeServer()
    throw error
  }
}

const componentIdentifier = (component: unknown, cwd: string): string => {
  if (component && (typeof component === 'object' || typeof component === 'function')) {
    const file = (component as { __file?: unknown }).__file
    if (typeof file === 'string' && file) {
      const clean = file.split('?')[0]
      return path.relative(cwd, clean).split(path.sep).join('/')
    }
    const name = (component as { __name?: unknown; name?: unknown }).__name
      ?? (component as { name?: unknown }).name
    if (typeof name === 'string' && name) return `name:${name}`
  }
  return `anonymous:${typeof component}`
}

const toPureJson = (value: unknown): unknown => {
  if (value === undefined) return null
  return JSON.parse(JSON.stringify(value))
}

export function buildSnapshotData(options: {
  deck: Record<string, any>
  entry: string
  cwd: string
  allowChanges?: string[]
}): DeckSnapshotFile {
  const { deck, entry, cwd } = options
  const slideIds: string[] = []
  const components: Record<string, string> = {}
  const content: Record<string, Record<string, unknown>> = {}
  for (const slide of deck.slides) {
    const id = String(slide.id)
    slideIds.push(id)
    components[id] = componentIdentifier(slide.component, cwd)
    content[id] = toPureJson(slide.content) as Record<string, unknown>
  }
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    entry: path.relative(cwd, entry).split(path.sep).join('/'),
    deck: {
      id: String(deck.id),
      ...(deck.theme !== undefined ? { theme: String(deck.theme) } : {}),
      defaultLocale: String(deck.defaultLocale ?? 'zh-CN'),
      ...(deck.locales !== undefined ? { locales: toPureJson(deck.locales) as string[] } : {}),
    },
    slideIds,
    components,
    content,
    messages: (toPureJson(deck.messages ?? {}) ?? {}) as Record<string, unknown>,
    allowChanges: [...new Set(options.allowChanges ?? [])],
  }
}

export interface SnapshotDiff {
  path: string
  diffKind: 'changed' | 'added' | 'removed' | 'order'
  before: unknown
  after: unknown
  slideId?: string
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const valuesEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  return false
}

const collectRecursiveDiffs = (before: unknown, after: unknown, currentPath: string, slideId: string | undefined, out: SnapshotDiff[], limit: number) => {
  if (out.length >= limit) return
  if (valuesEqual(before, after)) return
  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    for (const key of keys) {
      const nextPath = currentPath ? `${currentPath}.${key}` : key
      if (!(key in after)) out.push({ path: nextPath, diffKind: 'removed', before: before[key], after: undefined, slideId })
      else if (!(key in before)) out.push({ path: nextPath, diffKind: 'added', before: undefined, after: after[key], slideId })
      else collectRecursiveDiffs(before[key], after[key], nextPath, slideId, out, limit)
      if (out.length >= limit) return
    }
    return
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const maxLen = Math.max(before.length, after.length)
    for (let i = 0; i < maxLen; i += 1) {
      const nextPath = `${currentPath}.${i}`
      if (i >= after.length) out.push({ path: nextPath, diffKind: 'removed', before: before[i], after: undefined, slideId })
      else if (i >= before.length) out.push({ path: nextPath, diffKind: 'added', before: undefined, after: after[i], slideId })
      else collectRecursiveDiffs(before[i], after[i], nextPath, slideId, out, limit)
      if (out.length >= limit) return
    }
    return
  }
  out.push({ path: currentPath, diffKind: 'changed', before, after, slideId })
}

export function diffSnapshots(before: DeckSnapshotFile, after: DeckSnapshotFile, maxDiffs = 1000): SnapshotDiff[] {
  const diffs: SnapshotDiff[] = []
  if (JSON.stringify(before.slideIds) !== JSON.stringify(after.slideIds)) {
    diffs.push({ path: 'slideIds', diffKind: 'order', before: before.slideIds, after: after.slideIds })
  }

  const componentIds = [...new Set([...Object.keys(before.components ?? {}), ...Object.keys(after.components ?? {})])]
  for (const id of componentIds) {
    const b = before.components?.[id]
    const a = after.components?.[id]
    if (b !== a) {
      diffs.push({ path: `components.${id}`, diffKind: b === undefined ? 'added' : a === undefined ? 'removed' : 'changed', before: b, after: a, slideId: id })
    }
  }

  collectRecursiveDiffs(before.deck, after.deck, 'deck', undefined, diffs, maxDiffs)

  const allSlideIds = [...new Set([...Object.keys(before.content ?? {}), ...Object.keys(after.content ?? {})])]
  for (const id of allSlideIds) {
    collectRecursiveDiffs(before.content?.[id], after.content?.[id], `content.${id}`, id, diffs, maxDiffs)
  }

  collectRecursiveDiffs(before.messages ?? {}, after.messages ?? {}, 'messages', undefined, diffs, maxDiffs)
  return diffs
}

const matchPatternPrefix = (pattern: string[], segs: string[], pi: number, si: number, memo: Map<string, boolean>): boolean => {
  if (pi === pattern.length) return true
  const memoKey = `${pi}:${si}`
  if (memo.has(memoKey)) return memo.get(memoKey)!
  let result = false
  const token = pattern[pi]
  if (token === '**') {
    result = matchPatternPrefix(pattern, segs, pi + 1, si, memo) || (si < segs.length && matchPatternPrefix(pattern, segs, pi, si + 1, memo))
  } else if (si < segs.length && (token === '*' || token === segs[si])) {
    result = matchPatternPrefix(pattern, segs, pi + 1, si + 1, memo)
  }
  memo.set(memoKey, result)
  return result
}

export function matchesAllowPath(rule: string, fieldPath: string): boolean {
  const pattern = rule.trim().split('.').filter(Boolean)
  if (!pattern.length) return false
  const segs = fieldPath.split('.')
  return matchPatternPrefix(pattern, segs, 0, 0, new Map())
}

export function findMatchingAllowRule(rules: string[], fieldPath: string): string | undefined {
  return rules.find((rule) => matchesAllowPath(rule, fieldPath))
}

export function summarizeValue(value: unknown, maxLength = 160): string {
  const text = value === undefined ? '(不存在)' : JSON.stringify(value)
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}
