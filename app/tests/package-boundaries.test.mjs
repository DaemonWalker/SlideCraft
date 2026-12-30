import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { findForbiddenModules } from '../scripts/module-graph-guard.ts'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(testsDir, '..')
const repoRoot = path.resolve(appRoot, '..')

const toPosix = (value) => value.replace(/\\/g, '/')

const walkFiles = async (dir, extensions) => {
  const result = []
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      result.push(...await walkFiles(full, extensions))
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      result.push(full)
    }
  }
  return result
}

const extractSpecifiers = (source) => {
  const specifiers = []
  const patterns = [
    /\bimport\s+(?:type\s+)?[^'"]*?\s+from\s+['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bimport\s+['"]([^'"]+)['"]/g,
    /\bexport\s+[^'"]*?\s+from\s+['"]([^'"]+)['"]/g,
    /@import\s+['"]([^'"]+)['"]/g,
  ]
  for (const pattern of patterns) {
    let match
    while ((match = pattern.exec(source)) !== null) specifiers.push(match[1])
  }
  return specifiers
}

test('core 包源码与 package.json 不反向依赖课件 decks、app 外壳、showcase 或 QA', async () => {
  const coreDir = path.join(repoRoot, 'packages', 'core')
  const corePackage = JSON.parse(await fs.readFile(path.join(coreDir, 'package.json'), 'utf-8'))
  const allDeclared = Object.keys({
    ...corePackage.dependencies,
    ...corePackage.peerDependencies,
    ...corePackage.devDependencies,
  })
  for (const forbidden of ['@slidecraft/qa', 'playwright', 'playwright-core']) {
    assert.ok(!allDeclared.includes(forbidden), `core package.json 不得声明 ${forbidden}`)
  }

  const files = await walkFiles(path.join(coreDir, 'src'), ['.ts', '.vue', '.css'])
  assert.ok(files.length > 50, '应扫描到完整 core 源码文件集')
  const violations = []
  for (const file of files) {
    const source = await fs.readFile(file, 'utf-8')
    for (const specifier of extractSpecifiers(source)) {
      const normalized = toPosix(specifier)
      const resolved = normalized.startsWith('.')
        ? toPosix(path.resolve(path.dirname(file), normalized.split('?')[0]))
        : normalized
      if (
        resolved.includes('/decks/') ||
        resolved.includes('/app/') ||
        resolved.includes('/packages/qa/') ||
        normalized.includes('@slidecraft/qa') ||
        normalized.includes('playwright') ||
        normalized.includes('ShowcaseApp') ||
        normalized.includes('src/showcase')
      ) {
        violations.push(`${file} -> ${specifier}`)
      }
    }
  }
  assert.deepEqual(violations, [], `core 存在越界引用：\n${violations.join('\n')}`)
})

test('demo、blueprint 与外部示例只经公共入口消费 core，不深层导入仓库内部', async () => {
  const deckDirs = [
    path.join(repoRoot, 'decks', 'demo'),
    path.join(repoRoot, 'decks', 'blueprint'),
    path.join(repoRoot, 'examples', 'external-minimal', 'src'),
    path.join(repoRoot, 'examples', 'external-blueprint', 'src'),
  ]
  const allowedBare = new Set(['@slidecraft/core', 'vue', '@lucide/vue'])
  const violations = []

  for (const deckDir of deckDirs) {
    const files = await walkFiles(deckDir, ['.ts', '.vue'])
    assert.ok(files.length > 0, `目录应有源码：${deckDir}`)
    for (const file of files) {
      const source = await fs.readFile(file, 'utf-8')
      for (const specifier of extractSpecifiers(source)) {
        const normalized = toPosix(specifier)
        if (normalized.startsWith('.')) {
          const target = path.resolve(path.dirname(file), normalized.split('?')[0])
          const rel = path.relative(deckDir, target)
          if (rel.startsWith('..') || path.isAbsolute(rel)) {
            violations.push(`${file} 相对导入越出课件目录 -> ${specifier}`)
          }
          if (normalized.includes('packages/core') || normalized.includes('/core/') || normalized.includes('/components/')) {
            violations.push(`${file} 包含框架深层导入 -> ${specifier}`)
          }
        } else {
          const base = normalized.split('/').slice(0, normalized.startsWith('@') ? 2 : 1).join('/')
          if (!allowedBare.has(normalized) && !allowedBare.has(base) && !normalized.startsWith('node:')) {
            violations.push(`${file} 非预期裸导入 -> ${specifier}`)
          }
        }
      }
    }
  }
  assert.deepEqual(violations, [], `课件存在深层或非公共导入：\n${violations.join('\n')}`)
})

test('模块图策略函数正负向用例：普通构建拒绝 showcase/QA，展示站构建仍拒绝 QA', () => {
  const cleanCore = [
    'D:/workspace/SlideCraft/packages/core/src/index.ts',
    'D:/workspace/SlideCraft/packages/core/src/App.vue',
    'D:/workspace/SlideCraft/node_modules/vue/dist/vue.runtime.esm-bundler.js',
  ]
  assert.deepEqual(findForbiddenModules(cleanCore, { isShowcaseMode: false }), [])

  assert.equal(findForbiddenModules([...cleanCore, 'D:/x/app/src/showcase/ShowcaseApp.vue'], { isShowcaseMode: false }).length, 1)
  assert.equal(findForbiddenModules(['D:/x/packages/core/src/App.vue', 'D:/x/packages/qa/src/cli.ts'], { isShowcaseMode: false }).length, 1)
  assert.equal(findForbiddenModules(['D:/x/node_modules/playwright-core/index.js'], { isShowcaseMode: true }).length, 1)
  assert.equal(findForbiddenModules(['D:/x/node_modules/playwright/index.mjs'], { isShowcaseMode: true }).length, 1)
  // showcase build itself may include showcase modules
  assert.deepEqual(findForbiddenModules(['D:/x/app/src/showcase/ShowcaseApp.vue'], { isShowcaseMode: true }), [])
})

test('真实课件 Vite 构建的 Rollup 模块图不含 showcase/QA，且只包含一个 Vue 运行时模块', async () => {
  const outDir = path.join(appRoot, '.verification', `graph-build-${process.pid}-${Date.now()}`)
  const moduleIds = new Set()
  const capturePlugin = () => ({
    name: 'test:capture-module-graph',
    generateBundle(_options, bundle) {
      for (const id of this.getModuleIds()) moduleIds.add(id)
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') {
          for (const id of Object.keys(item.modules)) moduleIds.add(id)
        }
      }
    },
  })

  try {
    await build({
      root: appRoot,
      configFile: path.join(appRoot, 'vite.config.ts'),
      logLevel: 'error',
      plugins: [capturePlugin()],
      build: {
        outDir,
        emptyOutDir: true,
      },
    })
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }

  const ids = [...moduleIds].map(toPosix)
  assert.ok(ids.some((id) => id.includes('/packages/core/src/App.vue')), '模块图应包含 packages/core 的 App.vue')
  assert.ok(ids.some((id) => id.includes('/decks/demo/')), '模块图应包含外置 decks/demo 页面')
  assert.deepEqual(findForbiddenModules(ids, { isShowcaseMode: false }), [])
  assert.ok(!ids.some((id) => id.includes('/src/showcase/')), '普通构建不应包含任何 src/showcase 模块')

  const vueRuntimeModules = ids.filter((id) => id.includes('/vue/dist/vue.runtime.esm-bundler.js'))
  assert.equal(new Set(vueRuntimeModules).size, 1, `应只有唯一 Vue 运行时模块，实际：${vueRuntimeModules.join(', ')}`)
})
