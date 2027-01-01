import { parse } from '@vue/compiler-sfc'
import { resolveComponentSfc } from './static.ts'
import { pushIssue, type ContentIssue } from './types.ts'

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export interface SlideI18nCall {
  method: 't' | 'tm'
  path: string
}

const extractStringArgument = (arg: unknown): string | undefined => {
  if (!arg || typeof arg !== 'object') return undefined
  const node = arg as { type?: string; value?: unknown; expressions?: unknown[]; quasis?: Array<{ value?: { cooked?: unknown } }> }
  if (node.type === 'StringLiteral' && typeof node.value === 'string') return node.value
  if (node.type === 'TemplateLiteral' && Array.isArray(node.expressions) && node.expressions.length === 0) {
    const cooked = node.quasis?.[0]?.value?.cooked
    return typeof cooked === 'string' ? cooked : undefined
  }
  return undefined
}

const BABEL_SKIP_KEYS = new Set(['loc', 'tokens', 'comments', 'errors', 'extra', 'leadingComments', 'trailingComments', 'innerComments'])

const collectBabelCalls = (node: unknown, calls: SlideI18nCall[], visited: WeakSet<object>) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectBabelCalls(item, calls, visited)
    return
  }
  if (visited.has(node)) return
  visited.add(node)
  const record = node as Record<string, unknown>
  if ((record.type === 'CallExpression' || record.type === 'OptionalCallExpression') && record.callee && typeof record.callee === 'object') {
    const callee = record.callee as { type?: string; name?: string }
    if (callee.type === 'Identifier' && (callee.name === 't' || callee.name === 'tm') && Array.isArray(record.arguments)) {
      const literalPath = extractStringArgument(record.arguments[0])
      if (literalPath !== undefined) calls.push({ method: callee.name, path: literalPath })
    }
  }
  for (const [key, value] of Object.entries(record)) {
    if (BABEL_SKIP_KEYS.has(key)) continue
    collectBabelCalls(value, calls, visited)
  }
}

const collectTemplateExpressions = (node: unknown, calls: SlideI18nCall[], visited: WeakSet<object>) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectTemplateExpressions(item, calls, visited)
    return
  }
  if (visited.has(node)) return
  visited.add(node)
  const record = node as Record<string, unknown>
  if (typeof record.type === 'number') {
    if (record.type === 4) {
      collectBabelCalls(record.ast, calls, new WeakSet())
      return
    }
    for (const [key, value] of Object.entries(record)) {
      if (key === 'loc' || key === 'codegenNode' || key === 'ast') continue
      collectTemplateExpressions(value, calls, visited)
    }
  }
}

export function extractSlideI18nCalls(source: string, filename = 'Slide.vue'): SlideI18nCall[] {
  const { descriptor, errors } = parse(source, { filename })
  if (errors.length > 0 || !descriptor.template?.ast) return []
  const calls: SlideI18nCall[] = []
  collectTemplateExpressions(descriptor.template.ast, calls, new WeakSet())
  return calls
}

