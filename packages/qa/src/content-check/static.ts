import { readFileSync } from 'node:fs'
import path from 'node:path'
import { babelParse, compileScript, parse } from '@vue/compiler-sfc'
import { SLIDE_DENSITIES } from './constants.ts'
import { pushIssue, type ContentIssue } from './types.ts'

const maskNonTemplateBlocks = (source: string): string => source.replace(
  /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,
  (block) => block.replace(/[^\n]/g, ' '),
)

export function findStaticSlideDensities(source: string): Array<{ density: string | null; isBound: boolean }> {
  const masked = maskNonTemplateBlocks(source)
  const results: Array<{ density: string | null; isBound: boolean }> = []
  for (let i = 0; i < masked.length; i += 1) {
    if (masked[i] !== '<' || !masked.startsWith('<Slide', i)) continue
    const after = masked[i + 6]
    if (after !== undefined && !/[\s/>]/.test(after)) continue
    let quote = ''
    let end = -1
    for (let j = i + 6; j < masked.length; j += 1) {
      const ch = masked[j]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        end = j
        break
      }
    }
    if (end < 0) break
    const tag = masked.slice(i, end + 1)
    const boundMatch = tag.match(/(?:^|\s):density\s*=\s*(["'])([\s\S]*?)\1/)
    let boundLiteral: string | null = null
    if (boundMatch) {
      const inner = boundMatch[2].trim()
      const lit = inner.match(/^'([^']*)'$/) ?? inner.match(/^"([^"]*)"$/)
      if (lit) boundLiteral = lit[1]
    }
    if (boundLiteral !== null) {
      results.push({ density: boundLiteral, isBound: true })
    } else {
      const staticMatch = tag.match(/(?:^|\s)density\s*=\s*(["'])([\s\S]*?)\1/)
      results.push({ density: staticMatch ? staticMatch[2] : null, isBound: Boolean(boundMatch) })
    }
    i = end
  }
  return results
}

export const resolveComponentSfc = (
  component: unknown,
  cwd?: string,
): { resolvedFile: string; source: string } | null => {
  const filePath = component && typeof component === 'object' ? (component as { __file?: unknown }).__file : undefined
  if (typeof filePath !== 'string') return null
  const cleanFile = filePath.split('?')[0]
  if (!cleanFile.endsWith('.vue')) return null
  const resolvedFile = path.resolve(cwd || process.cwd(), cleanFile)
  try {
    return { resolvedFile, source: readFileSync(resolvedFile, 'utf8') }
  } catch {
    return null
  }
}

const camelizeTag = (value: string): string => value.replace(/-(\w)/g, (_, ch: string) => (ch ? ch.toUpperCase() : ''))
const pascalizeTag = (value: string): string => {
  const camelized = camelizeTag(value)
  return camelized ? camelized.charAt(0).toUpperCase() + camelized.slice(1) : ''
}

interface TemplateAstLike {
  type?: number
  tag?: string
  tagType?: number
  children?: unknown
  branches?: unknown
}

const collectSelfReferenceTags = (node: unknown, stemPascal: string, bindings: Record<string, unknown>, found: Set<string>) => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) collectSelfReferenceTags(item, stemPascal, bindings, found)
    return
  }
  const current = node as TemplateAstLike
  if (current.type === 1 && typeof current.tag === 'string' && current.tagType === 1 && current.tag.toLowerCase() !== 'component') {
    const normalized = pascalizeTag(current.tag)
    if (normalized === stemPascal) {
      const isBound = Object.hasOwn(bindings, current.tag)
        || Object.hasOwn(bindings, camelizeTag(current.tag))
        || Object.hasOwn(bindings, normalized)
      if (!isBound) found.add(current.tag)
    }
  }
  if (Array.isArray(current.children)) {
    for (const child of current.children) collectSelfReferenceTags(child, stemPascal, bindings, found)
  }
  if (Array.isArray(current.branches)) {
    for (const branch of current.branches) {
      if (branch && typeof branch === 'object' && Array.isArray((branch as TemplateAstLike).children)) {
        collectSelfReferenceTags((branch as TemplateAstLike).children, stemPascal, bindings, found)
      }
    }
  }
}

export const findSlideSelfReferenceTags = (source: string, filename: string): string[] => {
  const stem = path.basename(filename).replace(/\.vue$/i, '')
  if (!stem) return []
  const { descriptor, errors } = parse(source, { filename })
  if (errors.length > 0 || !descriptor.template) return []
  if (/<!--\s*slidecraft-allow-self-reference\s*-->/.test(source)) return []

  let bindings: Record<string, unknown> = {}
  if (descriptor.script || descriptor.scriptSetup) {
    try {
      bindings = { ...(compileScript(descriptor, { id: `self-check-${stem}` }).bindings ?? {}) }
    } catch {
      return []
    }
  }
  if (descriptor.script?.content) {
    try {
      const ast = babelParse(descriptor.script.content, { sourceType: 'module', plugins: ['typescript'] }) as {
        program?: { body?: Array<{ type?: string; specifiers?: Array<{ local?: { name?: string } }> }> }
      }
      for (const statement of ast.program?.body ?? []) {
        if (statement.type !== 'ImportDeclaration') continue
        for (const specifier of statement.specifiers ?? []) {
          const localName = specifier.local?.name
          if (localName) bindings[localName] = true
        }
      }
    } catch {
      // compileScript 已校验脚本语法；此处仅补充普通 script 的 import 本地名
    }
  }
  const found = new Set<string>()
  collectSelfReferenceTags(descriptor.template.ast, pascalizeTag(stem), bindings, found)
  return [...found]
}

export const checkSlideSelfReference = (
  component: unknown,
  context: { file: string; cwd?: string; slideId: string; defaultLocale: string },
  errors: ContentIssue[],
) => {
  const sfc = resolveComponentSfc(component, context.cwd)
  if (!sfc) return
  for (const tag of findSlideSelfReferenceTags(sfc.source, sfc.resolvedFile)) {
    pushIssue(errors, {
      rule: 'slide-self-reference',
      severity: 'error',
      bypassRules: true,
      file: sfc.resolvedFile,
      slideId: context.slideId,
      locale: context.defaultLocale,
      path: 'component.selfReference',
      message: `页面文件 ${path.basename(sfc.resolvedFile)} 中的 <${tag}> 未在 <script setup>/<script> 中显式导入或声明绑定，会被 Vue 按文件名隐式解析为当前组件自身（selfName）而自递归挂载，导致栈溢出（Maximum call stack size exceeded）。`,
      suggestion: "二选一修复：1) 显式导入 import { Slide } from '@slidecraft/core'；2) 推荐别名 import { Slide as SlideLayout } from '@slidecraft/core' 并改写模板为 <SlideLayout>（新建页面也推荐把文件命名为 <PageName>Slide.vue 而非 Slide.vue）。若确为有意递归组件，可在模板中加 <!-- slidecraft-allow-self-reference --> 豁免。",
    })
  }
}

export const checkStaticDensity = (
  component: unknown,
  context: { file: string; cwd?: string; slideId: string; defaultLocale: string },
  errors: ContentIssue[],
) => {
  const sfc = resolveComponentSfc(component, context.cwd)
  if (!sfc) return
  const { resolvedFile, source } = sfc
  for (const item of findStaticSlideDensities(source)) {
    if (item.density !== null && !SLIDE_DENSITIES.includes(item.density)) {
      pushIssue(errors, {
        rule: 'invalid-density',
        file: resolvedFile,
        slideId: context.slideId,
        locale: context.defaultLocale,
        path: 'density',
        message: `Slide density 取值 "${item.density}" 不合法，可选值为 ${SLIDE_DENSITIES.join(' / ')}。`,
        suggestion: `修改 ${resolvedFile} 中 <Slide> 的 density，使用 ${SLIDE_DENSITIES.join('、')} 之一。`,
      })
    }
  }
}

interface BabelNodeLike {
  type?: string
  value?: unknown
  name?: string
  computed?: boolean
  expression?: BabelNodeLike
  elements?: Array<BabelNodeLike | null>
  properties?: BabelNodeLike[]
  key?: BabelNodeLike
}

const parseExpressionNode = (code: string): BabelNodeLike | null => {
  try {
    const ast = babelParse(`(${code}\n)`, { sourceType: 'module', plugins: ['typescript'] }) as unknown as {
      program?: { body?: Array<{ expression?: BabelNodeLike }> }
    }
    return ast.program?.body?.[0]?.expression ?? null
  } catch {
    return null
  }
}

interface TemplateElementLike {
  type?: number
  tag?: string
  tagType?: number
  props?: Array<{
    type?: number
    name?: string
    value?: { content?: string } | null
    arg?: { type?: number; content?: string } | null
    exp?: { content?: string } | null
  }>
  children?: unknown
  branches?: unknown
}

const walkTemplateElements = (node: unknown, visit: (element: TemplateElementLike) => void): void => {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) walkTemplateElements(item, visit)
    return
  }
  const current = node as TemplateElementLike
  if (current.type === 1) visit(current)
  if (Array.isArray(current.children)) {
    for (const child of current.children) walkTemplateElements(child, visit)
  }
  if (Array.isArray(current.branches)) {
    for (const branch of current.branches) {
      if (branch && typeof branch === 'object' && Array.isArray((branch as TemplateElementLike).children)) {
        for (const child of (branch as TemplateElementLike).children as unknown[]) walkTemplateElements(child, visit)
      }
    }
  }
}

