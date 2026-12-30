import { readFileSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ViteDevServer } from 'vite'
import { allocateOsPort, detachViteSignalHooks, findCoreRoot, snapshotProcessSignalHooks } from './server.ts'

export const SUPPORTED_LOCALES = ['zh-CN', 'ja', 'en']
export const DECK_THEMES = ['default', 'engineering-blueprint']
export const SLIDE_DENSITIES = ['auto', 'low', 'regular', 'full']

export const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url))
export const DEFAULT_CONTENT_ENTRY = path.join(REPO_ROOT, 'decks/demo/index.ts')
export const DEFAULT_CONTENT_ENTRIES = [
  DEFAULT_CONTENT_ENTRY,
  path.join(REPO_ROOT, 'decks/blueprint/index.ts'),
]

export interface ContentIssue {
  rule: string
  file: string
  slideId: string
  locale: string
  path: string
  message: string
  suggestion: string
}

export const createContentCheckServer = async (root = REPO_ROOT): Promise<ViteDevServer> => {
  const { createServer } = await import('vite')
  const { default: vue } = await import('@vitejs/plugin-vue')
  const { attachmentLimits } = await import('@slidecraft/core/vite')
  const allow = [REPO_ROOT, path.resolve(root), os.tmpdir(), findCoreRoot()].filter(Boolean) as string[]
  const signalSnapshot = snapshotProcessSignalHooks()
  const server = await createServer({
    root: path.resolve(root),
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    plugins: [attachmentLimits(), vue()],
    optimizeDeps: { noDiscovery: true, include: [] },
    resolve: { dedupe: ['vue'] },
    server: {
      fs: { allow },
      host: '127.0.0.1',
      port: 0,
      hmr: false,
    },
  })
  detachViteSignalHooks(signalSnapshot)
  return server
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const findInvalidMessageValue = (value: unknown, currentPath = ''): string | null => {
  if (typeof value === 'string' || typeof value === 'boolean') return null
  if (typeof value === 'number' && Number.isFinite(value)) return null
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findInvalidMessageValue(value[i], `${currentPath}[${i}]`)
      if (found) return found
    }
    return null
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (child === undefined) return currentPath ? `${currentPath}.${key}` : key
      const childPath = currentPath ? `${currentPath}.${key}` : key
      const found = findInvalidMessageValue(child, childPath)
      if (found) return found
    }
    return null
  }
  return currentPath || '<value>'
}

const isValidComponent = (component: unknown) => (
  typeof component === 'function' || (component !== null && typeof component === 'object')
)

const pushIssue = (errors: ContentIssue[], fields: Omit<ContentIssue, 'locale' | 'slideId'> & Partial<ContentIssue>) => {
  errors.push({
    locale: '-',
    slideId: '-',
    ...fields,
  })
}

