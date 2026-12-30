import fs from 'node:fs'
import path from 'node:path'
import type { QaConfig } from './types.ts'

export const DEFAULT_CONFIG_FILE = 'slidecraft.qa.config.ts'
export const SUPPORTED_QA_LOCALES = ['zh-CN', 'ja', 'en'] as const
const RULE_SETTINGS = ['error', 'warning', 'info', 'off']

export class QaConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QaConfigError'
  }
}

const isPlainRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

export function validateQaConfig(config: unknown): QaConfig {
  if (!isPlainRecord(config)) {
    throw new QaConfigError('config 根节点必须是普通对象（非 null、非数组）。')
  }
  if (config.locales !== undefined) {
    if (!Array.isArray(config.locales) || config.locales.length === 0) {
      throw new QaConfigError('config.locales 若提供必须是非空语言数组（可选 zh-CN、ja、en）。')
    }
    const seen = new Set<string>()
    for (let i = 0; i < config.locales.length; i += 1) {
      const item = config.locales[i]
      if (typeof item !== 'string' || !(SUPPORTED_QA_LOCALES as readonly string[]).includes(item)) {
        throw new QaConfigError(`config.locales[${i}] 值不合法：${JSON.stringify(item)}（仅支持 zh-CN、ja、en）。`)
      }
      if (seen.has(item)) {
        throw new QaConfigError(`config.locales[${i}] 重复语言：${item}。`)
      }
      seen.add(item)
    }
  }
  if (config.rules !== undefined) {
    if (!isPlainRecord(config.rules)) {
      throw new QaConfigError('config.rules 若提供必须是对象（rule -> error/warning/info/off）。')
    }
    for (const [key, value] of Object.entries(config.rules)) {
      if (typeof value !== 'string' || !RULE_SETTINGS.includes(value)) {
        throw new QaConfigError(`config.rules.${key} 取值不合法：${JSON.stringify(value)}（仅支持 error、warning、info、off）。`)
      }
    }
  }
  if (config.settleTimeoutMs !== undefined) {
    if (typeof config.settleTimeoutMs !== 'number' || !Number.isFinite(config.settleTimeoutMs) || config.settleTimeoutMs <= 0) {
      throw new QaConfigError(`config.settleTimeoutMs 必须是 > 0 的有限数字，收到：${JSON.stringify(config.settleTimeoutMs)}。`)
    }
  }
  for (const key of ['typography', 'sheets', 'snapshot'] as const) {
    if (config[key] !== undefined && !isPlainRecord(config[key])) {
      throw new QaConfigError(`config.${key} 若提供必须是普通对象。`)
    }
  }
  if (config.probes !== undefined && !Array.isArray(config.probes)) {
    throw new QaConfigError('config.probes 若提供必须是探针配置数组。')
  }
  return config as QaConfig
}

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
  const config = validateQaConfig(loaded.config ?? {})
  return { config, path: file }
}