const findBoundExpression = (element: TemplateElementLike, propName: string): string | null => {
  for (const prop of element.props ?? []) {
    if (prop.type === 7 && prop.name === 'bind' && prop.arg?.content === propName && prop.exp?.content) {
      return prop.exp.content
    }
  }
  return null
}

const findToneLiterals = (element: TemplateElementLike): string[] => {
  const values: string[] = []
  for (const prop of element.props ?? []) {
    if (prop.type === 6 && prop.name === 'tone') {
      values.push(prop.value?.content ?? '')
    } else if (prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'tone' && prop.exp?.content) {
      const expr = parseExpressionNode(prop.exp.content)
      if (expr?.type === 'StringLiteral' && typeof expr.value === 'string') values.push(expr.value)
    }
  }
  return values
}

const TONE_RULES: Record<string, { allowed: string[]; toneProp: 'self' | 'participants' | 'edges' }> = {
  Card: { allowed: ['default', 'accent', 'warning', 'success'], toneProp: 'self' },
  Callout: { allowed: ['accent', 'warning', 'success'], toneProp: 'self' },
  SequenceDiagram: { allowed: ['default', 'accent', 'warning', 'success'], toneProp: 'participants' },
  ArchitectureDiagram: { allowed: ['default', 'warning', 'success'], toneProp: 'edges' },
}

