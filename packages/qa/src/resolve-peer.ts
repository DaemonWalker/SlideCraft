import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { QaPeerMissingError } from './errors.ts'

interface PackageJsonShape {
  name?: string
  main?: string
  module?: string
  exports?: unknown
}

const readPackageJson = (dir: string): PackageJsonShape | undefined => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')) as PackageJsonShape
  } catch {
    return undefined
  }
}

export const findQaPackageDir = (): string => {
  let dir = path.dirname(fileURLToPath(import.meta.url))
  while (true) {
    const pkg = readPackageJson(dir)
    if (pkg?.name === '@slidecraft/qa') return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('无法定位 @slidecraft/qa 包根目录')
}

const splitPackageSpecifier = (specifier: string): { packageName: string; subpath: string } => {
  const parts = specifier.split('/')
  const scoped = specifier.startsWith('@')
  const packageName = parts.slice(0, scoped ? 2 : 1).join('/')
  const rest = parts.slice(scoped ? 2 : 1)
  return { packageName, subpath: rest.length > 0 ? `./${rest.join('/')}` : '.' }
}

const pickEsmConditionTarget = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  for (const condition of ['module-sync', 'import', 'node', 'default']) {
    if (condition in record) {
      const found = pickEsmConditionTarget(record[condition])
      if (found) return found
    }
  }
  for (const [key, child] of Object.entries(record)) {
    if (key === 'types' || key === 'require' || key === 'browser') continue
    const found = pickEsmConditionTarget(child)
    if (found) return found
  }
  return undefined
}

const resolveSubpathFromPackage = (pkgDir: string, pkg: PackageJsonShape, subpath: string): string | undefined => {
  const exportsField = pkg.exports
  let target: string | undefined
  if (exportsField !== undefined) {
    if (typeof exportsField === 'string') {
      if (subpath === '.') target = exportsField
    } else if (exportsField && typeof exportsField === 'object' && !Array.isArray(exportsField)) {
      const record = exportsField as Record<string, unknown>
      if (subpath in record) target = pickEsmConditionTarget(record[subpath])
      else if (subpath === '.' && !Object.keys(record).some((key) => key.startsWith('.'))) {
        target = pickEsmConditionTarget(record)
      }
      if (!target && subpath !== '.') {
        for (const [pattern, value] of Object.entries(record)) {
          if (!pattern.includes('*')) continue
          const [prefix, suffix] = pattern.split('*')
          if (subpath.startsWith(prefix) && subpath.endsWith(suffix ?? '') && subpath.length >= (prefix.length + (suffix?.length ?? 0))) {
            const wildcard = subpath.slice(prefix.length, subpath.length - (suffix?.length ?? 0))
            const inner = pickEsmConditionTarget(value)
            if (inner) {
              target = inner.replace('*', wildcard)
              break
            }
          }
        }
      }
    }
  } else if (subpath === '.') {
    target = pkg.module ?? pkg.main
  }
  if (!target) return undefined
  const entry = path.resolve(pkgDir, target)
  return fs.existsSync(entry) ? entry : undefined
}

const findPackageDirForRequire = (req: NodeRequire, packageName: string, specifier: string): string | undefined => {
  try {
    const pkgJsonPath = req.resolve(`${packageName}/package.json`)
    return path.dirname(pkgJsonPath)
  } catch {
    // package exports may not expose ./package.json
  }
  const candidates = [specifier, packageName]
  for (const candidate of candidates) {
    try {
      const resolved = req.resolve(candidate)
      let dir = path.dirname(resolved)
      while (true) {
        const pkg = readPackageJson(dir)
        if (pkg?.name === packageName) return dir
        const parent = path.dirname(dir)
        if (parent === dir) break
        dir = parent
      }
    } catch {
      // try next candidate
    }
  }
  return undefined
}

const candidateBaseDirs = (cwd?: string): string[] => {
  const bases = [path.resolve(cwd ?? process.cwd())]
  const qaDir = findQaPackageDir()
  if (!bases.includes(qaDir)) bases.push(qaDir)
  return bases
}

export const importPeerModule = async <T = Record<string, unknown>>(specifier: string, cwd?: string): Promise<T> => {
  const { packageName } = splitPackageSpecifier(specifier)
  const errors: unknown[] = []
  for (const base of candidateBaseDirs(cwd)) {
    try {
      const entry = resolvePeerEsmPathFromSingleBase(specifier, base)
      return await import(pathToFileURL(entry).href) as T
    } catch (error) {
      errors.push(error)
    }
  }
  const detail = errors.map((e) => (e instanceof Error ? e.message : String(e))).filter(Boolean).slice(-2).join(' | ')
  throw new QaPeerMissingError(
    packageName,
    `无法从消费工程 ${path.resolve(cwd ?? process.cwd())} 或 QA 上下文加载 peer 依赖 ${specifier}。请执行 npm install -D ${packageName}。${detail ? ` 底层错误：${detail}` : ''}`,
  )
}

const resolvePeerEsmPathFromSingleBase = (specifier: string, base: string): string => {
  const { packageName, subpath } = splitPackageSpecifier(specifier)
  const req = createRequire(path.join(base, 'package.json'))
  const pkgDir = findPackageDirForRequire(req, packageName, specifier)
  if (!pkgDir) throw new Error(`未找到包目录 ${packageName}`)
  const pkg = readPackageJson(pkgDir)
  if (!pkg) throw new Error(`无法读取 ${packageName}/package.json`)
  const entry = resolveSubpathFromPackage(pkgDir, pkg, subpath)
  if (!entry) throw new Error(`${packageName} 未找到子路径 ${subpath} 的 ESM 入口`)
  return entry
}

export const resolvePeerPackageRoot = (packageName: string, cwd?: string): string | undefined => {
  for (const base of candidateBaseDirs(cwd)) {
    try {
      const req = createRequire(path.join(base, 'package.json'))
      const pkgDir = findPackageDirForRequire(req, packageName, packageName)
      if (pkgDir && readPackageJson(pkgDir)?.name === packageName) {
        return fs.realpathSync(pkgDir)
      }
    } catch {
      // try next base
    }
  }
  return undefined
}
