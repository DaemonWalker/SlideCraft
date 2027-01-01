import { spawn } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const isInside = (parent, child) => {
  const rel = path.relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel))
}

export const runCommand = (command, args, { cwd, timeout = 300_000, env } = {}) => new Promise((resolve, reject) => {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  const append = (prev, chunk) => `${prev}${chunk}`.slice(-60_000)
  child.stdout.on('data', (d) => { stdout = append(stdout, d.toString()) })
  child.stderr.on('data', (d) => { stderr = append(stderr, d.toString()) })
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    child.kill('SIGKILL')
  }, timeout)
  child.on('error', (error) => {
    clearTimeout(timer)
    reject(error)
  })
  child.on('close', (code) => {
    clearTimeout(timer)
    const combined = `${stdout}\n${stderr}`
    if (code !== 0 || timedOut) {
      reject(new Error(
        `命令失败（退出码 ${code}${timedOut ? `，超过 ${Math.round(timeout / 1000)}s 超时` : ''}）：${command} ${args.join(' ')}\n`
        + `cwd=${cwd}\n输出尾部：\n${combined.slice(-6000)}`,
      ))
      return
    }
    resolve({ status: code, stdout, stderr, combined })
  })
})

const runNodeTool = (cwd, relScript, args, timeout) => {
  const script = path.join(cwd, 'node_modules', ...relScript.split('/'))
  return runCommand(process.execPath, [script, ...args], { cwd, timeout })
}

const runQaBin = (cwd, args, timeout) => {
  if (process.platform === 'win32') {
    return runCommand(process.execPath, [path.join(cwd, 'node_modules/@slidecraft/qa/bin/slidecraft-qa.mjs'), ...args], { cwd, timeout })
  }
  return runCommand(path.join(cwd, 'node_modules/.bin/slidecraft-qa'), args, { cwd, timeout })
}

const walkFiles = (dir) => {
  if (!fs.existsSync(dir)) return []
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full))
    else out.push(full)
  }
  return out
}

const packTarball = async (pkgRelDir, destDir) => {
  const pkgDir = path.join(repoRoot, pkgRelDir)
  const pkg = JSON.parse(await fsp.readFile(path.join(pkgDir, 'package.json'), 'utf8'))
  await runCommand('npm', ['pack', '--pack-destination', destDir, '--loglevel=error', '--no-audit', '--no-fund'], {
    cwd: pkgDir,
    timeout: 180_000,
  })
  const expectedName = `${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`
  const tgzPath = path.join(destDir, expectedName)
  if (!fs.existsSync(tgzPath)) {
    const actual = fs.readdirSync(destDir)
    throw new Error(`npm pack 未生成预期文件 ${expectedName}，目录现有：${actual.join(', ')}`)
  }
  const listed = (await runCommand('tar', ['-tzf', tgzPath], { cwd: pkgDir, timeout: 30_000 })).stdout.split(/\r?\n/).filter(Boolean)
  if (listed.some((entry) => entry.startsWith('package/src/'))) {
    throw new Error(`${expectedName} 不应包含 package/src/ 源码目录`)
  }
  return tgzPath
}