const collectObjectArrayTones = (expressionCode: string): string[] => {
  const expr = parseExpressionNode(expressionCode)
  if (expr?.type !== 'ArrayExpression' || !Array.isArray(expr.elements)) return []
  const tones: string[] = []
  for (const item of expr.elements) {
    if (item?.type !== 'ObjectExpression' || !Array.isArray(item.properties)) continue
    for (const property of item.properties) {
      if (property.type !== 'ObjectProperty' || property.computed) continue
      const key = property.key
      const keyName = key?.type === 'Identifier' ? key.name : key?.type === 'StringLiteral' ? key.value : undefined
      const valueNode = (property as BabelNodeLike & { value?: BabelNodeLike }).value
      if (keyName !== 'tone' || valueNode?.type !== 'StringLiteral' || typeof valueNode.value !== 'string') continue
      tones.push(valueNode.value)
    }
  }
  return tones
}

export const checkStaticProps = (
  component: unknown,
  context: { file: string; cwd?: string; slideId: string; defaultLocale: string },
  errors: ContentIssue[],
) => {
  const sfc = resolveComponentSfc(component, context.cwd)
  if (!sfc) return
  const { descriptor, errors: parseErrors } = parse(sfc.source, { filename: sfc.resolvedFile })
  if (parseErrors.length > 0 || !descriptor.template?.ast) return

  walkTemplateElements(descriptor.template.ast, (element) => {
    if (element.tagType !== 1 || !element.tag) return
    const tagName = pascalizeTag(element.tag)
    const tagLabel = `<${element.tag}>`

    if (tagName === 'CycleDiagram') {
      const itemsExpr = findBoundExpression(element, 'items')
      const itemsNode = itemsExpr ? parseExpressionNode(itemsExpr) : null
      if (itemsNode?.type === 'ArrayExpression' && Array.isArray(itemsNode.elements)
        && !itemsNode.elements.some((item) => item?.type === 'SpreadElement')
        && itemsNode.elements.length > 5) {
        pushIssue(errors, {
          rule: 'diagram-items-limit',
          severity: 'error',
          file: sfc.resolvedFile,
          slideId: context.slideId,
          locale: context.defaultLocale,
          path: 'items',
          message: `CycleDiagram 静态 :items 数组长度为 ${itemsNode.elements.length}，超过最多 5 个步骤的容量（运行时仅显示前 5 步）。`,
          suggestion: '将步骤拆分到多页，或减少到 5 个以内；动态 items 请在浏览器 visual/offline 检查 data-cycle-truncated。',
          details: { count: itemsNode.elements.length },
        })
      }
    }

    const toneRule = TONE_RULES[tagName]
    if (!toneRule) return

    if (toneRule.toneProp === 'self') {
      for (const tone of findToneLiterals(element)) {
        if (!toneRule.allowed.includes(tone)) {
          pushIssue(errors, {
            rule: 'invalid-tone',
            severity: 'error',
            file: sfc.resolvedFile,
            slideId: context.slideId,
            locale: context.defaultLocale,
            path: 'tone',
            message: `${tagLabel} 的 tone 取值 "${tone}" 不合法，合法值为 ${toneRule.allowed.map((v) => `'${v}'`).join(' / ')}。颜色提示：蓝色用 'accent'，绿色用 'success'。`,
            suggestion: `修改 ${tagLabel} 的 tone 为上述合法值之一（或使用动态非字面量表达式自行保证合法）。`,
            details: { tone, allowed: toneRule.allowed },
          })
        }
      }
      return
    }

    const exprCode = findBoundExpression(element, toneRule.toneProp)
    if (!exprCode) return
    for (const tone of collectObjectArrayTones(exprCode)) {
      if (!toneRule.allowed.includes(tone)) {
        pushIssue(errors, {
          rule: 'invalid-tone',
          severity: 'error',
          file: sfc.resolvedFile,
          slideId: context.slideId,
          locale: context.defaultLocale,
          path: `${toneRule.toneProp}[].tone`,
          message: `${tagLabel} ${toneRule.toneProp} 对象字面量中的 tone 取值 "${tone}" 不合法，合法值为 ${toneRule.allowed.map((v) => `'${v}'`).join(' / ')}。颜色提示：蓝色用 'accent'，绿色用 'success'。`,
          suggestion: `修改 ${tagLabel} :${toneRule.toneProp} 字面量中 tone 字段为上述合法值之一（蓝色用 'accent'，绿色用 'success'）。`,
          details: { tone, allowed: toneRule.allowed },
        })
      }
    }
  })
}
