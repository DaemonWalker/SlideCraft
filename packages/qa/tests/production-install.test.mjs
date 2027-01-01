import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import {
  EXTERNAL_MINIMAL,
  QA_ROOT,
  REPO_ROOT,
  makeTempDir,
  runNpm,
  runProcess,
  toPosix,
} from './helpers/test-utils.mjs'

test('§15-14 / 干净外部临时目录 npm install 后通过 file: 依赖运行 QA 全套脚本，不依赖 .qa/node_modules', { timeout: 600_000 }, async (t) => {
  const tmp = await makeTempDir('clean-external-')
  try {
    await fs.cp(EXTERNAL_MINIMAL, tmp, {
      recursive: true,
      filter: (src) => {
        const base = path.basename(src)
        return base !== 'node_modules' && base !== 'dist' && base !== '.slidecraft-qa' && base !== 'package-lock.json'
      },
    })
    const pkgPath = path.join(tmp, 'package.json')
    const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'))
    const tmpPhysical = fsSync.realpathSync(tmp)
    const fileDep = (target) => `file:${toPosix(path.relative(tmpPhysical, target))}`
    pkg.dependencies['@slidecraft/core'] = fileDep(path.join(REPO_ROOT, 'packages', 'core'))
    pkg.devDependencies['@slidecraft/qa'] = fileDep(path.join(QA_ROOT))
    await fs.writeFile(pkgPath, JSON.stringify(pkg, null, 2), 'utf8')

    const installStart = Date.now()
    const install = await runNpm(['install', '--registry=https://registry.npmjs.org', '--no-audit', '--no-fund'], {
      cwd: tmp,
      timeout: 240_000,
    })
    const installMs = Date.now() - installStart
    assert.equal(install.status, 0, `干净目录 npm install 失败：${install.combined}`)
    t.diagnostic(`干净临时目录 npm install 耗时 ${(installMs / 1000).toFixed(1)}s，路径在仓库外：${tmp}`)

    const binLink = path.join(tmp, 'node_modules', '.bin', process.platform === 'win32' ? 'slidecraft-qa.cmd' : 'slidecraft-qa')
    assert.ok(fsSync.existsSync(binLink), 'npm install 后应生成 slidecraft-qa bin shim')

    const timings = {}
    for (const script of ['check', 'check:content', 'check:visual', 'check:smoke', 'check:offline']) {
      const s0 = Date.now()
      const run = await runNpm(['run', script], { cwd: tmp, timeout: 180_000 })
      timings[script] = `${((Date.now() - s0) / 1000).toFixed(1)}s`
      assert.equal(run.status, 0, `${script} 在干净外部目录失败（${run.status}）：\n${run.combined.slice(-2500)}`)
    }
    t.diagnostic(`干净外部目录脚本耗时：${JSON.stringify(timings)}`)

    // 新 P1 命令在干净 file: 安装后也可直接运行（sharp 由 @slidecraft/qa 自身 dependencies 提供）
    const localQaBin = path.join(tmp, 'node_modules', '@slidecraft', 'qa', 'bin', 'slidecraft-qa.mjs')
    const sheetsRun = await runProcess(process.execPath, [localQaBin, 'sheets'], { cwd: tmp, timeout: 60_000 })
    assert.equal(sheetsRun.status, 0, `干净外部目录 sheets 失败：${sheetsRun.combined}`)
    assert.ok(fsSync.existsSync(path.join(tmp, '.slidecraft-qa', 'sheets', 'sheets.json')), 'sheets 应生成 sheets.json 清单')

    const snapFile = path.join(tmp, '.slidecraft-qa', 'content-snapshot.json')
    const snapRun = await runProcess(process.execPath, [localQaBin, 'snapshot', '--file', snapFile], { cwd: tmp, timeout: 60_000 })
    assert.equal(snapRun.status, 0, `干净外部目录 snapshot 失败：${snapRun.combined}`)
    const verifyRun = await runProcess(process.execPath, [localQaBin, 'verify-snapshot', '--file', snapFile], { cwd: tmp, timeout: 60_000 })
    assert.equal(verifyRun.status, 0, `干净外部目录 verify-snapshot 失败：${verifyRun.combined}`)

    assert.equal(fsSync.existsSync(path.join(tmp, '.qa')), false, '外部目录不应产生 .qa/node_modules')
    assert.equal(fsSync.existsSync(path.join(REPO_ROOT, '.qa')), false, '仓库根不应依赖外部 .qa/node_modules')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('AGENTS.md 模板覆盖 §12 全部 11 条规则且与 external-minimal 同步', async () => {
  const template = await fs.readFile(path.join(QA_ROOT, 'templates', 'AGENTS.md'), 'utf8')
  const externalAgents = await fs.readFile(path.join(EXTERNAL_MINIMAL, 'AGENTS.md'), 'utf8')
  for (const text of [template, externalAgents]) {
    const checks = [
      ['node_modules', '不改 node_modules / core'],
      ['@slidecraft/core', '公共入口导入'],
      ['defineSlide', 'defineSlide / 目录结构'],
      ['defaultLocale', 'locales/defaultLocale 语言策略'],
      ['computed', 'computed 读取 tm'],
      ['1920', '1920×1080 画布'],
      ['engineering-blueprint', '主题与 density 文档'],
      ['?attachment', '?attachment 与禁止 CDN'],
      ['截图', '视觉任务查看截图'],
      ['npm run dev', '不手动预启长期 npm run dev'],
      ['git commit', '不擅自 git commit/push'],
    ]
    for (const [needle, label] of checks) {
      assert.ok(text.includes(needle), `AGENTS.md 缺少规则：${label}（关键词 ${needle}）`)
    }
  }
})
