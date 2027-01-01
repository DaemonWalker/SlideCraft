import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = path.join(repoRoot, 'node_modules', '.cache', 'slidecraft-packages')
const force = process.argv.includes('--force')

const packages = [
  {
    name: '@slidecraft/core',
    dir: path.join(repoRoot, 'packages', 'core'),
    inputs: ['src', 'scripts', 'package.json', 'tsconfig.json', 'tsconfig.build.json', 'tsconfig.vite.json'],
    outputs: [
      'dist/index.js',
      'dist/index.d.ts',
      'dist/style.css',
      'dist/vite.js',
      'dist/vite.d.ts',
      'dist/styles/global.css',
      'dist/styles/themes/engineering-blueprint.css',
    ],
  },
  {
    name: '@slidecraft/qa',
    dir: path.join(repoRoot, 'packages', 'qa'),
    inputs: ['src', 'scripts', 'package.json', 'tsconfig.json', 'tsconfig.build.json'],
    outputs: [
      'dist/index.js',
      'dist/index.d.ts',
      'dist/cli.js',
      'dist/content-entry.js',
      'dist/module-graph.js',
      'dist/server.js',
      'dist/resolve-peer.js',
    ],
  },
]

const walkFiles = (target) => {
  if (!fs.existsSync(target)) return []
  const stat = fs.statSync(target)
  if (stat.isFile()) return [target]
  const out = []
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

const computeHash = (pkg) => {
  const hash = crypto.createHash('sha256')
  const files = pkg.inputs.flatMap((rel) => walkFiles(path.join(pkg.dir, rel))).sort()
  for (const file of files) {
    hash.update(path.relative(pkg.dir, file).replace(/\\/g, '/'))
    hash.update('\0')
    hash.update(fs.readFileSync(file))
    hash.update('\0')
  }
  return hash.digest('hex')
}

const stampFileFor = (pkg) => path.join(cacheDir, `${pkg.name.replace('/', '_')}.json`)
const outputsPresent = (pkg) => pkg.outputs.every((rel) => fs.existsSync(path.join(pkg.dir, rel)))

const ensurePackage = (pkg) => {
  const digest = computeHash(pkg)
  const stampFile = stampFileFor(pkg)
  if (!force && outputsPresent(pkg)) {
    try {
      const stamp = JSON.parse(fs.readFileSync(stampFile, 'utf8'))
      if (stamp.hash === digest) return false
    } catch {
      // missing or invalid stamp -> build
    }
  }
  console.log(`[build-packages] 构建 ${pkg.name}${force ? '（强制）' : '（源码或产物已变化）'}…`)
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const result = spawnSync(npmBin, ['run', 'build', '--workspace', pkg.name], {
    cwd: repoRoot,
    stdio: 'inherit',
  })
  if (result.status !== 0 || !outputsPresent(pkg)) {
    throw new Error(`[build-packages] ${pkg.name} 构建失败（退出码 ${result.status ?? 'unknown'}）`)
  }
  fs.mkdirSync(cacheDir, { recursive: true })
  fs.writeFileSync(stampFile, JSON.stringify({ hash: digest, builtAt: new Date().toISOString() }), 'utf8')
  return true
}

const built = []
for (const pkg of packages) {
  if (ensurePackage(pkg)) built.push(pkg.name)
}
if (built.length === 0) {
  console.log('[build-packages] core 与 qa dist 均为最新，跳过构建。')
}
