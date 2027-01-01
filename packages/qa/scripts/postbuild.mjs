import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDir = path.join(pkgDir, 'dist')

const walkFiles = (dir) => {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

for (const file of walkFiles(distDir)) {
  if (!file.endsWith('.d.ts')) continue
  const next = fs.readFileSync(file, 'utf8').replace(/(['"])(\.{1,2}\/[^'"\n]+?)\.ts\1/g, '$1$2.js$1')
  fs.writeFileSync(file, next, 'utf8')
}

for (const file of walkFiles(distDir)) {
  if (!/\.(?:js|d\.ts)$/.test(file)) continue
  const text = fs.readFileSync(file, 'utf8')
  if (/(?:from\s+|import\s*\(\s*)['"][^'"]+\.ts['"]/.test(text)) {
    throw new Error(`QA dist 残留 .ts 模块说明符：${path.relative(pkgDir, file)}`)
  }
}