const checkStaticDensity = (component: unknown, context: { file: string; slideId: string; defaultLocale: string }, errors: ContentIssue[]) => {
  const filePath = component && typeof component === 'object' ? (component as { __file?: unknown }).__file : undefined
  if (typeof filePath !== 'string' || !filePath.endsWith('.vue')) return
  let source: string
  try {
    source = readFileSync(filePath, 'utf8')
  } catch {
    return
  }
  const tagPattern = /<Slide\b[^>]*>/g
  const literalPattern = /(?<![:\w-])density\s*=\s*["']([^"']+)["']/g
  const boundLiteralPattern = /:density\s*=\s*["']\s*['"]([^'"]+)['"]\s*["']/g
  let tagMatch: RegExpExecArray | null
  while ((tagMatch = tagPattern.exec(source)) !== null) {
    const tag = tagMatch[0]
    for (const pattern of [literalPattern, boundLiteralPattern]) {
      pattern.lastIndex = 0
      let valueMatch: RegExpExecArray | null
      while ((valueMatch = pattern.exec(tag)) !== null) {
        if (!SLIDE_DENSITIES.includes(valueMatch[1])) {
          pushIssue(errors, {
            rule: 'invalid-density',
            file: context.file,
            slideId: context.slideId,
            locale: context.defaultLocale,
            path: 'density',
            message: `Slide density 取值 "${valueMatch[1]}" 不合法，可选值为 ${SLIDE_DENSITIES.join(' / ')}。`,
            suggestion: `修改 ${filePath} 中 <Slide> 的 density，使用 ${SLIDE_DENSITIES.join('、')} 之一。`,
          })
        }
      }
    }
  }
}

export function validateDeckDefinition(deck: unknown, options: { file?: string } = {}): ContentIssue[] {
  const file = options.file ?? '<deck>'
  const errors: ContentIssue[] = []

  if (!isPlainObject(deck)) {
    pushIssue(errors, {
      rule: 'deck-invalid',
      file,
      path: 'deck',
      message: '课件入口默认导出必须是 defineDeck 返回的对象。',
      suggestion: '在入口使用 export default defineDeck({ id, messages, slides }) 导出课件定义。',
    })
    return errors
  }

  const defaultLocale = (deck.defaultLocale as string | undefined) ?? 'zh-CN'
  const errorLocale = SUPPORTED_LOCALES.includes(defaultLocale) ? defaultLocale : String(defaultLocale)

  if (!isNonEmptyString(deck.id) || deck.id.includes('.')) {
    pushIssue(errors, {
      rule: 'invalid-deck-id',
      file,
      locale: errorLocale,
      path: 'deck.id',
      message: `deck.id 必须是非空字符串且不含 "."，当前值为 ${JSON.stringify(deck.id)}。`,
      suggestion: '在 defineDeck 中设置合法 id，例如 id: \'my-course\'（不含点号）。',
    })
  }

  if (deck.theme !== undefined && !DECK_THEMES.includes(deck.theme as string)) {
    pushIssue(errors, {
      rule: 'invalid-theme',
      file,
      locale: errorLocale,
      path: 'theme',
      message: `theme "${String(deck.theme)}" 不合法，可选值为 ${DECK_THEMES.join(' / ')}。`,
      suggestion: '删除 theme 使用默认主题，或设置为 default / engineering-blueprint。',
    })
  }

  if (!SUPPORTED_LOCALES.includes(defaultLocale)) {
    pushIssue(errors, {
      rule: 'invalid-default-locale',
      file,
      locale: String(defaultLocale),
      path: 'defaultLocale',
      message: `defaultLocale "${String(deck.defaultLocale)}" 不在框架支持的语言 ${SUPPORTED_LOCALES.join(', ')} 中。`,
      suggestion: `将 defaultLocale 设置为 ${SUPPORTED_LOCALES.join('、')} 之一，或省略（默认 zh-CN）。`,
    })
  }

  if (deck.locales !== undefined) {
    if (!Array.isArray(deck.locales) || deck.locales.length === 0) {
      pushIssue(errors, {
        rule: 'invalid-locales',
        file,
        locale: errorLocale,
        path: 'locales',
        message: 'locales 如果提供，必须是非空的语言数组。',
        suggestion: `传入非空数组（元素来自 ${SUPPORTED_LOCALES.join('、')}），或省略 locales。`,
      })
    } else {
      const seen = new Set<unknown>()
      deck.locales.forEach((item, index) => {
        if (!SUPPORTED_LOCALES.includes(item as string)) {
          pushIssue(errors, {
            rule: 'invalid-locales',
            file,
            locale: String(item),
            path: `locales[${index}]`,
            message: `locales[${index}] 的值 "${String(item)}" 不是框架支持的语言。`,
            suggestion: `使用 ${SUPPORTED_LOCALES.join('、')} 中的语言代码。`,
          })
        } else if (seen.has(item)) {
          pushIssue(errors, {
            rule: 'duplicate-locale',
            file,
            locale: item as string,
            path: `locales[${index}]`,
            message: `locales 中语言 "${item}" 重复。`,
            suggestion: `删除重复的 "${item}" 项，每种启用语言只列一次。`,
          })
        }
        seen.add(item)
      })
      if (SUPPORTED_LOCALES.includes(defaultLocale) && !deck.locales.includes(defaultLocale)) {
        pushIssue(errors, {
          rule: 'locales-missing-default',
          file,
          locale: defaultLocale,
          path: 'locales',
          message: `locales 未包含 defaultLocale "${defaultLocale}"。`,
          suggestion: `在 locales 数组中加入 "${defaultLocale}"，或将 defaultLocale 改为 locales 中的语言。`,
        })
      }
    }
  }

  if (!isPlainObject(deck.messages)) {
    pushIssue(errors, {
      rule: 'messages-invalid',
      file,
      locale: errorLocale,
      path: 'messages',
      message: 'messages 必须是按语言组织的对象。',
      suggestion: `至少提供 messages: { ${defaultLocale}: { title: '课件标题' } }。`,
    })
  } else {
    const baseMessages = deck.messages[defaultLocale]
    if (!isPlainObject(baseMessages) || typeof baseMessages.title !== 'string') {
      pushIssue(errors, {
        rule: 'deck-title-missing',
        file,
        locale: defaultLocale,
        path: 'messages.title',
        message: `基础语言 ${defaultLocale} 的 messages.title 必须存在且为字符串。`,
        suggestion: `在 messages['${defaultLocale}'] 中补充字符串 title（课件标题）。`,
      })
    }
    for (const [lang, value] of Object.entries(deck.messages)) {
      if (value === undefined) continue
      if (!isPlainObject(value)) {
        pushIssue(errors, {
          rule: 'messages-locale-invalid',
          file,
          locale: lang,
          path: `messages.${lang}`,
          message: `messages.${lang} 必须是对象。`,
          suggestion: `将 messages.${lang} 写为 { title: '...' } 形式的对象。`,
        })
        continue
      }
      for (const field of ['title', 'subtitle']) {
        if (value[field] !== undefined && typeof value[field] !== 'string') {
          pushIssue(errors, {
            rule: 'messages-field-type',
            file,
            locale: lang,
            path: `messages.${field}`,
            message: `messages.${lang}.${field} 如果提供，必须是字符串。`,
            suggestion: `把 ${field} 改为字符串（或删除该可选字段让其回退）。`,
          })
        }
      }
      const badPath = findInvalidMessageValue(value, `messages.${lang}`)
      if (badPath) {
        pushIssue(errors, {
          rule: 'message-value-invalid',
          file,
          locale: lang,
          path: badPath,
          message: `${badPath} 包含不符合 MessageValue 的值（仅支持字符串、有限数字、布尔、数组和普通对象）。`,
          suggestion: '将该字段改为纯数据（字符串/数字/布尔/数组/对象），移除函数、null、undefined 或组件实例。',
        })
      }
    }
  }

  if (!Array.isArray(deck.slides) || deck.slides.length === 0) {
    pushIssue(errors, {
      rule: 'slides-empty',
      file,
      locale: errorLocale,
      path: 'slides',
      message: 'slides 必须是非空数组。',
      suggestion: '在 slides 中至少注册一个 defineSlide 定义的页面。',
    })
    return errors
  }

  const seenSlideIds = new Set<string>()
  deck.slides.forEach((rawSlide, index) => {
    if (!isPlainObject(rawSlide)) {
      pushIssue(errors, {
        rule: 'slide-invalid',
        file,
        locale: errorLocale,
        slideId: `index:${index}`,
        path: `slides[${index}]`,
        message: `slides[${index}] 必须是 defineSlide 返回的对象。`,
        suggestion: '使用 defineSlide({ id, component, content }) 定义页面。',
      })
      return
    }
    const slide = rawSlide

    const slideId = typeof slide.id === 'string' && slide.id.length > 0 ? slide.id : `index:${index}`
    const idValid = isNonEmptyString(slide.id) && !slide.id.includes('.')
    if (!idValid) {
      pushIssue(errors, {
        rule: 'invalid-slide-id',
        file,
        locale: errorLocale,
        slideId,
        path: `slides[${index}].id`,
        message: `页面 id 必须是非空字符串且不含 "."，当前值为 ${JSON.stringify(slide.id)}。`,
        suggestion: '将该页 index.ts 的 id 改为非空且不含点的字符串，并与目录名对应。',
      })
    } else if (seenSlideIds.has(slide.id as string)) {
      pushIssue(errors, {
        rule: 'duplicate-slide-id',
        file,
        locale: errorLocale,
        slideId: slide.id as string,
        path: `slides[${index}].id`,
        message: `页面 id "${slide.id}" 在课件中重复出现。`,
        suggestion: `为重复页面分配唯一 id（当前重复值 "${slide.id}"），并同步修改目录名。`,
      })
    } else {
      seenSlideIds.add(slide.id as string)
    }

    if (!isValidComponent(slide.component)) {
      pushIssue(errors, {
        rule: 'invalid-component',
        file,
        locale: errorLocale,
        slideId,
        path: `slides[${index}].component`,
        message: `页面 "${slideId}" 的 component 不是有效的 Vue 组件。`,
        suggestion: '在页面 index.ts 中 import SlideComponent from \'./Slide.vue\' 并传给 component。',
      })
    } else {
      checkStaticDensity(slide.component, { file, slideId, defaultLocale: errorLocale }, errors)
    }

    if (!isPlainObject(slide.content)) {
      pushIssue(errors, {
        rule: 'content-invalid',
        file,
        locale: errorLocale,
        slideId,
        path: 'content',
        message: `页面 "${slideId}" 的 content 必须是按语言组织的对象。`,
        suggestion: `设置 content: { '${defaultLocale}': { title: '...', section: '...' } }。`,
      })
      return
    }
    const content = slide.content

    const baseContent = content[defaultLocale]
    if (!isPlainObject(baseContent)) {
      pushIssue(errors, {
        rule: 'content-default-missing',
        file,
        locale: defaultLocale,
        slideId,
        path: 'content',
        message: `页面 "${slideId}" 缺少基础语言 ${defaultLocale} 的 content 对象。`,
        suggestion: `在页面 index.ts 的 content 中添加 '${defaultLocale}': { title: '...', section: '...' }。`,
      })
    } else {
      for (const field of ['title', 'section']) {
        if (typeof baseContent[field] !== 'string') {
          pushIssue(errors, {
            rule: 'content-base-field-missing',
            file,
            locale: defaultLocale,
            slideId,
            path: `content.${field}`,
            message: `页面 "${slideId}" 基础语言 ${defaultLocale} 的 content.${field} 必须存在且为字符串。`,
            suggestion: `在 ${defaultLocale} 页面内容中补充字符串字段 ${field}（content.${field}）。`,
          })
        }
      }
    }

    for (const [lang, value] of Object.entries(content)) {
      if (value === undefined) continue
      if (!SUPPORTED_LOCALES.includes(lang)) {
        pushIssue(errors, {
          rule: 'content-locale-invalid',
          file,
          locale: lang,
          slideId,
          path: `content.${lang}`,
          message: `content 中语言键 "${lang}" 不受支持（可选 ${SUPPORTED_LOCALES.join(', ')}）。`,
          suggestion: '使用受支持的语言代码作为 content 的键。',
        })
        continue
      }
      if (!isPlainObject(value)) {
        pushIssue(errors, {
          rule: 'content-locale-invalid',
          file,
          locale: lang,
          slideId,
          path: `content.${lang}`,
          message: `content.${lang} 必须是对象。`,
          suggestion: '将 content.${lang} 写为包含页面字段的对象。',
        })
        continue
      }
      for (const field of ['title', 'section', 'duration', 'notes']) {
        if (value[field] !== undefined && typeof value[field] !== 'string') {
          pushIssue(errors, {
            rule: 'content-field-type',
            file,
            locale: lang,
            slideId,
            path: `content.${field}`,
            message: `content.${field} 如果提供，必须是字符串（页面 ${slideId} 当前类型为 ${typeof value[field]}）。`,
            suggestion: `把 content.${field} 改为字符串；未翻译的可选字段可直接省略以回退到 ${defaultLocale}。`,
          })
        }
      }
      const badPath = findInvalidMessageValue(value, 'content')
      if (badPath) {
        pushIssue(errors, {
          rule: 'message-value-invalid',
          file,
          locale: lang,
          slideId,
          path: badPath === 'content' ? 'content' : badPath,
          message: `页面 ${slideId} 的 ${badPath} 不符合 MessageValue 规则（仅支持字符串、有限数字、布尔、数组和普通对象）。`,
          suggestion: '把该字段改为纯数据；数组元素和嵌套属性也都不能包含函数、null、undefined 或组件实例。',
        })
      }
    }
  })

  return errors
}

export const resolveDeckExport = (mod: Record<string, unknown>): Record<string, unknown> | undefined => {
  if (isPlainObject(mod.default)) return mod.default
  for (const value of Object.values(mod)) {
    if (isPlainObject(value) && Array.isArray(value.slides)) return value
  }
  return undefined
}

export interface ContentCheckOptions {
  cwd?: string
  root?: string
  entry: string
  signal?: AbortSignal
  onServer?: (server: ViteDevServer) => void
}

export interface ContentCheckResult {
  ok: boolean
  entry: string
  deck?: Record<string, any>
  errors: ContentIssue[]
  warnings: ContentIssue[]
}

export async function checkDeckContent(options: ContentCheckOptions): Promise<ContentCheckResult> {
  const entry = path.resolve(options.cwd ?? process.cwd(), options.entry)
  const root = options.root ? path.resolve(options.root) : REPO_ROOT
  const errors: ContentIssue[] = []
  let server: ViteDevServer | undefined
  let deck: Record<string, unknown> | undefined
  let closePromise: Promise<void> | null = null
  const closeServer = () => {
    if (!server) return Promise.resolve()
    if (!closePromise) closePromise = server.close()
    return closePromise
  }
  const onAbort = () => {
    void closeServer().catch(() => undefined)
  }

  try {
    server = await createContentCheckServer(root)
    options.onServer?.(server)
    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }
    if (options.signal?.aborted) {
      await closeServer().catch(() => undefined)
      return { ok: false, entry, errors, warnings: [] }
    }
    await server.listen(await allocateOsPort())
    const mod = await server.ssrLoadModule(entry)
    deck = resolveDeckExport(mod)
    if (!deck) {
      pushIssue(errors, {
        rule: 'deck-export-missing',
        file: entry,
        locale: '-',
        path: 'default',
        message: `课件入口 ${entry} 没有导出包含 slides 的 DeckDefinition 对象。`,
        suggestion: '在入口文件添加 export default defineDeck({ ... })。',
      })
    } else {
      errors.push(...validateDeckDefinition(deck, { file: entry }))
    }
  } catch (error) {
    pushIssue(errors, {
      rule: 'module-load-failed',
      file: entry,
      locale: '-',
      path: 'module',
      message: `加载或解析课件模块失败：${error instanceof Error ? error.message : String(error)}`,
      suggestion: '检查入口文件及页面 SFC、图片、SVG、?attachment 导入路径是否正确，修复语法或导入错误后重试。',
    })
  } finally {
    options.signal?.removeEventListener('abort', onAbort)
    await closeServer().catch(() => undefined)
  }

  return {
    ok: errors.length === 0,
    entry,
    deck: errors.length === 0 ? (deck as Record<string, any>) : (deck as Record<string, any> | undefined),
    errors,
    warnings: [],
  }
}

export function formatContentIssue(issue: ContentIssue): string {
  return [
    `[${issue.rule}]`,
    `file=${issue.file}`,
    `pageId=${issue.slideId}`,
    `locale=${issue.locale}`,
    `path=${issue.path}`,
    `- ${issue.message}`,
    `修复建议：${issue.suggestion}`,
  ].join(' ')
}
