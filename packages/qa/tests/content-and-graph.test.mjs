import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { findForbiddenModules, findForbiddenHtmlMarkers, moduleGraphGuard } from '../src/module-graph.ts'
import { toLogicalRect } from '../src/metrics.ts'
import {
  FIXTURE_PARTIAL,
  FIXTURE_ZH,
  QA_ROOT,
  REPO_ROOT,
  makeTempDir,
  readReport,
  runQaCli,
  toPosix,
} from './helpers/test-utils.mjs'

const tmpRoot = path.join(QA_ROOT, 'tests', `.tmp-content-${process.pid}`)
let tmpDir = tmpRoot

after(async () => {
  await fs.rm(tmpRoot, { recursive: true, force: true })
})

const writeTempCourse = async (name, files) => {
  const dir = path.join(tmpRoot, name)
  await fs.mkdir(dir, { recursive: true })
  for (const [file, content] of Object.entries(files)) {
    const full = path.join(dir, file)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, content, 'utf8')
  }
  return dir
}

test('§15-1/2/4 content：中文单语固定英文课件通过，partial-en 缺 ja/部分字段通过', async () => {
  const outDir = await makeTempDir('content-pos-')
  const res = await runQaCli([
    'content',
    '--entry', path.join(FIXTURE_ZH, 'src/deck/index.ts'),
    '--entry', path.join(FIXTURE_PARTIAL, 'src/deck/index.ts'),
    '--out-dir', outDir,
  ])
  assert.equal(res.status, 0, res.combined)
  const report = readReport(outDir)
  assert.equal(report.ok, true)
  assert.equal(report.summary.errors, 0)
  assert.equal(report.command, 'content')

  const partial = await runQaCli(['content', '--out-dir', path.join(outDir, 'partial')], { cwd: FIXTURE_PARTIAL })
  assert.equal(partial.status, 0, partial.combined)
  await fs.rm(outDir, { recursive: true, force: true })
})

