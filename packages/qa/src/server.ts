import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ViteDevServer } from 'vite'

export async function allocateOsPort(): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address()
      const port = addr && typeof addr !== 'string' ? addr.port : 0
      srv.close(() => (port ? resolve(port) : reject(new Error('无法分配系统空闲端口'))))
    })
  })
}

export interface QaServerHandle {
  server: ViteDevServer
  url: string
  port: number
  rootDir: string
  close: () => Promise<void>
}

const findRepoRoot = () => fileURLToPath(new URL('../../../', import.meta.url))

const findCoreRoot = (): string | undefined => {
  try {
    const resolved = import.meta.resolve('@slidecraft/core/vite')
    let dir = path.dirname(fs.realpathSync(fileURLToPath(resolved)))
    while (dir !== path.dirname(dir)) {
      if (path.basename(dir) === 'core' && fs.existsSync(path.join(dir, 'package.json'))) return dir
      dir = path.dirname(dir)
    }
  } catch {
    return undefined
  }
  return undefined
}

export function resolveViteRoot(cwd: string, explicitRoot?: string): string {
  if (explicitRoot) return path.resolve(cwd, explicitRoot)
  const resolvedCwd = path.resolve(cwd)
  if (fs.existsSync(path.join(resolvedCwd, 'index.html'))) return resolvedCwd
  const appDir = path.join(resolvedCwd, 'app')
  if (fs.existsSync(path.join(appDir, 'index.html'))) return appDir
  return resolvedCwd
}

export function getViteServerUrl(server: ViteDevServer): { url: string; port: number } {
  const address = server.httpServer?.address()
  if (!address || typeof address === 'string') {
    throw new Error('Vite server 未暴露 TCP 监听地址。')
  }
  const port = address.port
  const base = server.config.base
  const pathname = base && base !== './' && base.startsWith('/') ? base : '/'
  return { url: `http://127.0.0.1:${port}${pathname}`, port }
}

export function snapshotProcessSignalHooks() {
  return {
    sigint: new Set(process.listeners('SIGINT')),
    sigterm: new Set(process.listeners('SIGTERM')),
    stdinEnd: new Set(process.stdin.listeners('end')),
  }
}

export function detachViteSignalHooks(snapshot: ReturnType<typeof snapshotProcessSignalHooks>) {
  for (const listener of process.listeners('SIGTERM')) {
    if (!snapshot.sigterm.has(listener)) process.off('SIGTERM', listener)
  }
  for (const listener of process.listeners('SIGINT')) {
    if (!snapshot.sigint.has(listener)) process.off('SIGINT', listener)
  }
  for (const listener of process.stdin.listeners('end')) {
    if (!snapshot.stdinEnd.has(listener)) process.stdin.off('end', listener as (...args: unknown[]) => void)
  }
  try {
    process.stdin.pause()
    process.stdin.unref?.()
  } catch {
    // stdin may be unavailable
  }
}

export async function startQaServer(options: { cwd?: string; root?: string; configFile?: string } = {}): Promise<QaServerHandle> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const rootDir = resolveViteRoot(cwd, options.root)
  if (!fs.existsSync(rootDir)) {
    throw new Error(`指定的 Vite root 目录不存在：${rootDir}`)
  }

  const { createServer } = await import('vite')
  let server: ViteDevServer | undefined
  try {
    const candidateConfig = options.configFile
      ? path.resolve(cwd, options.configFile)
      : ['vite.config.ts', 'vite.config.mts', 'vite.config.mjs', 'vite.config.js']
          .map((name) => path.join(rootDir, name))
          .find((p) => fs.existsSync(p))

    const allow = [rootDir, cwd, findRepoRoot(), os.tmpdir(), findCoreRoot()].filter(Boolean) as string[]
    const signalSnapshot = snapshotProcessSignalHooks()
    server = await createServer({
      root: rootDir,
      configFile: candidateConfig ?? false,
      logLevel: 'error',
      appType: 'spa',
      ...(candidateConfig ? {} : {
        plugins: [
          (await import('@vitejs/plugin-vue')).default(),
          (await import('@slidecraft/core/vite')).attachmentLimits(),
        ],
      }),
      resolve: { dedupe: ['vue'] },
      server: {
        host: '127.0.0.1',
        port: 0,
        strictPort: false,
        hmr: false,
        fs: { allow },
      },
    })
    detachViteSignalHooks(signalSnapshot)
    const osPort = await allocateOsPort()
    await server.listen(osPort)
    const { url, port } = getViteServerUrl(server)
    const closing = server
    let closed = false
    return {
      server: closing,
      url,
      port,
      rootDir,
      close: async () => {
        if (closed) return
        closed = true
        await closing.close()
      },
    }
  } catch (error) {
    if (server) await server.close().catch(() => undefined)
    throw error
  }
}
