import path from 'node:path'
import type { Browser, BrowserContext } from 'playwright-core'
import { launchEdge, probeBaseUrl } from './browser.ts'
import { startQaServer, type QaServerHandle } from './server.ts'
import { QaReporter } from './reporter.ts'
import type { CommandResult, QaConfig } from './types.ts'

export interface SessionContext {
  command: string
  browser?: Browser
  cwd: string
  outDir: string
  config: QaConfig
  reporter: QaReporter
  signal: AbortSignal
  interruptedSignal?: string
  setServer: (handle: QaServerHandle) => void
  setBrowser: (browser: Browser) => void
  trackContext: <T extends BrowserContext>(context: T) => T
  cleanup: () => Promise<void>
  cleanupDone: boolean
}

export interface SessionOptions {
  command: string
  cwd: string
  outDir: string
  config?: QaConfig
  args?: Record<string, unknown>
  options?: Record<string, unknown>
  locales?: string[]
}

export async function runSession(
  opts: SessionOptions,
  body: (session: SessionContext) => Promise<void>,
): Promise<CommandResult> {
  const reporter = new QaReporter({
    command: opts.command,
    outDir: opts.outDir,
    args: opts.args,
    options: opts.options,
    locales: opts.locales,
    config: opts.config,
  })
  const abortController = new AbortController()
  let serverHandle: QaServerHandle | undefined
  let browser: Browser | undefined
  let browserClosePromise: Promise<void> | null = null
  let serverClosePromise: Promise<void> | null = null
  const contexts: BrowserContext[] = []
  let cleanupChain: Promise<void> = Promise.resolve()
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined

  const runCleanup = async () => {
    if (browser && !browserClosePromise) {
      browserClosePromise = browser.close().catch(() => undefined)
    }
    if (serverHandle && !serverClosePromise) {
      serverClosePromise = serverHandle.close().catch(() => undefined)
    }
    await Promise.all([browserClosePromise ?? Promise.resolve(), serverClosePromise ?? Promise.resolve()])
    session.cleanupDone = true
  }

  const session: SessionContext = {
    command: opts.command,
    cwd: opts.cwd,
    outDir: opts.outDir,
    config: opts.config ?? {},
    reporter,
    signal: abortController.signal,
    cleanupDone: false,
    setServer: (handle) => { serverHandle = handle },
    setBrowser: (b) => { browser = b; session.browser = b },
    trackContext: (context) => {
      contexts.push(context)
      return context
    },
    cleanup: () => {
      const next = cleanupChain.then(runCleanup, runCleanup)
      cleanupChain = next.catch(() => undefined)
      return next
    },
  }

  let onSigInt: (() => void) | undefined
  let onSigTerm: (() => void) | undefined

  const handleSignal = (sig: 'SIGINT' | 'SIGTERM') => {
    if (session.interruptedSignal) return
    session.interruptedSignal = sig
    abortController.abort()
    process.exitCode = sig === 'SIGINT' ? 130 : 143
    console.log(`[slidecraft-qa] 收到 ${sig}，开始执行统一异步清理…`)
    fallbackTimer = setTimeout(() => {
      process.exit(process.exitCode || 1)
    }, 15_000)
    session.cleanup()
      .then(() => {
        console.log(`[slidecraft-qa] 信号清理完成 (${sig})。`)
      })
      .catch(() => undefined)
  }

  onSigInt = () => handleSignal('SIGINT')
  onSigTerm = () => handleSignal('SIGTERM')
  process.on('SIGINT', onSigInt)
  process.on('SIGTERM', onSigTerm)

  try {
    await body(session)
  } catch (error) {
    if (session.signal.aborted) {
      reporter.addIssue({
        severity: 'info',
        rule: 'interrupted',
        phase: opts.command,
        message: `检查被信号 ${session.interruptedSignal ?? 'SIGINT'} 中断，资源已清理。`,
      })
    } else {
      const code = (error as { code?: string } | undefined)?.code
      reporter.addIssue({
        severity: 'error',
        rule: typeof code === 'string' && code.startsWith('browser') ? code : typeof code === 'string' && code.startsWith('base-url') ? code : 'qa-exception',
        phase: opts.command,
        message: error instanceof Error ? error.message : String(error),
        details: error instanceof Error && error.stack ? { stack: error.stack.slice(0, 2000) } : undefined,
      })
    }
  } finally {
    try {
      await session.cleanup()
    } catch (error) {
      reporter.addIssue({
        rule: 'cleanup-failed',
        phase: opts.command,
        message: `资源清理异常：${error instanceof Error ? error.message : String(error)}`,
      })
    }
    if (fallbackTimer) clearTimeout(fallbackTimer)
    if (onSigInt) process.removeListener('SIGINT', onSigInt)
    if (onSigTerm) process.removeListener('SIGTERM', onSigTerm)
    try {
      process.stdin.pause()
      process.stdin.unref?.()
    } catch {
      // stdin may be unavailable in restricted environments
    }
  }

  reporter.setMeta({ details: { ...(reporter.meta.details ?? {}), cleanupDone: session.cleanupDone } })
  const reportPath = await reporter.write()
  reporter.printSummary(reportPath)

  const report = reporter.buildReport()
  const exitCode = session.interruptedSignal
    ? (session.interruptedSignal === 'SIGINT' ? 130 : 143)
    : report.ok ? 0 : 1
  if (process.exitCode === undefined) process.exitCode = exitCode
  setTimeout(() => {
    process.exit(exitCode === 0 ? 1 : exitCode)
  }, 10_000).unref()
  return { exitCode, report, reportPath }
}

export interface TargetSessionOptions {
  root?: string
  configFile?: string
  baseUrl?: string
  headed?: boolean
  edgePath?: string
}

export async function prepareHttpTarget(
  session: SessionContext,
  options: TargetSessionOptions,
): Promise<{ baseUrl: string; port?: number }> {
  let baseUrl: string
  let port: number | undefined
  if (options.baseUrl) {
    await probeBaseUrl(options.baseUrl)
    baseUrl = options.baseUrl
    try {
      const parsed = new URL(options.baseUrl)
      port = parsed.port ? Number(parsed.port) : undefined
    } catch {
      // baseUrl already probed as valid URL
    }
    session.reporter.setMeta({ baseUrl })
  } else {
    const handle = await startQaServer({
      cwd: session.cwd,
      root: options.root,
      configFile: options.configFile,
    })
    session.setServer(handle)
    if (session.signal.aborted) {
      await session.cleanup()
      throw new Error('QA 运行已被信号中断，已关闭临时服务器。')
    }
    session.reporter.setMeta({ serverUrl: handle.url, serverPort: handle.port, baseUrl: handle.url })
    baseUrl = handle.url
    port = handle.port
    console.log(`[slidecraft-qa] 临时服务器已就绪：${handle.url}`)
  }

  const browser = await launchEdge({
    edgePath: options.edgePath ?? session.config.edgePath,
    headed: options.headed,
  })
  session.setBrowser(browser)
  if (session.signal.aborted) {
    await session.cleanup()
    throw new Error('QA 运行已被信号中断，已关闭浏览器。')
  }
  return { baseUrl, port }
}

export function resolveOutDir(cwd: string, outDir?: string, commandSubdir?: string): string {
  const base = outDir ? path.resolve(cwd, outDir) : path.join(cwd, '.slidecraft-qa')
  return commandSubdir ? path.join(base, commandSubdir) : base
}