const assertTarballLfAndCleanSpecifiers = async (consumerDir, tgzPaths, workDir) => {
  for (const tgz of tgzPaths) {
    const unpackDir = path.join(workDir, `unpack-${path.basename(tgz, '.tgz')}`)
    await fsp.mkdir(unpackDir, { recursive: true })
    await runCommand('tar', ['-xzf', tgz, '-C', unpackDir], { cwd: workDir, timeout: 30_000 })
    const root = path.join(unpackDir, 'package')
    const jsFiles = walkFiles(root).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))
    if (jsFiles.length === 0) throw new Error(`${tgz} 解包后未找到 JS/MJS 文件`)
    for (const file of jsFiles) {
      const text = await fsp.readFile(file, 'utf8')
      if (text.includes('\r\n')) throw new Error(`tarball 内 JS/MJS 含 CRLF 行尾：${file}`)
    }
    for (const dts of walkFiles(path.join(root, 'dist')).filter((f) => f.endsWith('.d.ts'))) {
      const text = await fsp.readFile(dts, 'utf8')
      if (/(?:from\s+|import\s*\(\s*)['"][^'"]+\.ts['"]/.test(text)) {
        throw new Error(`tarball .d.ts 残留 .ts 说明符：${dts}`)
      }
    }
  }

  for (const pkgName of ['core', 'qa']) {
    const pkgRoot = path.join(consumerDir, 'node_modules', '@slidecraft', pkgName)
    const lstat = await fsp.lstat(pkgRoot)
    if (lstat.isSymbolicLink() || !lstat.isDirectory()) {
      throw new Error(`@slidecraft/${pkgName} 应为真实目录而非 symlink：${pkgRoot}`)
    }
    const real = await fsp.realpath(pkgRoot)
    if (!isInside(await fsp.realpath(consumerDir), real)) {
      throw new Error(`@slidecraft/${pkgName} realpath 不在消费工程内：${real}`)
    }
  }
}

const writeConsumerProject = async (consumerDir) => {
  await fsp.mkdir(path.join(consumerDir, 'src'), { recursive: true })
  await fsp.writeFile(path.join(consumerDir, 'package.json'), JSON.stringify({
    name: 'slidecraft-tarball-consumer',
    version: '1.0.0',
    private: true,
    type: 'module',
  }, null, 2), 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      useDefineForClassFields: true,
      module: 'ESNext',
      moduleResolution: 'Bundler',
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      types: ['node'],
      strict: true,
      skipLibCheck: true,
      esModuleInterop: true,
      resolveJsonModule: true,
      jsx: 'preserve',
      isolatedModules: true,
      noEmit: false,
      declaration: true,
      outDir: './ts-out',
    },
    include: ['src/**/*.ts', 'src/**/*.vue', 'vite.config.ts'],
  }, null, 2), 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'tsconfig.pure.json'), JSON.stringify({
    extends: './tsconfig.json',
    compilerOptions: {
      noEmit: false,
      declaration: true,
      outDir: './ts-out-pure',
    },
    include: [],
    files: ['src/type-probe.ts'],
  }, null, 2), 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'vite.config.ts'), `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { attachmentLimits } from '@slidecraft/core/vite'
import { moduleGraphGuard } from '@slidecraft/qa/module-graph'

export default defineConfig({
  base: './',
  plugins: [attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()],
  resolve: { dedupe: ['vue'] },
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'index.html'), '<!doctype html>\n<html lang="zh-CN"><head><meta charset="UTF-8" /><title>Tarball Consumer</title></head><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>\n', 'utf8')
  await fsp.writeFile(path.join(consumerDir, 'src/sample.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="360" viewBox="0 0 800 360"><rect width="800" height="360" rx="16" fill="#e0f2fe"/><circle cx="160" cy="180" r="80" fill="#0284c7"/><text x="290" y="195" font-size="36" fill="#0c4a6e">Prebuilt SVG Asset</text></svg>\n', 'utf8')

  await fsp.mkdir(path.join(consumerDir, 'src/deck/slides/overview'), { recursive: true })
  await fsp.mkdir(path.join(consumerDir, 'src/deck/slides/diagrams'), { recursive: true })
  await fsp.mkdir(path.join(consumerDir, 'src/deck/slides/steps'), { recursive: true })

  await fsp.writeFile(path.join(consumerDir, 'src/env.d.ts'), `/// <reference types="vite/client" />
declare module '*?attachment' {
  const src: string
  export default src
}
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/type-probe.ts'), `import type { DeckDefinition, DiffLine, DiffLineType } from '@slidecraft/core'

export const diffKind: DiffLineType = 'added'
export const sampleLines: DiffLine[] = [{ type: diffKind, content: 'const value = 1' }]
export type DeckHeader = Pick<DeckDefinition, 'id' | 'theme' | 'slides'>
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/deck/slides/overview/OverviewPage.vue'), `<script setup lang="ts">
import { Card, CodeDiff, Slide, TabPanel } from '@slidecraft/core'
import type { DiffLine } from '@slidecraft/core'