const readSlideContentPath = (tree: Record<string, unknown>, keyPath: string): unknown => {
  let current: unknown = tree
  for (const key of keyPath.split('.')) {
    if (current === null || typeof current !== 'object' || Array.isArray(current)) return undefined
    if (!Object.prototype.hasOwnProperty.call(current, key)) return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

const findDotKeyPaths = (value: unknown, currentPath: string, seen: WeakSet<object>, found: Array<{ path: string; key: string }>) => {
  if (!value || typeof value !== 'object') return
  if (seen.has(value)) return
  seen.add(value)
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      findDotKeyPaths(value[i], `${currentPath}[${i}]`, seen, found)
    }
    return
  }
  if (!isPlainObject(value)) return
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${currentPath}.${key}`
    if (key.includes('.')) found.push({ path: childPath, key })
    findDotKeyPaths(child, childPath, seen, found)
  }
}

export const checkSlideI18nContent = (
  component: unknown,
  context: { file: string; cwd?: string; slideId: string; defaultLocale: string; content: unknown },
  issues: ContentIssue[],
) => {
  const sfc = resolveComponentSfc(component, context.cwd)
  const defaultContent = isPlainObject(context.content) && isPlainObject(context.content[context.defaultLocale])
    ? context.content[context.defaultLocale] as Record<string, unknown>
    : undefined
  if (isPlainObject(context.content)) {
    for (const [lang, localeContent] of Object.entries(context.content)) {
      if (localeContent === undefined || !isPlainObject(localeContent)) continue
      const dotKeys: Array<{ path: string; key: string }> = []
      findDotKeyPaths(localeContent, `content.${lang}`, new WeakSet(), dotKeys)
      for (const item of dotKeys) {
        pushIssue(issues, {
          rule: 'message-key-invalid',
          severity: 'warning',
          file: sfc?.resolvedFile ?? context.file,
          slideId: context.slideId,
          locale: lang,
          path: item.path,
          message: `页面 ${context.slideId} 的 content.${lang} 自定义 key "${item.key}" 含 "."，会被 readMessageTree 按层级拆分而读不到原字段。`,
          suggestion: '自定义业务 key 只用字母、数字、短横线（-）和下划线（_），点号 "." 仅用于对象层级分隔；含点号请改为嵌套对象。',
          details: { key: item.key, locale: lang },
        })
      }
    }
  }

  if (!sfc || !defaultContent) return
  const { source: sfcSource, resolvedFile } = sfc
  const { descriptor } = parse(sfcSource, { filename: resolvedFile })
  const scriptText = `${descriptor.script?.content ?? ''}\n${descriptor.scriptSetup?.content ?? ''}`
  if (!scriptText.includes('useSlideI18n')) return

  const seenCalls = new Set<string>()
  for (const call of extractSlideI18nCalls(sfcSource, resolvedFile)) {
    if (call.path.startsWith('app.')) continue
    const dedupeKey = `${call.method}:${call.path}`
    if (seenCalls.has(dedupeKey)) continue
    seenCalls.add(dedupeKey)
    const value = readSlideContentPath(defaultContent, call.path)
    const fieldPath = `content.${context.defaultLocale}.${call.path}`
    if (value === undefined || value === null) {
      pushIssue(issues, {
        rule: 'i18n-key-missing',
        severity: 'error',
        file: resolvedFile,
        slideId: context.slideId,
        locale: context.defaultLocale,
        path: fieldPath,
        message: `页面 ${context.slideId} 模板调用 ${call.method}("${call.path}")，但基础语言 ${context.defaultLocale} 的 content 中缺少路径 "${call.path}"（非 null/undefined 解析为 undefined/null 时运行时 t 返回字面 key、tm 返回 undefined）。`,
        suggestion: `在 content['${context.defaultLocale}'] 中补充路径 "${call.path}"，或修正模板中的 key 路径。非基础语言缺键但基础语言有值属于正常回退。`,
        details: { method: call.method, key: call.path, expectedLocale: context.defaultLocale },
      })
    } else if (call.method === 't' && typeof value !== 'string') {
      pushIssue(issues, {
        rule: 'i18n-value-type-mismatch',
        severity: 'error',
        file: resolvedFile,
        slideId: context.slideId,
        locale: context.defaultLocale,
        path: fieldPath,
        message: `页面 ${context.slideId} 模板调用 t("${call.path}")，但基础语言 ${context.defaultLocale} 对应值不是 string（实际类型 ${Array.isArray(value) ? 'array' : typeof value}）。`,
        suggestion: 't() 只读取字符串值；数组、对象或数字字段请改用 computed(() => tm<T>(...)) 或拆成独立字符串字段。',
        details: { method: 't', key: call.path, valueType: Array.isArray(value) ? 'array' : typeof value },
      })
    }
  }
}
