import { readFileSync, realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ViteDevServer } from 'vite'
import { allocateOsPort, detachViteSignalHooks, findCoreRoot, snapshotProcessSignalHooks } from './server.ts'
import { QaPeerMissingError } from './errors.ts'
import type { Severity } from './types.ts'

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
  severity?: Severity
  bypassRules?: boolean
}

const PEER_PACKAGE_NAMES = new Set(['vite', '@vitejs/plugin-vue', '@slidecraft/core', 'vue'])

const toPeerMissingError = (error: unknown, fallbackPackage: string): QaPeerMissingError | null => {
  const code = (error as { code?: string } | null)?.code
  const message = error instanceof Error ? error.message : String(error)
  const pkgMatch = message.match(/Cannot find package ['"]([^'"]+)['"]/)
  if (code === 'ERR_MODULE_NOT_FOUND' || pkgMatch) {
    const missingName = pkgMatch?.[1] ?? fallbackPackage
    return new QaPeerMissingError(missingName)
  }
  return null
}

const importPeer = async <T>(load: () => Promise<T>, packageName: string): Promise<T> => {
  try {
    return await load()
  } catch (error) {
    const peerError = toPeerMissingError(error, packageName)
    if (peerError) throw peerError
    throw error
  }
}

export const createContentCheckServer = async (
  root = REPO_ROOT,
  options: { extraAllow?: string[] } = {},
): Promise<ViteDevServer> => {
  const { createServer } = await importPeer(() => import('vite'), 'vite')
  const { default: vue } = await importPeer(() => import('@vitejs/plugin-vue'), '@vitejs/plugin-vue')
  const { attachmentLimits } = await importPeer(() => import('@slidecraft/core/vite'), '@slidecraft/core')
  const allowSet = new Set<string>()
  const addAllow = (dir: string | undefined) => {
    if (!dir) return
    const resolved = path.resolve(dir)
    allowSet.add(resolved)
    try {
      allowSet.add(realpathSync(resolved))
    } catch {
      // non-existent allow entry is ignored by realpath resolution
    }
  }
  addAllow(REPO_ROOT)
  addAllow(root)
  for (const extra of options.extraAllow ?? []) addAllow(extra)
  addAllow(os.tmpdir())
  addAllow(findCoreRoot())
  const allow = [...allowSet]
  const signalSnapshot = snapshotProcessSignalHooks()
  try {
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
  } catch (error) {
    detachViteSignalHooks(signalSnapshot)
    throw error
  }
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

const checkStaticDensity = (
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

export function validateDeckDefinition(deck: unknown, options: { file?: string; cwd?: string } = {}): ContentIssue[] {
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
      path: 'deck.theme',
      message: `theme "${String(deck.theme)}" 不合法，可选值为 ${DECK_THEMES.join(' / ')}。`,
      suggestion: '删除 theme 使用默认主题，或设置为 default / engineering-blueprint。',
    })
  }

  if (!SUPPORTED_LOCALES.includes(defaultLocale)) {
    pushIssue(errors, {
      rule: 'invalid-default-locale',
      file,
      locale: String(defaultLocale),
      path: 'deck.defaultLocale',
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
        path: 'deck.locales',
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
            path: `deck.locales[${index}]`,
            message: `locales[${index}] 的值 "${String(item)}" 不是框架支持的语言。`,
            suggestion: `使用 ${SUPPORTED_LOCALES.join('、')} 中的语言代码。`,
          })
        } else if (seen.has(item)) {
          pushIssue(errors, {
            rule: 'duplicate-locale',
            file,
            locale: item as string,
            path: `deck.locales[${index}]`,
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
          path: 'deck.locales',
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
            path: `messages.${lang}.${field}`,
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
      checkStaticDensity(slide.component, { file, cwd: options.cwd, slideId, defaultLocale: errorLocale }, errors)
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
            path: `content.${lang}.${field}`,
            message: `content.${lang}.${field} 如果提供，必须是字符串（页面 ${slideId} 当前类型为 ${typeof value[field]}）。`,
            suggestion: `把 content.${lang}.${field} 改为字符串；未翻译的可选字段可直接省略以回退到 ${defaultLocale}。`,
          })
        }
      }
      const badPath = findInvalidMessageValue(value, `content.${lang}`)
      if (badPath) {
        pushIssue(errors, {
          rule: 'message-value-invalid',
          file,
          locale: lang,
          slideId,
          path: badPath,
          message: `页面 ${slideId} 的 ${badPath} 不符合 MessageValue 规则（仅支持字符串、有限数字、布尔、数组和普通对象）。`,
          suggestion: '把该字段改为纯数据；数组元素和嵌套属性也都不能包含函数、null、undefined 或组件实例。',
        })
      }
    }
  })

  return errors
}

