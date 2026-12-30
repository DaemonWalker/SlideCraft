import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
import type { Browser } from 'playwright-core'

export class QaSetupError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'QaSetupError'
    this.code = code
  }
}

export interface LaunchEdgeOptions {
  edgePath?: string
  headed?: boolean
}

export function resolveExplicitEdgePath(edgePath?: string): string | undefined {
  return edgePath || process.env.SLIDECRAFT_EDGE_PATH || process.env.EDGE_PATH || undefined
}

export function candidateEdgePaths(): string[] {
  const paths: string[] = []
  if (process.platform === 'win32') {
    const bases = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA].filter(Boolean) as string[]
    for (const base of bases) paths.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'))
    paths.push('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
    paths.push('C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe')
  } else if (process.platform === 'darwin') {
    paths.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge')
  } else {
    paths.push('/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable')
  }
  return [...new Set(paths)]
}

export async function launchEdge(options: LaunchEdgeOptions = {}): Promise<Browser> {
  const headless = !options.headed
  const handleSignals = { handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false }
  const explicit = resolveExplicitEdgePath(options.edgePath)
  if (explicit) {
    const resolved = path.resolve(explicit)
    if (!fs.existsSync(resolved)) {
      throw new QaSetupError(
        'browser-path-invalid',
        `指定的 Edge 可执行文件不存在：${resolved}。请用 --edge-path 或环境变量 SLIDECRAFT_EDGE_PATH 指向有效的 msedge.exe。`,
      )
    }
    try {
      return await chromium.launch({ executablePath: resolved, headless, ...handleSignals })
    } catch (error) {
      throw new QaSetupError(
        'browser-launch-failed',
        `使用指定 Edge 路径启动失败（${resolved}）：${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }

  try {
    return await chromium.launch({ channel: 'msedge', headless, ...handleSignals })
  } catch {
    for (const candidate of candidateEdgePaths()) {
      if (!fs.existsSync(candidate)) continue
      try {
        return await chromium.launch({ executablePath: candidate, headless, ...handleSignals })
      } catch {
        // try next candidate
      }
    }
  }

  throw new QaSetupError(
    'browser-not-found',
    '未找到可用的 Microsoft Edge 浏览器（已尝试 msedge channel 与常见安装路径）。'
    + '请安装 Microsoft Edge，或通过 --edge-path <msedge.exe 路径> / 环境变量 SLIDECRAFT_EDGE_PATH 指定浏览器路径。',
  )
}

export async function probeBaseUrl(baseUrl: string, timeoutMs = 10_000): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(baseUrl, { signal: controller.signal, redirect: 'follow' })
    if (!response.ok) {
      throw new QaSetupError('base-url-unreachable', `--base-url 返回非成功状态 ${response.status}：${baseUrl}`)
    }
  } catch (error) {
    if (error instanceof QaSetupError) throw error
    throw new QaSetupError(
      'base-url-unreachable',
      `--base-url 不可达：${baseUrl}（${error instanceof Error ? error.message : String(error)}）。`
      + 'QA 不会自动改用其他端口或另起服务器；请确认外部服务已启动，或去掉 --base-url 使用内置临时服务器。',
    )
  } finally {
    clearTimeout(timer)
  }
}