const diffLines: DiffLine[] = [
  { type: 'context', content: 'const total = 1' },
  { type: 'added', content: 'const next = total + 1' },
]
const tabs = [
  { id: 'first', label: '方案 A' },
  { id: 'second', label: '方案 B' },
]
</script>

<template>
  <Slide title="预构建运行时与组件" eyebrow="TARBALL 0.2.0" subtitle="无源码分发、无需 allowImportingTsExtensions">
    <div class="overview-grid">
      <Card title="公共入口组件" tone="accent">Card scoped 样式与主题变量正常加载。</Card>
      <CodeDiff :lines="diffLines" caption="example.ts" />
      <TabPanel :items="tabs">
        <template #first>第一个页签内容</template>
        <template #second>第二个页签内容</template>
      </TabPanel>
    </div>
  </Slide>
</template>

<style scoped>
.overview-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}
.overview-grid > :last-child {
  grid-column: 1 / -1;
}
</style>
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/deck/slides/diagrams/DiagramsPage.vue'), `<script setup lang="ts">
import { ArchitectureDiagram, Card, CycleDiagram, SequenceDiagram, Slide } from '@slidecraft/core'
import type { SequenceMessage, SequenceParticipant } from '@slidecraft/core'

const participants: SequenceParticipant[] = [
  { id: 'client', title: '客户端' },
  { id: 'server', title: '服务端' },
]
const messages: SequenceMessage[] = [
  { from: 'client', to: 'server', label: '发起请求' },
  { from: 'server', to: 'client', label: '返回结果', type: 'return' },
]
const nodes = [
  { id: 'web', title: 'Web 前端', x: 80, y: 80, width: 240 },
  { id: 'api', title: 'API 服务', x: 520, y: 80, width: 240 },
]
const edges = [{ from: 'web', to: 'api', label: 'HTTPS' }]
const cycleItems = [
  { title: '构建' },
  { title: '分发' },
  { title: '验收' },
]
</script>

<template>
  <Slide title="预编译图形组件" subtitle="几何、坐标与 scoped 样式来自 dist">
    <div class="diagram-grid">
      <CycleDiagram :items="cycleItems" />
      <SequenceDiagram :participants="participants" :messages="messages" />
      <ArchitectureDiagram :nodes="nodes" :edges="edges" :height="320" />
      <Card title="布局标记" tone="accent">SVG 几何与组件 scoped 样式来自预构建产物。</Card>
    </div>
  </Slide>
</template>

<style scoped>
.diagram-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  align-items: center;
}
</style>
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/deck/slides/steps/StepsPage.vue'), `<script setup lang="ts">
import { Callout, ImageFigure, Slide, StepReveal } from '@slidecraft/core'
import imageUrl from '../../../sample.svg'

const steps = [
  { title: '第一步：预编译', description: '产出 ESM 与 .d.ts' },
  { title: '第二步：打包', description: 'npm pack 生成 tgz' },
  { title: '第三步：验收', description: '外部目录独立安装验证' },
]
</script>

<template>
  <Slide title="步进、图像与提示样式" subtitle="ImageFigure 与 StepReveal 均来自公共入口">
    <div class="steps-layout">
      <StepReveal :steps="steps" :active-step="3" />
      <ImageFigure :src="imageUrl" alt="预构建示意图" caption="本地 SVG 内嵌验证" :zoomable="false" />
      <Callout title="离线交付" tone="success">所有脚本、样式与资源内嵌到单个 HTML。</Callout>
    </div>
  </Slide>
</template>

<style scoped>
.steps-layout {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  align-items: start;
}
</style>
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/deck/index.ts'), `import { defineDeck, defineSlide } from '@slidecraft/core'
import OverviewPage from './slides/overview/OverviewPage.vue'
import DiagramsPage from './slides/diagrams/DiagramsPage.vue'
import StepsPage from './slides/steps/StepsPage.vue'