test('§15-3 content：defaultLocale 缺 title/section 非零退出，报告含字段路径与 file/pageId/locale/suggestion', async () => {
  for (const missingField of ['title', 'section']) {
    const other = missingField === 'title' ? "section: 'S'" : "title: 'T'"
    const dir = await writeTempCourse(`missing-${missingField}`, {
      'entry.ts': `
        import { defineDeck, defineSlide } from '@slidecraft/core'
        const C = { render: () => null }
        export default defineDeck({
          id: 'neg-content',
          defaultLocale: 'zh-CN',
          messages: { 'zh-CN': { title: 'T' } },
          slides: [defineSlide({ id: 'broken-${missingField}', component: C, content: { 'zh-CN': { ${other} } } })],
        })
      `,
    })
    const outDir = await makeTempDir(`content-neg-${missingField}-`)
    const res = await runQaCli(['content', '--entry', path.join(dir, 'entry.ts'), '--out-dir', outDir])
    assert.notEqual(res.status, 0, '缺必填字段必须非零退出')
    const report = readReport(outDir)
    assert.equal(report.ok, false)
    const issue = report.issues.find((i) => i.path === `content.${missingField}`)
    assert.ok(issue, `报告应包含 content.${missingField}：${JSON.stringify(report.issues)}`)
    assert.equal(issue.slideId, `broken-${missingField}`)
    assert.equal(issue.pageId, `broken-${missingField}`)
    assert.equal(issue.locale, 'zh-CN')
    assert.ok(issue.file.endsWith('entry.ts'))
    assert.ok(issue.suggestion)
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-5 content：重复 ID / 含点 ID / 非法 deck.id 非零退出', async () => {
  const cases = [
    { name: 'dup', ids: ['same', 'same'], rule: 'duplicate-slide-id' },
    { name: 'dot', ids: ['page.one'], rule: 'invalid-slide-id' },
    { name: 'empty', ids: [''], rule: 'invalid-slide-id' },
  ]
  for (const item of cases) {
    const slides = item.ids.map((id) => `{ id: ${JSON.stringify(id)}, component: C, content: { 'zh-CN': { title: 'T', section: 'S' } } }`)
    const dir = await writeTempCourse(`id-${item.name}`, {
      'entry.ts': `
        import { defineDeck } from '@slidecraft/core'
        const C = { render: () => null }
        export default defineDeck({ id: 'id-test', messages: { 'zh-CN': { title: 'T' } }, slides: [${slides.join(',')}] })
      `,
    })
    const outDir = await makeTempDir(`content-id-${item.name}-`)
    const res = await runQaCli(['content', '--entry', path.join(dir, 'entry.ts'), '--out-dir', outDir])
    assert.notEqual(res.status, 0)
    const report = readReport(outDir)
    assert.ok(report.issues.some((i) => i.rule === item.rule), `${item.name} 应命中 ${item.rule}`)
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('模块图策略与 HTML 特征标记正负向、逻辑坐标工具', () => {
  const clean = [
    `${toPosix(REPO_ROOT)}/packages/core/src/App.vue`,
    `${toPosix(REPO_ROOT)}/node_modules/vue/dist/vue.runtime.esm-bundler.js`,
  ]
  assert.deepEqual(findForbiddenModules(clean), [])
  for (const bad of [
    `${toPosix(REPO_ROOT)}/packages/qa/src/cli.ts`,
    'C:/proj/node_modules/@slidecraft/qa/dist/index.js',
    'C:/proj/node_modules/playwright-core/index.js',
    'C:/proj/node_modules/playwright/index.mjs',
    'C:/proj/src/slidecraft.qa.config.ts',
    `${toPosix(REPO_ROOT)}/packages/qa/fixtures/zh-only/src/main.ts`,
    'C:/proj/src/installQaBridge.ts',
  ]) {
    assert.equal(findForbiddenModules([...clean, bad]).length, 1, `${bad} 应被拒绝`)
  }
  assert.equal(findForbiddenModules([...clean, 'C:/app/src/showcase/ShowcaseApp.vue'], { isShowcaseMode: true }).length, 0)

  assert.deepEqual(findForbiddenHtmlMarkers('<script>console.log("ok")</script>'), [])
  assert.ok(findForbiddenHtmlMarkers('<script>window.installQaBridge && installQaBridge()</script>').includes('installQaBridge'))
  assert.ok(findForbiddenHtmlMarkers('<script>require("playwright-core")</script>').includes('playwright-core'))

  const logical = toLogicalRect(
    { top: 50, left: -20, width: 960, height: 540, right: 940, bottom: 590 },
    { top: 0, left: 0, width: 960, height: 540, right: 960, bottom: 540 },
  )
  assert.ok(logical)
  assert.equal(logical.left, -40)
  assert.equal(logical.width, 1920)
  assert.equal(logical.overflowPx.left, 40)
  assert.equal(logical.overflows, true)
  assert.equal(toLogicalRect({ top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 }, { top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }), null)
})

test('§15-15 普通 app 生产构建模块图与 HTML 无 QA/Playwright，且只有一个 Vue 运行时', async (t) => {
  const outDir = await makeTempDir('app-graph-build-')
  const moduleIds = new Set()
  const capturePlugin = {
    name: 'qa-test:capture-modules',
    generateBundle(_options, bundle) {
      for (const id of this.getModuleIds()) moduleIds.add(id)
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk') for (const id of Object.keys(item.modules)) moduleIds.add(id)
      }
    },
  }
  await build({
    root: path.join(REPO_ROOT, 'app'),
    configFile: path.join(REPO_ROOT, 'app', 'vite.config.ts'),
    logLevel: 'error',
    plugins: [capturePlugin],
    build: { outDir, emptyOutDir: true },
  })
  try {
    const html = await fs.readFile(path.join(outDir, 'index.html'), 'utf8')
    assert.deepEqual(findForbiddenHtmlMarkers(html), [])
    const ids = [...moduleIds].map((id) => id.replace(/\\/g, '/'))
    assert.deepEqual(findForbiddenModules(ids, { isShowcaseMode: false }), [])
    const vueModules = new Set(ids.filter((id) => id.includes('/vue/dist/vue.runtime.esm-bundler.js')))
    assert.equal(vueModules.size, 1, `Vue 模块不唯一：${[...vueModules].join(',')}`)
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-16 运行时误引 QA 标记/配置模块时真实 Vite 构建失败（moduleGraphGuard）', async () => {
  const negDir = path.join(REPO_ROOT, 'app', '.verification', `qa-graph-neg-${process.pid}-${Date.now()}`)
  await fs.mkdir(path.join(negDir, 'packages/qa'), { recursive: true })
  try {
    await fs.writeFile(path.join(negDir, 'index.html'), '<div id="app"></div><script type="module" src="/main.ts"></script>', 'utf8')
    await fs.writeFile(path.join(negDir, 'main.ts'), "import './packages/qa/fake-marker.ts'\nconsole.log('neg')\n", 'utf8')
    await fs.writeFile(path.join(negDir, 'packages/qa', 'fake-marker.ts'), 'export const marker = 1\n', 'utf8')

    let failed = false
    let message = ''
    try {
      await build({
        root: negDir,
        configFile: false,
        logLevel: 'silent',
        plugins: [moduleGraphGuard()],
        build: { outDir: path.join(negDir, 'dist'), emptyOutDir: true },
      })
    } catch (error) {
      failed = true
      message = error.message || String(error)
    }
    assert.equal(failed, true, '引用 packages/qa 模块的构建必须失败')
    assert.match(message, /生产构建模块图包含禁止模块/)

    await fs.rm(path.join(negDir, 'packages/qa'), { recursive: true, force: true })
    await fs.mkdir(path.join(negDir, 'src'), { recursive: true })
    await fs.writeFile(path.join(negDir, 'src', 'slidecraft.qa.config.ts'), 'export default { locales: ["en"] }\n', 'utf8')
    await fs.writeFile(path.join(negDir, 'main.ts'), "import './src/slidecraft.qa.config.ts'\nconsole.log('neg2')\n", 'utf8')

    failed = false
    try {
      await build({
        root: negDir,
        configFile: false,
        logLevel: 'silent',
        plugins: [moduleGraphGuard()],
        build: { outDir: path.join(negDir, 'dist'), emptyOutDir: true },
      })
    } catch (error) {
      failed = true
    }
    assert.equal(failed, true, '引用 slidecraft.qa.config 模块的构建必须失败')
  } finally {
    await fs.rm(negDir, { recursive: true, force: true })
  }
})

test('QA 配置 slidecraft.qa.config.ts：locales 覆盖、规则 severity 升级/降级与 reduced-motion 排除选择器', async () => {
  const configDir = await makeTempDir('qa-config-')
  try {
    const localesConfig = path.join(configDir, 'locales.config.ts')
    await fs.writeFile(localesConfig, `export default { locales: ['en'], rules: { 'dom-overflow': 'off' } }\n`, 'utf8')
    const outA = path.join(configDir, 'out-a')
    const resA = await runQaCli([
      'visual', '--slides', '1', '--config', localesConfig, '--out-dir', outA,
    ], { cwd: FIXTURE_PARTIAL })
    assert.equal(resA.status, 0, resA.combined)
    assert.deepEqual(readReport(outA).locales, ['en'])

    const rmWarnConfig = path.join(configDir, 'rm-warn.config.ts')
    await fs.writeFile(rmWarnConfig, `export default { rules: { 'reduced-motion-hidden-text': 'warning' } }\n`, 'utf8')
    const outB = path.join(configDir, 'out-b')
    const resB = await runQaCli([
      'visual', '--query', '?case=reduced-motion-hidden', '--slides', '1', '--locales', 'zh-CN', '--config', rmWarnConfig, '--out-dir', outB,
    ], { cwd: FIXTURE_ZH })
    assert.equal(resB.status, 0, `降级为 warning 后应退出 0：${resB.combined}`)
    const reportB = readReport(outB)
    assert.equal(reportB.summary.errors, 0)
    assert.ok(reportB.summary.warnings >= 1)
    assert.ok(reportB.issues.some((i) => i.rule === 'reduced-motion-hidden-text' && i.severity === 'warning'))

    const rmExcludeConfig = path.join(configDir, 'rm-exclude.config.ts')
    await fs.writeFile(rmExcludeConfig, `export default { reducedMotion: { excludeSelectors: ['.edge-rm-text'], excludeSlides: ['summary'] } }\n`, 'utf8')
    const outC = path.join(configDir, 'out-c')
    const resC = await runQaCli([
      'visual', '--query', '?case=reduced-motion-hidden', '--slides', '1', '--locales', 'zh-CN', '--config', rmExcludeConfig, '--out-dir', outC,
    ], { cwd: FIXTURE_ZH })
    assert.equal(resC.status, 0, `excludeSelectors 命中后应退出 0：${resC.combined}`)
    assert.equal(readReport(outC).issues.filter((i) => i.rule === 'reduced-motion-hidden-text').length, 0)
  } finally {
    await fs.rm(configDir, { recursive: true, force: true })
  }
})

test('createRequire 仅收敛在 resolve-peer.ts，无 .qa/node_modules 外部绝对路径依赖，core 无 QA 依赖', () => {
  const qaSources = []
  const walk = (dir) => {
    for (const entry of fsSync.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.ts')) qaSources.push(full)
    }
  }
  walk(path.join(QA_ROOT, 'src'))
  for (const file of qaSources) {
    const src = fsSync.readFileSync(file, 'utf8')
    if (path.basename(file) === 'resolve-peer.ts') {
      assert.ok(src.includes('createRequire'), 'resolve-peer.ts 应承担消费方 peer 解析的 createRequire')
    } else {
      assert.ok(!src.includes('createRequire'), `${file} 不应使用 createRequire`)
    }
    assert.ok(!src.includes('.qa/node_modules'), `${file} 不应引用 .qa/node_modules`)
  }
  const corePkg = JSON.parse(fsSync.readFileSync(path.join(REPO_ROOT, 'packages/core/package.json'), 'utf8'))
  for (const bad of ['@slidecraft/qa', 'playwright', 'playwright-core']) {
    assert.ok(!Object.keys(corePkg.dependencies || {}).includes(bad))
    assert.ok(!Object.keys(corePkg.peerDependencies || {}).includes(bad))
    assert.ok(!Object.keys(corePkg.devDependencies || {}).includes(bad))
  }
})
