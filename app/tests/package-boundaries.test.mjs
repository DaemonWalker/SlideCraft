import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { build } from 'vite'
import { findForbiddenModules } from '@slidecraft/qa/module-graph'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(testsDir, '..')
const repoRoot = path.resolve(appRoot, '..')
const coreDir = path.join(repoRoot, 'packages', 'core')
const coreSrcDir = path.join(coreDir, 'src')
const corePackage = JSON.parse(await fs.readFile(path.join(coreDir, 'package.json'), 'utf-8'))

const toPosix = (value) => value.replace(/\\/g, '/')

const isPathInside = (parentDir, targetPath) => {
  const rel = path.relative(parentDir, targetPath)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
}

const stripQueryHash = (specifier) => specifier.split(/[?#]/)[0]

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

const extractSpecifiers = (source, filename = 'module.ts') => {
  let code = source
  let scriptKind = ts.ScriptKind.TS
  if (filename.endsWith('.vue')) {
    code = [...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
      .map((match) => match[1])
      .join('\n')
    scriptKind = ts.ScriptKind.TS
  } else if (filename.endsWith('.tsx')) {
    scriptKind = ts.ScriptKind.TSX
  } else if (filename.endsWith('.jsx')) {
    scriptKind = ts.ScriptKind.JSX
  } else if (filename.endsWith('.js') || filename.endsWith('.mjs') || filename.endsWith('.cjs')) {
    scriptKind = ts.ScriptKind.JS
  }

  const sourceFile = ts.createSourceFile(filename, code, ts.ScriptTarget.Latest, true, scriptKind)
  const specifiers = []
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        specifiers.push(node.moduleSpecifier.text)
      }
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
        specifiers.push(node.argument.literal.text)
      }
    } else if (ts.isCallExpression(node)) {
      const isDynamicImport = node.expression.kind === ts.SyntaxKind.ImportKeyword
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require'
      if ((isDynamicImport || isRequire) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
        specifiers.push(node.arguments[0].text)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return specifiers
}

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const matchesSubpathPattern = (pattern, subpath) => {
  const regex = new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`)
  return regex.test(subpath)
}

const findCoreExportKey = (specifier) => {
  for (const key of Object.keys(corePackage.exports || {})) {
    if (typeof key !== 'string' || !key.startsWith('.')) continue
    const fullPattern = key === '.' ? '@slidecraft/core' : `@slidecraft/core/${key.slice(2)}`
    if (matchesSubpathPattern(fullPattern, specifier)) return key
  }
  return null
}

const isAllowedCorePublicImport = (specifier) => {
  const key = findCoreExportKey(specifier)
  return key !== null && (key === '.' || key.startsWith('./styles/'))
}

const isAllowedVueImport = (specifier) => specifier === 'vue' || specifier === 'vue/jsx-runtime'

const isCoreForbiddenBare = (specifier) =>
  specifier === 'decks' ||
  specifier.startsWith('decks/') ||
  specifier === 'app' ||
  specifier.startsWith('app/') ||
  specifier === 'showcase' ||
  specifier.startsWith('showcase/') ||
  specifier === '@slidecraft/qa' ||
  specifier.startsWith('@slidecraft/qa/') ||
  specifier === 'playwright' ||
  specifier.startsWith('playwright/') ||
  specifier === 'playwright-core' ||
  specifier.startsWith('playwright-core/') ||
  specifier.includes('playwright')

const collectCoreImportViolations = (source, file) => {
  const violations = []
  for (const specifier of extractSpecifiers(source, file)) {
    const normalized = toPosix(specifier)
    if (normalized.startsWith('.')) {
      const resolved = path.resolve(path.dirname(file), stripQueryHash(specifier))
      if (!isPathInside(coreDir, resolved)) {
        violations.push(`${toPosix(file)} 相对导入越出 packages/core -> ${specifier}`)
      }
      if (normalized.includes('ShowcaseApp') || normalized.includes('showcase')) {
        violations.push(`${toPosix(file)} 引用 showcase -> ${specifier}`)
      }
    } else if (normalized.startsWith('node:') || normalized.startsWith('virtual:')) {
      continue
    } else {
      const allowed =
        normalized === 'vue' ||
        normalized === '@lucide/vue' ||
        normalized === 'vite' ||
        normalized.startsWith('vite/')
      if (!allowed || isCoreForbiddenBare(normalized) || normalized.startsWith('/')) {
        violations.push(`${toPosix(file)} 非预期或反向依赖裸导入 -> ${specifier}`)
      }
    }
  }
  return violations
}

const collectDeckImportViolations = (source, file, rootDir) => {
  const violations = []
  for (const specifier of extractSpecifiers(source, file)) {
    if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(file), stripQueryHash(specifier))
      if (!isPathInside(rootDir, target)) {
        violations.push(`${toPosix(file)} 相对导入越出课件目录 -> ${specifier}`)
      }
    } else if (specifier.startsWith('node:')) {
      continue
    } else if (
      !isAllowedCorePublicImport(specifier) &&
      !isAllowedVueImport(specifier) &&
      specifier !== '@lucide/vue'
    ) {
      violations.push(`${toPosix(file)} 非预期裸导入或非公开子路径 -> ${specifier}`)
    }
  }
  return violations
}

const collectTemplatesImportViolations = (source, file, rootDir) => {
  const violations = []
  for (const specifier of extractSpecifiers(source, file)) {
    if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(file), stripQueryHash(specifier))
      if (!isPathInside(rootDir, target)) {
        violations.push(`${toPosix(file)} 相对导入越出 templates/slides -> ${specifier}`)
      }
    } else if (
      !isAllowedCorePublicImport(specifier) &&
      !isAllowedVueImport(specifier) &&
      specifier !== '@lucide/vue'
    ) {
      violations.push(`${toPosix(file)} 非预期裸导入或非公开子路径 -> ${specifier}`)
    }
  }
  return violations
}

const collectAppImportViolations = (source, file, rootDir) => {
  const violations = []
  const decksDir = path.join(repoRoot, 'decks')
  for (const specifier of extractSpecifiers(source, file)) {
    if (specifier.startsWith('.')) {
      const target = path.resolve(path.dirname(file), stripQueryHash(specifier))
      const insideDecksChild = (() => {
        if (!isPathInside(decksDir, target) || target === decksDir) return false
        const firstSegment = path.relative(decksDir, target).split(path.sep)[0]
        return Boolean(firstSegment && firstSegment !== '..')
      })()
      if (!isPathInside(rootDir, target) && !insideDecksChild) {
        violations.push(`${toPosix(file)} 相对导入越出 app/src 与 decks/<课件> 范围 -> ${specifier}`)
      }
    } else if (
      !isAllowedCorePublicImport(specifier) &&
      !isAllowedVueImport(specifier) &&
      specifier !== '@lucide/vue'
    ) {
      violations.push(`${toPosix(file)} 非预期裸导入或禁用子路径 -> ${specifier}`)
    }
  }
  return violations
}

const collectMissingPackageTargets = (pkgDir, pkgJson) => {
  const missing = []
  const visitExports = (value) => {
    if (typeof value === 'string') {
      if (!existsSync(path.resolve(pkgDir, value))) missing.push(value)
    } else if (value && typeof value === 'object') {
      for (const child of Object.values(value)) visitExports(child)
    }
  }
  visitExports(pkgJson.exports)
  if (typeof pkgJson.bin === 'string') {
    if (!existsSync(path.resolve(pkgDir, pkgJson.bin))) missing.push(pkgJson.bin)
  } else if (pkgJson.bin && typeof pkgJson.bin === 'object') {
    for (const target of Object.values(pkgJson.bin)) {
      if (!existsSync(path.resolve(pkgDir, target))) missing.push(target)
    }
  }
  return missing
}

test('core 包源码与 package.json 不反向依赖课件 decks、app 外壳、showcase 或 QA', async () => {
  const allDeclared = Object.keys({
    ...corePackage.dependencies,
    ...corePackage.peerDependencies,
    ...corePackage.devDependencies,
  })
  for (const forbidden of ['@slidecraft/qa', 'playwright', 'playwright-core']) {
    assert.ok(!allDeclared.includes(forbidden), `core package.json 不得声明 ${forbidden}`)
  }

  const files = await walkFiles(coreSrcDir, ['.ts', '.vue'])
  assert.ok(files.length > 50, '应扫描到完整 core 源码文件集')
  const violations = []
  for (const file of files) {
    const source = await fs.readFile(file, 'utf-8')
    violations.push(...collectCoreImportViolations(source, file))
  }
  assert.deepEqual(violations, [], `core 存在越界引用：\n${violations.join('\n')}`)
})

test('demo、blueprint 与外部示例只经公共入口消费 core，不深层导入仓库内部', async () => {
  const decksRoot = path.join(repoRoot, 'decks')
  const deckEntries = await fs.readdir(decksRoot, { withFileTypes: true })
  const deckDirs = []
  for (const entry of deckEntries) {
    if (!entry.isDirectory()) continue
    const full = path.join(decksRoot, entry.name)
    const files = await walkFiles(full, ['.ts', '.vue'])
    if (files.length > 0) deckDirs.push(full)
  }
  for (const required of [path.join(decksRoot, 'demo'), path.join(decksRoot, 'blueprint')]) {
    assert.ok(deckDirs.includes(required), `动态 decks/* 枚举应包含 ${toPosix(required)}`)
  }

  const externalDirs = [
    path.join(repoRoot, 'examples', 'external-minimal', 'src'),
    path.join(repoRoot, 'examples', 'external-blueprint', 'src'),
  ]
  const rootDirs = [...deckDirs.sort(), ...externalDirs]
  const violations = []

  for (const rootDir of rootDirs) {
    const files = await walkFiles(rootDir, ['.ts', '.vue'])
    assert.ok(files.length > 0, `目录应有源码：${rootDir}`)
    for (const file of files) {
      const source = await fs.readFile(file, 'utf-8')
      violations.push(...collectDeckImportViolations(source, file, rootDir))
    }
  }
  assert.deepEqual(violations, [], `课件存在深层或非公共导入：\n${violations.join('\n')}`)
})

test('templates/slides 只在模板目录内引用且只经公共入口消费 core', async () => {
  const templatesDir = path.join(repoRoot, 'templates', 'slides')
  const files = await walkFiles(templatesDir, ['.ts', '.vue'])
  assert.ok(files.length >= 7, `应扫描到 templates/slides 的模板源码，实际 ${files.length} 个文件`)
  const violations = []
  for (const file of files) {
    const source = await fs.readFile(file, 'utf-8')
    violations.push(...collectTemplatesImportViolations(source, file, templatesDir))
  }
  assert.deepEqual(violations, [], `templates/slides 存在越界或非公共导入：\n${violations.join('\n')}`)
})

test('app/src 组装层只引用 app/src 与 decks/<课件>，不引入 QA、core/vite 或框架内部深路径', async () => {
  const appSrcDir = path.join(appRoot, 'src')
  const files = await walkFiles(appSrcDir, ['.ts', '.vue'])
  assert.ok(files.length > 0, '应扫描到 app/src 源码文件')
  const violations = []
  for (const file of files) {
    const source = await fs.readFile(file, 'utf-8')
    violations.push(...collectAppImportViolations(source, file, appSrcDir))
  }
  assert.deepEqual(violations, [], `app/src 存在越界或禁用导入：\n${violations.join('\n')}`)
})

test('extractSpecifiers 基于 TS AST 提取真实模块引用并忽略模板字符串与 SFC 非 script 文本', () => {
  const code = [
    "import Default from './a'",
    "import type { T } from './types'",
    "export { x } from './reexport'",
    "export type { Y } from './y'",
    "import './side-effect.css'",
    "const lazy = () => import('./dynamic?raw')",
    "const legacy = require('./legacy')",
    "type Mod = import('./type-only').Mod",
    "const example = `import evil from '../../evil'`",
    "const nested = `const x = \"import bad from '../bad'\"`",
    "const notCall = { require: './not-require' }",
  ].join('\n')
  assert.deepEqual(extractSpecifiers(code, 'sample.ts'), [
    './a',
    './types',
    './reexport',
    './y',
    './side-effect.css',
    './dynamic?raw',
    './legacy',
    './type-only',
  ])

  const vueSource = [
    '<template><div>import fake from "./template-fake"</div></template>',
    '<style>@import "./style-fake.css";</style>',
    '<script setup lang="ts">',
    "import { ref } from 'vue'",
    "const snippet = `import x from '../../../outside'`",
    '</script>',
  ].join('\n')
  assert.deepEqual(extractSpecifiers(vueSource, 'Sample.vue'), ['vue'])
})

test('静态边界规则自检：拦截裸包深路径、core/vite、跨包相对深引与 core 反向依赖', () => {
  const deckFile = path.join(repoRoot, 'decks', 'demo', 'slides', 'demo-entry.ts')
  const deckRoot = path.join(repoRoot, 'decks', 'demo')
  const deckBad = [
    "import T from '@slidecraft/core/src/core/types'",
    "import C from '@slidecraft/core/components/Card'",
    "import C2 from '../../packages/core/src/components/Card.vue'",
    "import other from '../../blueprint/deck'",
    "import vitePlugin from '@slidecraft/core/vite'",
    "import qa from '@slidecraft/qa'",
  ]
  for (const source of deckBad) {
    assert.ok(collectDeckImportViolations(source, deckFile, deckRoot).length > 0, `deck 应拒绝：${source}`)
  }
  const deckGood = [
    "import { Card } from '@slidecraft/core'",
    "import '@slidecraft/core/styles/global.css'",
    "import { ref } from 'vue'",
    "import { Icon } from '@lucide/vue'",
    "import local from './Local.vue'",
  ].join('\n')
  assert.deepEqual(collectDeckImportViolations(deckGood, deckFile, deckRoot), [])

  const appMain = path.join(appRoot, 'src', 'main.ts')
  const appSrcDir = path.join(appRoot, 'src')
  const appBad = [
    "import T from '@slidecraft/core/src/core/types'",
    "import C from '@slidecraft/core/components/Card'",
    "import v from '@slidecraft/core/vite'",
    "import q from '@slidecraft/qa'",
    "import qm from '@slidecraft/qa/module-graph'",
    "import pw from 'playwright-core'",
    "import pw2 from 'playwright'",
    "import core from '../packages/core/src/index'",
    "import core2 from '../../packages/core/src/core/types'",
    "import qaRel from '../packages/qa/src/cli'",
  ]
  for (const source of appBad) {
    assert.ok(collectAppImportViolations(source, appMain, appSrcDir).length > 0, `app/src 应拒绝：${source}`)
  }
  const appGood = [
    "import demo from '../../decks/demo'",
    "import blueprint from '../../decks/blueprint'",
    "import { createApp } from 'vue'",
    "import { App } from '@slidecraft/core'",
    "import '@slidecraft/core/styles/global.css'",
  ].join('\n')
  assert.deepEqual(collectAppImportViolations(appGood, appMain, appSrcDir), [])
  assert.deepEqual(
    collectAppImportViolations("import b from '../../../decks/blueprint'", path.join(appSrcDir, 'showcase', 'ShowcaseApp.vue'), appSrcDir),
    [],
  )

  const templatesDir = path.join(repoRoot, 'templates', 'slides')
  const tplFile = path.join(templatesDir, 'CoverSlide.ts')
  const vueDeepImport = '<script setup lang="ts">import C from "@slidecraft/core/components/Card"</script>'
  assert.ok(collectDeckImportViolations(vueDeepImport, path.join(deckRoot, 'Demo.vue'), deckRoot).length > 0)
  assert.ok(collectAppImportViolations(vueDeepImport, path.join(appSrcDir, 'Comp.vue'), appSrcDir).length > 0)
  assert.deepEqual(
    collectTemplatesImportViolations("import { defineComponent } from 'vue'; import '@slidecraft/core/styles/global.css'", tplFile, templatesDir),
    [],
  )
  assert.ok(
    collectTemplatesImportViolations("import x from '../../packages/core/src/index'", tplFile, templatesDir).length > 0,
  )
  assert.ok(
    collectTemplatesImportViolations("import x from '@slidecraft/core/src/index'", tplFile, templatesDir).length > 0,
  )

  const coreFile = path.join(coreSrcDir, 'core', 'sample.ts')
  for (const badBare of ['decks/demo', 'app', 'showcase', '@slidecraft/qa', '@slidecraft/qa/module-graph', 'playwright-core', 'playwright']) {
    assert.ok(collectCoreImportViolations(`import x from '${badBare}'`, coreFile).length > 0, `core 应拒绝裸导入 ${badBare}`)
  }
  assert.ok(
    collectCoreImportViolations("import x from '../../../decks/demo/deck.ts'", coreFile).length > 0,
    'core 相对路径越界到 decks 应被拒绝',
  )
  assert.deepEqual(
    collectCoreImportViolations(
      "import { ref } from 'vue'\nimport { Icon } from '@lucide/vue'\nimport type { Plugin } from 'vite'\nimport './types'",
      coreFile,
    ),
    [],
  )
})

test('包 exports、bin 目标文件真实存在且 files 字段非空，检查函数能识别缺失目标', async () => {
  const qaDir = path.join(repoRoot, 'packages', 'qa')
  for (const [pkgDir, label] of [[coreDir, '@slidecraft/core'], [qaDir, '@slidecraft/qa']]) {
    const pkgJson = JSON.parse(await fs.readFile(path.join(pkgDir, 'package.json'), 'utf-8'))
    assert.ok(Array.isArray(pkgJson.files) && pkgJson.files.length > 0, `${label} 的 files 数组必须非空`)
    assert.deepEqual(collectMissingPackageTargets(pkgDir, pkgJson), [], `${label} 的 exports/bin 存在缺失文件`)
  }

  assert.deepEqual(
    collectMissingPackageTargets(coreDir, { exports: { './ok': './package.json' }, files: ['src'] }),
    [],
  )
  const broken = collectMissingPackageTargets(coreDir, {
    exports: { '.': { types: './src/index.ts', default: './src/missing-default.ts' }, './broken': './src/does-not-exist.ts' },
    bin: { broken: './bin/missing-bin.mjs' },
    files: ['src'],
  })
  assert.deepEqual(broken, ['./src/missing-default.ts', './src/does-not-exist.ts', './bin/missing-bin.mjs'])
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
  assert.ok(
    ids.some((id) => id.includes('/packages/core/dist/index.js') || id.includes('/node_modules/@slidecraft/core/dist/index.js')),
    '模块图应包含预构建的 @slidecraft/core dist 运行时入口',
  )
  assert.ok(ids.some((id) => id.includes('/decks/demo/')), '模块图应包含外置 decks/demo 页面')
  assert.deepEqual(findForbiddenModules(ids, { isShowcaseMode: false }), [])
  assert.ok(!ids.some((id) => id.includes('/src/showcase/')), '普通构建不应包含任何 src/showcase 模块')

  const vueRuntimeModules = ids.filter((id) => id.includes('/vue/dist/vue.runtime.esm-bundler.js'))
  assert.equal(new Set(vueRuntimeModules).size, 1, `应只有唯一 Vue 运行时模块，实际：${vueRuntimeModules.join(', ')}`)
})
