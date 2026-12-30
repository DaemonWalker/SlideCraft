import { readFileSync } from 'node:fs'
import path from 'node:path'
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

export const checkStaticDensity = (
  component: unknown,
  context: { file: string; cwd?: string; slideId: string; defaultLocale: string },
  errors: ContentIssue[],
) => {
  const filePath = component && typeof component === 'object' ? (component as { __file?: unknown }).__file : undefined
  if (typeof filePath !== 'string') return
  const cleanFile = filePath.split('?')[0]
  if (!cleanFile.endsWith('.vue')) return
  const resolvedFile = path.resolve(context.cwd || process.cwd(), cleanFile)
  let source: string
  try {
    source = readFileSync(resolvedFile, 'utf8')
  } catch {
    return
  }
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