export const resolveDeckExport = (mod: Record<string, unknown>): Record<string, unknown> | undefined => {
  if (mod.default !== undefined) {
    return isPlainObject(mod.default) && Array.isArray(mod.default.slides) ? mod.default : undefined
  }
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

const findAttachmentLimitError = (error: unknown, root: string, entry: string): { message: string; file: string } | null => {
  const err = error as { plugin?: string; message?: string; cause?: unknown } | null
  const rawMessage = err?.message ? String(err.message) : String(error)
  const causeMessage = err?.cause instanceof Error ? err.cause.message : ''
  const combined = `${rawMessage}\n${causeMessage}`
  const matched = err?.plugin === 'slidecraft:attachment-limits'
    || /单个附件超过\s+[\d.]+\s*(?:B|KiB|MiB|GiB)\s*上限/.test(combined)
    || /课件附件总量超过\s+[\d.]+\s*(?:B|KiB|MiB|GiB)\s*上限/.test(combined)
    || /在 attachmentLimits\(\) 中显式调整 max(?:File|Total)Size/.test(combined)
  if (!matched) return null
  const fileMatch = combined.match(/文件：([^\r\n]+)/)
  const rawFile = fileMatch?.[1]?.trim()
  const file = rawFile ? path.resolve(root, rawFile) : entry
  return { message: rawMessage.trim(), file }
}

export async function checkDeckContent(options: ContentCheckOptions): Promise<ContentCheckResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const entry = path.resolve(cwd, options.entry)
  const root = options.root ? path.resolve(cwd, options.root) : cwd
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
    server = await createContentCheckServer(root, { extraAllow: [path.dirname(entry)] })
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
      errors.push(...validateDeckDefinition(deck, { file: entry, cwd }))
    }
  } catch (error) {
    const peerError = error instanceof QaPeerMissingError
      ? error
      : (() => {
        const message = error instanceof Error ? error.message : String(error)
        const pkgMatch = message.match(/Cannot find package ['"]([^'"]+)['"]/)
        if (pkgMatch && PEER_PACKAGE_NAMES.has(pkgMatch[1])) return new QaPeerMissingError(pkgMatch[1])
        return null
      })()
    const attachmentError = peerError ? null : findAttachmentLimitError(error, root, entry)
    if (peerError) {
      pushIssue(errors, {
        rule: 'qa-peer-missing',
        file: entry,
        locale: '-',
        path: 'peerDependencies',
        message: peerError.message,
        suggestion: `在课件项目中安装该 devDependency：npm install -D ${peerError.packageName}`,
        severity: 'error',
        bypassRules: true,
      })
    } else if (attachmentError) {
      pushIssue(errors, {
        rule: 'attachment-limit-exceeded',
        file: attachmentError.file,
        locale: '-',
        path: 'attachment',
        message: attachmentError.message,
        suggestion: '压缩/精简该附件文件，或在 vite 配置 attachmentLimits 中调整 maxFileSize/maxTotalSize（注意：当前 QA content 检查使用插件默认附件上限）。',
        severity: 'error',
      })
    } else {
      pushIssue(errors, {
        rule: 'module-load-failed',
        file: entry,
        locale: '-',
        path: 'module',
        message: `加载或解析课件模块失败：${error instanceof Error ? error.message : String(error)}`,
        suggestion: '检查入口文件及页面 SFC、图片、SVG、?attachment 导入路径是否正确，修复语法或导入错误后重试。',
      })
    }
  } finally {
    options.signal?.removeEventListener('abort', onAbort)
    await closeServer().catch(() => undefined)
  }

  return {
    ok: errors.length === 0,
    entry,
    deck: deck as Record<string, any> | undefined,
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
