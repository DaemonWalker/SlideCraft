import fs from 'node:fs/promises'
import path from 'node:path'
import type { ProbeBaselineFile } from './baseline.ts'

export const readBaselineFile = async (file: string): Promise<ProbeBaselineFile> => {
  const raw = await fs.readFile(file, 'utf8')
  const parsed = JSON.parse(raw) as ProbeBaselineFile
  if (!parsed || parsed.version !== 1 || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error(`基线 JSON 格式不正确（需要 version: 1 与 entries 对象）：${file}`)
  }
  return parsed
}

export const writeBaselineFileAtomic = async (file: string, data: ProbeBaselineFile, signal?: AbortSignal): Promise<boolean> => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmpFile = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`)
  try {
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2) + '\n', 'utf8')
    if (signal?.aborted) return false
    await fs.rename(tmpFile, file)
    return true
  } finally {
    await fs.rm(tmpFile, { force: true }).catch(() => undefined)
  }
}