export default defineDeck({
  id: 'tarball-consumer',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages: {
    'zh-CN': {
      title: 'Tarball 消费验证课件',
      subtitle: '0.2.0 预构建分发',
    },
  },
  slides: [
    defineSlide({
      id: 'overview',
      component: OverviewPage,
      content: { 'zh-CN': { title: '预构建运行时与组件', section: '基础组件', notes: '验证 Card、CodeDiff、TabPanel 与 Slide。' } },
    }),
    defineSlide({
      id: 'diagrams',
      component: DiagramsPage,
      content: { 'zh-CN': { title: '预编译图形组件', section: '图形组件', notes: '验证 Cycle、Sequence 与 Architecture。' } },
    }),
    defineSlide({
      id: 'steps',
      component: StepsPage,
      content: { 'zh-CN': { title: '步进、图像与提示样式', section: '媒体与步进', notes: '验证 StepReveal、ImageFigure 与 Callout。' } },
    }),
  ],
})
`, 'utf8')

  await fsp.writeFile(path.join(consumerDir, 'src/main.ts'), `import { createSlideCraftApp } from '@slidecraft/core'
import deck from './deck'

createSlideCraftApp({ deck })
`, 'utf8')
}

export async function runTarballConsumerVerification(options = {}) {
  const { withBrowser = true, screenshotOutDir } = options
  const startedAt = Date.now()
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'slidecraft-tarball-consumer-'))
  const realTmp = await fsp.realpath(tmpRoot)
  const realRepo = await fsp.realpath(repoRoot)
  if (isInside(realRepo, realTmp)) {
    await fsp.rm(tmpRoot, { recursive: true, force: true })
    throw new Error(`tarball 测试临时目录必须位于仓库之外：${tmpRoot}`)
  }

  const timings = {}
  try {
    const packsDir = path.join(tmpRoot, 'packs')
    const consumerDir = path.join(tmpRoot, 'consumer')
    await fsp.mkdir(packsDir, { recursive: true })
    await fsp.mkdir(consumerDir, { recursive: true })

    let t0 = Date.now()
    const coreTgz = await packTarball('packages/core', packsDir)
    const qaTgz = await packTarball('packages/qa', packsDir)
    timings.packMs = Date.now() - t0

    t0 = Date.now()
    await writeConsumerProject(consumerDir)
    const registry = process.env.SLIDECRAFT_TARBALL_REGISTRY || 'https://registry.npmjs.org'
    const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm'
    try {
      await runCommand(npmBin, [
        'install',
        coreTgz,
        qaTgz,
        'vue@^3.5.13',
        '@lucide/vue@^1.70.0',
        '@vitejs/plugin-vue@^5.2.1',
        'vite@^6.0.5',
        'vite-plugin-singlefile@^2.2.0',
        'typescript@~5.7.2',
        'vue-tsc@^3.3.14',
        '@types/node@^22.20.5',
        '@vue/compiler-sfc@^3.5.13',
        '@vue/server-renderer@^3.5.13',
        '--registry=' + registry,
        '--no-audit',
        '--no-fund',
      ], { cwd: consumerDir, timeout: 600_000 })
    } catch (error) {
      throw new Error(`tarball 消费工程 npm install 失败（网络/registry/缓存问题请检查 ${registry}）：${error.message}`, { cause: error })
    }
    timings.installMs = Date.now() - t0

    t0 = Date.now()
    await assertTarballLfAndCleanSpecifiers(consumerDir, [coreTgz, qaTgz], tmpRoot)
    const corePkg = JSON.parse(await fsp.readFile(path.join(consumerDir, 'node_modules/@slidecraft/core/package.json'), 'utf8'))
    const qaPkg = JSON.parse(await fsp.readFile(path.join(consumerDir, 'node_modules/@slidecraft/qa/package.json'), 'utf8'))
    if (corePkg.version !== '0.2.0' || qaPkg.version !== '0.2.0') {
      throw new Error(`tarball 安装后版本不符：core=${corePkg.version}, qa=${qaPkg.version}`)
    }

    await runNodeTool(consumerDir, 'vue-tsc/bin/vue-tsc.js', ['-p', 'tsconfig.json'], 180_000)
    await runNodeTool(consumerDir, 'typescript/bin/tsc', ['-p', 'tsconfig.pure.json'], 180_000)
    if (!fs.existsSync(path.join(consumerDir, 'ts-out-pure/type-probe.js'))) {
      throw new Error('纯 .ts 类型引用经 tsc 非 noEmit 编译后未生成 type-probe.js')
    }
    if (!fs.existsSync(path.join(consumerDir, 'ts-out'))) {
      throw new Error('vue-tsc 非 noEmit 编译未生成 ts-out 目录')
    }
    timings.typecheckEmitMs = Date.now() - t0

    t0 = Date.now()
    const contentOut = path.join(tmpRoot, 'qa-content')
    await runQaBin(consumerDir, ['content', '--out-dir', contentOut], 180_000)
    const contentReport = JSON.parse(await fsp.readFile(path.join(contentOut, 'report.json'), 'utf8'))
    if (!contentReport.ok) throw new Error(`tarball 消费方 content 报告 ok !== true：${JSON.stringify(contentReport.summary)}`)
    timings.contentMs = Date.now() - t0

    t0 = Date.now()
    await runNodeTool(consumerDir, 'vite/bin/vite.js', ['build'], 180_000)
    const htmlPath = path.join(consumerDir, 'dist/index.html')
    const html = await fsp.readFile(htmlPath, 'utf8')
    if (!html.includes("data-theme='engineering-blueprint'") && !html.includes('engineering-blueprint')) {
      throw new Error('离线 HTML 未内嵌 engineering-blueprint 主题样式')
    }
    if (!html.includes('data-v-') || !html.includes('--surface-slide')) {
      throw new Error('离线 HTML 缺少 scoped 组件样式或全局 CSS 变量，样式未完整内嵌')
    }
    timings.viteBuildMs = Date.now() - t0

    if (withBrowser) {
      t0 = Date.now()
      const visualOut = path.join(tmpRoot, 'qa-visual')
      try {
        await runQaBin(consumerDir, ['visual', '--slides', '1-3', '--locales', 'zh-CN', '--out-dir', visualOut], 300_000)
      } finally {
        if (screenshotOutDir) {
          const pngs = walkFiles(visualOut).filter((f) => f.endsWith('.png')).sort()
          await fsp.rm(screenshotOutDir, { recursive: true, force: true })
          await fsp.mkdir(screenshotOutDir, { recursive: true })
          for (const png of pngs.slice(0, 3)) {
            await fsp.copyFile(png, path.join(screenshotOutDir, path.basename(png)))
          }
        }
      }
      const visualReport = JSON.parse(await fsp.readFile(path.join(visualOut, 'report.json'), 'utf8'))
      if (!visualReport.ok) {
        throw new Error(`tarball 消费方 visual 失败：${JSON.stringify(visualReport.issues?.slice(0, 5))}`)
      }
      timings.visualMs = Date.now() - t0

      t0 = Date.now()
      const offlineOut = path.join(tmpRoot, 'qa-offline')
      await runQaBin(consumerDir, ['offline', '--html', htmlPath, '--out-dir', offlineOut], 300_000)
      const offlineReport = JSON.parse(await fsp.readFile(path.join(offlineOut, 'report.json'), 'utf8'))
      if (!offlineReport.ok) {
        throw new Error(`tarball 消费方 offline 失败：${JSON.stringify(offlineReport.issues?.slice(0, 5))}`)
      }
      timings.offlineMs = Date.now() - t0
    }

    timings.totalMs = Date.now() - startedAt
    return { ok: true, tmpRoot: undefined, withBrowser, timings, consumerProjectRemoved: true }
  } finally {
    await fsp.rm(tmpRoot, { recursive: true, force: true })
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const withBrowser = !process.argv.includes('--no-browser')
  runTarballConsumerVerification({ withBrowser }).then(
    (result) => {
      console.log(`[tarball-smoke] PASS withBrowser=${withBrowser}`, JSON.stringify(result.timings))
    },
    (error) => {
      console.error(`[tarball-smoke] FAIL：${error.stack ?? error}`)
      process.exitCode = 1
    },
  )
}
