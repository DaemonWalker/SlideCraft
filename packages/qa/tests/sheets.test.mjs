import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { FIXTURE_ZH, makeTempDir, readReport, runQaCli } from './helpers/test-utils.mjs'

async function writeColorPng(file, width, height, rgb) {
  await sharp({ create: { width, height, channels: 3, background: rgb } })
    .png()
    .toFile(file)
}

test('sheets 默认 3×2 六宫格、按 locale 分组、输出尺寸与 sheets.json 映射正确，且不启动浏览器/server', async () => {
  const tmp = await makeTempDir('sheets-grid-')
  try {
    const srcDir = path.join(tmp, 'screens')
    const outDir = path.join(tmp, 'out')
    await fs.mkdir(srcDir, { recursive: true })
    const zhColors = [
      { r: 230, g: 20, b: 20 },
      { r: 20, g: 180, b: 60 },
      { r: 30, g: 80, b: 220 },
    ]
    for (let i = 1; i <= 8; i += 1) {
      await writeColorPng(path.join(srcDir, `${String(i).padStart(2, '0')}-page-${i}-zh-CN.png`), 1920, 1080, zhColors[i % 3])
    }
    for (let i = 1; i <= 5; i += 1) {
      await writeColorPng(path.join(srcDir, `${String(i).padStart(2, '0')}-en-page-${i}-en.png`), 1920, 1080, { r: 200, g: 140, b: 30 })
    }

    const res = await runQaCli(['sheets', '--from-dir', srcDir, '--out-dir', outDir], { cwd: tmp })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.equal(report.command, 'sheets')
    assert.equal(report.summary.pagesChecked, 0)
    assert.equal(report.serverPort, undefined)
    assert.equal(report.baseUrl, undefined)

    const manifest = JSON.parse(await fs.readFile(path.join(outDir, 'sheets', 'sheets.json'), 'utf8'))
    assert.equal(manifest.columns, 3)
    assert.equal(manifest.rows, 2)
    assert.equal(manifest.perSheet, 6)
    assert.equal(manifest.sheets.length, 3, JSON.stringify(manifest.sheets.map((s) => [s.locale, s.pages.length])))

    const zhSheets = manifest.sheets.filter((s) => s.locale === 'zh-CN')
    const enSheets = manifest.sheets.filter((s) => s.locale === 'en')
    assert.equal(zhSheets.length, 2)
    assert.equal(enSheets.length, 1)
    assert.deepEqual(zhSheets[0].pages.map((p) => p.pageIndex), [1, 2, 3, 4, 5, 6])
    assert.deepEqual(zhSheets[0].pages.map((p) => p.pageId), ['page-1', 'page-2', 'page-3', 'page-4', 'page-5', 'page-6'])
    assert.deepEqual(zhSheets[1].pages.map((p) => p.pageIndex), [7, 8])
    assert.equal(enSheets[0].pages.length, 5)

    const expectedW = 3 * 640 + 4 * 24
    const expectedH = 56 + 2 * (360 + 38) + 3 * 24
    for (const sheet of manifest.sheets) {
      const abs = path.join(outDir, sheet.file)
      assert.ok(fsSync.existsSync(abs), `拼图文件必须存在：${abs}`)
      const meta = await sharp(abs).metadata()
      assert.equal(meta.width, expectedW)
      assert.equal(meta.height, expectedH)
      assert.equal(meta.format, 'jpeg')
      assert.equal(sheet.width, expectedW)
      assert.equal(sheet.height, expectedH)
    }

    // 自定义网格参数与 PNG 输出
    const customOut = path.join(tmp, 'custom-out')
    const custom = await runQaCli([
      'sheets', '--from-dir', srcDir, '--out-dir', customOut,
      '--columns', '2', '--rows', '2', '--per-sheet', '4', '--thumb-width', '320', '--format', 'png', '--no-locale-group',
    ], { cwd: tmp })
    assert.equal(custom.status, 0, custom.combined)
    const customManifest = JSON.parse(await fs.readFile(path.join(customOut, 'sheets', 'sheets.json'), 'utf8'))
    assert.equal(customManifest.groupByLocale, false)
    assert.equal(customManifest.sheets.length, 4)
    const cW = 2 * 320 + 3 * 24
    const cH = 56 + 2 * (180 + 38) + 3 * 24
    const cMeta = await sharp(path.join(customOut, customManifest.sheets[0].file)).metadata()
    assert.deepEqual({ width: cMeta.width, height: cMeta.height, format: cMeta.format }, { width: cW, height: cH, format: 'png' })
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('sheets 负向：--from-dir 不存在或无 PNG 时非零退出并写报告；网格参数非法非零退出', async () => {
  const tmp = await makeTempDir('sheets-neg-')
  try {
    const emptyDir = path.join(tmp, 'empty')
    await fs.mkdir(emptyDir, { recursive: true })
    const out1 = path.join(tmp, 'out-missing')
    const r1 = await runQaCli(['sheets', '--from-dir', path.join(tmp, 'no-such-dir'), '--out-dir', out1], { cwd: tmp })
    assert.notEqual(r1.status, 0, '不存在目录必须非零退出')
    assert.ok(readReport(out1).issues.some((i) => i.rule === 'sheets-source-dir-missing'))

    const out2 = path.join(tmp, 'out-empty')
    const r2 = await runQaCli(['sheets', '--from-dir', emptyDir, '--out-dir', out2], { cwd: tmp })
    assert.notEqual(r2.status, 0, '空目录必须非零退出')
    assert.ok(readReport(out2).issues.some((i) => i.rule === 'sheets-no-screenshots'))
    assert.equal(fsSync.existsSync(path.join(out2, 'sheets', 'sheets.json')), false)

    const r3 = await runQaCli(['sheets', '--from-dir', emptyDir, '--columns', '0', '--out-dir', path.join(tmp, 'out-bad-grid')], { cwd: tmp })
    assert.notEqual(r3.status, 0)
    const r4 = await runQaCli(['sheets', '--unknown-flag'], { cwd: tmp })
    assert.equal(r4.status, 2)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('sheets --run-visual 从真实 visual 截图与报告元数据拼图，映射 pageId 与 locale 精确', async () => {
  const outDir = await makeTempDir('sheets-real-vis-')
  try {
    const res = await runQaCli([
      'sheets', '--run-visual', '--slides', '1-2', '--locales', 'zh-CN', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH, timeout: 120_000 })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.equal(report.command, 'sheets')
    assert.equal(report.details.visualFailed, false)
    assert.equal(report.details.sheetsCount, 1)
    assert.equal(report.details.sourceVisual?.ok, true)
    assert.equal(typeof report.details.sourceVisual?.runId, 'string')
    assert.equal(report.details.sourceVisual?.pagesChecked, 2)
    assert.equal(report.details.sourceVisual?.reportPath, path.join(outDir, 'sheets-visual', 'report.json'))
    assert.ok(fsSync.existsSync(report.details.sourceVisual.reportPath))
    assert.equal(fsSync.existsSync(path.join(outDir, 'sheets-visual', 'visual-report.json')), true)
    assert.equal(fsSync.existsSync(path.join(outDir, 'visual-report.json')), false)
    const innerVisualReport = JSON.parse(await fs.readFile(report.details.sourceVisual.reportPath, 'utf8'))
    assert.equal(innerVisualReport.command, 'visual')
    assert.equal(innerVisualReport.runId, report.details.sourceVisual.runId)
    const sheet = report.details.sheets[0]
    assert.deepEqual(sheet.pages.map((p) => [p.pageIndex, p.pageId, p.locale]), [
      [1, 'cover', 'zh-CN'],
      [2, 'detail', 'zh-CN'],
    ])
    const meta = await sharp(path.join(outDir, sheet.file)).metadata()
    assert.ok(meta.width > 1500 && meta.height > 800)
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})
