import type { Browser, BrowserContext } from 'playwright-core'
import { launchEdge, probeBaseUrl, QaSetupError } from './browser.ts'
import { resolveViteConfigFile, startQaServer, type QaServerHandle } from './server.ts'
import { QaReporter } from './reporter.ts'
import { validateQaConfig } from './config.ts'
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
  setPhase: (phase: string) => void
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
    locales: Array.isArray(opts.locales) ? opts.locales : [],
    config: opts.config,
  })
  const abortController = new AbortController()
  let serverHandle: QaServerHandle | undefined
  let closingServer: QaServerHandle | undefined
  let browser: Browser | undefined
  let closingBrowser: Browser | undefined
  let browserClosePromise: Promise<void> | null = null
  let serverClosePromise: Promise<void> | null = null
  const contextClosePromises = new Map<BrowserContext, Promise<void>>()
  const contexts: BrowserContext[] = []
  let cleanupChain: Promise<void> = Promise.resolve()
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  let cleanupFailureReported = false

  const runCleanup = async () => {
    const firstWave: Array<Promise<unknown>> = []
    const waveContexts = contexts.slice()
    for (const context of waveContexts) {
      let closePromise = contextClosePromises.get(context)
      if (!closePromise) {
        closePromise = Promise.resolve().then(() => context.close())
        contextClosePromises.set(context, closePromise)
      }
      firstWave.push(closePromise)
    }
    if (serverHandle && serverHandle !== closingServer) {
      closingServer = serverHandle
      const targetServer = serverHandle
      serverClosePromise = Promise.resolve().then(() => targetServer.close())
    }
    if (serverClosePromise) firstWave.push(serverClosePromise)

    const firstResults = await Promise.allSettled(firstWave)

    if (browser && browser !== closingBrowser) {
      closingBrowser = browser
      const targetBrowser = browser
      browserClosePromise = Promise.resolve().then(() => targetBrowser.close())
    }
    const browserResults = browserClosePromise
      ? await Promise.allSettled([browserClosePromise])
      : []

    const results = [...firstResults, ...browserResults]
    waveContexts.forEach((context, index) => {
      if (firstResults[index]?.status === 'rejected') contextClosePromises.delete(context)
    })
    if (browserClosePromise && browserResults[0]?.status === 'rejected') {
      browserClosePromise = null
      closingBrowser = undefined
    }
    if (serverClosePromise && firstWave.includes(serverClosePromise)) {
      const serverIdx = firstWave.indexOf(serverClosePromise)
      if (firstResults[serverIdx]?.status === 'rejected') {
        serverClosePromise = null
        closingServer = undefined
      }
    }
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
    if (failures.length > 0) {
      session.cleanupDone = false
      const reasons = failures.map((f) => (f.reason instanceof Error ? f.reason.message : String(f.reason)))
      console.error(`[slidecraft-qa] 资源清理未全部成功：${reasons.join('; ')}`)
      if (!cleanupFailureReported) {
        cleanupFailureReported = true
        reporter.addIssue({
          rule: 'cleanup-failed',
          severity: 'error',
          phase: opts.command,
          message: `部分资源关闭失败（${failures.length} 项）：${reasons.join('; ')}`,
          details: { reasons },
        }, { bypassRules: true })
      }
    } else {
      session.cleanupDone = true
    }
  }

  const session: SessionContext = {
    command: opts.command,
    cwd: opts.cwd,
    outDir: opts.outDir,
    config: opts.config ?? {},
    reporter,
    signal: abortController.signal,
    cleanupDone: false,
    setPhase: (phase) => { reporter.phase = phase },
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

  let interruptedIssueAdded = false
  const noteInterrupted = () => {
    reporter.markInterrupted()
    if (interruptedIssueAdded) return
    interruptedIssueAdded = true
    reporter.addIssue({
      severity: 'info',
      rule: 'interrupted',
      phase: opts.command,
      message: `检查被信号 ${session.interruptedSignal ?? 'SIGINT'} 中断，资源已清理。`,
    }, { bypassRules: true })
  }

  try {
    let configErrorMessage: string | undefined
    try {
      validateQaConfig(opts.config ?? {})
    } catch (error) {
      configErrorMessage = error instanceof Error ? error.message : String(error)
    }
    if (configErrorMessage !== undefined) {
      if (opts.command === 'visual') {
        reporter.coverage = { reducedMotionSkipped: true, reducedMotionSkipReason: 'qa-config-invalid' }
      }
      reporter.addIssue({
        severity: 'error',
        rule: 'qa-config-invalid',
        phase: opts.command,
        message: configErrorMessage,
        details: { failureStage: 'session-config-validation', originalError: configErrorMessage },
      }, { bypassRules: true })
    } else {
      await body(session)
      if (session.signal.aborted) noteInterrupted()
    }
  } catch (error) {
    if (session.signal.aborted) {
      noteInterrupted()
    } else if (error instanceof QaSetupError) {
      reporter.addIssue({
        severity: 'error',
        rule: error.code,
        phase: opts.command,
        message: error.message,
        details: error.stack ? { stack: error.stack.slice(0, 2000) } : undefined,
      }, { bypassRules: true })
    } else {
      reporter.addIssue({
        severity: 'error',
        rule: 'qa-exception',
        phase: reporter.phase,
        message: error instanceof Error ? error.message : String(error),
        details: error instanceof Error && error.stack ? { stack: error.stack.slice(0, 2000) } : undefined,
      }, { bypassRules: true })
    }
  } finally {
    try {
      await session.cleanup()
    } catch (error) {
      reporter.addIssue({
        rule: 'cleanup-failed',
        severity: 'error',
        phase: opts.command,
        message: `资源清理异常：${error instanceof Error ? error.message : String(error)}`,
      }, { bypassRules: true })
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
  const report = reporter.buildReport()
  const reportPath = await reporter.write(report)
  reporter.printSummary(reportPath, report)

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
  viteConfigFile?: string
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
      configFile: resolveViteConfigFile(options, session.cwd),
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

