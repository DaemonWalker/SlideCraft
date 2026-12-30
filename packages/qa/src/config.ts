import fs from 'node:fs'
import path from 'node:path'
import type { QaConfig } from './types.ts'

export const DEFAULT_CONFIG_FILE = 'slidecraft.qa.config.ts'

export function findQaConfigFile(cwd: string, explicit?: string): string | undefined {
  if (explicit) return path.resolve(cwd, explicit)
  const candidate = path.join(cwd, DEFAULT_CONFIG_FILE)
  return fs.existsSync(candidate) ? candidate : undefined
}

export async function loadQaConfig(options: { cwd?: string; configFile?: string } = {}): Promise<{ config: QaConfig; path?: string }> {
  const cwd = path.resolve(options.cwd ?? process.cwd())
  const file = findQaConfigFile(cwd, options.configFile)
  if (!file) return { config: {} }
  if (!fs.existsSync(file)) throw new Error(`找不到 QA 配置文件：${file}`)

  const { loadConfigFromFile } = await import('vite')
  const loaded = await loadConfigFromFile({ command: 'serve', mode: 'development' }, file, cwd)
  if (!loaded) throw new Error(`无法加载 QA 配置：${file}`)
  const config = (loaded.config ?? {}) as QaConfig
  return { config, path: file }
}
