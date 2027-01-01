import path from 'node:path'
import type { ViteDevServer } from 'vite'
import { allocateOsPort } from '../server.ts'
import { QaPeerMissingError } from '../errors.ts'
import { createContentCheckServer, PEER_PACKAGE_NAMES } from './server.ts'
import { isPlainObject, validateDeckDefinition } from './rules.ts'
import { runSsrSmokeCheck } from './ssr-smoke.ts'
import { pushIssue, type ContentCheckOptions, type ContentCheckResult, type ContentIssue } from './types.ts'

export const resolveDeckExport = (mod: Record<string, unknown>): Record<string, unknown> | undefined => {
  if (mod.default !== undefined) {
    return isPlainObject(mod.default) && Array.isArray(mod.default.slides) ? mod.default : undefined
  }
  for (const value of Object.values(mod)) {
    if (isPlainObject(value) && Array.isArray(value.slides)) return value
  }
  return undefined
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
  const warnings: ContentIssue[] = []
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
    server = await createContentCheckServer(root, { extraAllow: [path.dirname(entry)], cwd })
    options.onServer?.(server)
    if (options.signal) {
      if (options.signal.aborted) onAbort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }
    if (options.signal?.aborted) {
      await closeServer().catch(() => undefined)
      return { ok: false, entry, errors, warnings }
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
      for (const issue of validateDeckDefinition(deck, { file: entry, cwd, requireNotes: options.config?.requireNotes })) {
        if (issue.severity === 'warning') warnings.push(issue)
        else errors.push(issue)
      }
      const ssrSmokeEnabled = options.ssrSmoke ?? options.config?.ssrSmoke ?? true
      if (ssrSmokeEnabled && errors.length === 0 && !options.signal?.aborted) {
        await runSsrSmokeCheck(server, deck, { entry, cwd, signal: options.signal }, errors)
      }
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
    warnings,
  }
}
