import { realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ViteDevServer } from 'vite'
import { detachViteSignalHooks, findCoreRoot, snapshotProcessSignalHooks } from '../server.ts'
import { QaPeerMissingError } from '../errors.ts'
import { REPO_ROOT } from './constants.ts'

export const PEER_PACKAGE_NAMES = new Set(['vite', '@vitejs/plugin-vue', '@slidecraft/core', 'vue'])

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
