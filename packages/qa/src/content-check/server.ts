import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import type { PluginOption, ViteDevServer } from 'vite'
import { detachViteSignalHooks, findCoreRoot, loadVuePlugin, snapshotProcessSignalHooks } from '../server.ts'
import { importPeerModule } from '../resolve-peer.ts'

export const PEER_PACKAGE_NAMES = new Set([
  'vite',
  '@vitejs/plugin-vue',
  '@slidecraft/core',
  'vue',
  '@vue/compiler-sfc',
  '@vue/server-renderer',
])

export const createContentCheckServer = async (
  root = process.cwd(),
  options: { extraAllow?: string[]; cwd?: string } = {},
): Promise<ViteDevServer> => {
  const resolvedRoot = path.resolve(root)
  const { createServer } = await importPeerModule<typeof import('vite')>('vite', options.cwd ?? root)
  const vue = await loadVuePlugin(options.cwd ?? root)
  const { attachmentLimits } = await importPeerModule<{
    attachmentLimits: (options?: Record<string, unknown>) => PluginOption
  }>('@slidecraft/core/vite', options.cwd ?? root)

  const allowSet = new Set<string>()
  const addAllow = (dir: string | undefined) => {
    if (!dir) return
    const resolved = path.resolve(dir)
    allowSet.add(resolved)
    try {
      allowSet.add(fs.realpathSync(resolved))
    } catch {
      // non-existent allow entry is ignored by realpath resolution
    }
  }
  addAllow(resolvedRoot)
  if (options.cwd) addAllow(options.cwd)
  for (const extra of options.extraAllow ?? []) addAllow(extra)
  addAllow(os.tmpdir())
  addAllow(findCoreRoot(options.cwd ?? root) ?? findCoreRoot(resolvedRoot))
  const allow = [...allowSet]
  const signalSnapshot = snapshotProcessSignalHooks()
  try {
    const server = await createServer({
      root: resolvedRoot,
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
