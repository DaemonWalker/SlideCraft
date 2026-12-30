import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
import { startQaServer } from '../src/server.ts'
import { launchEdge } from '../src/browser.ts'
import { settlePage } from '../src/settle.ts'
import { seedLocaleStorage } from '../src/deck-info.ts'
import {
  FIXTURE_PARTIAL,
  FIXTURE_ZH,
  makeTempDir,
  readReport,
  runQaCli,
} from './helpers/test-utils.mjs'

let builtHtml = ''
let distDir = ''

before(async () => {
  distDir = await makeTempDir('zh-offline-dist-')
  await build({
    root: FIXTURE_ZH,
    configFile: path.join(FIXTURE_ZH, 'vite.config.ts'),
    logLevel: 'error',
    build: { outDir: distDir, emptyOutDir: true },
  })
  builtHtml = path.join(distDir, 'index.html')
}, { timeout: 120_000 })

after(async () => {
  if (distDir) await fs.rm(distDir, { recursive: true, force: true })
})

const readPngDimensions = async (file) => {
  const buf = await fs.readFile(file)
  assert.equal(buf.toString('ascii', 1, 4), 'PNG', `${file} 应为 PNG`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

test('§15-1 中文单语固定英文课件 visual 通过：报告、截图 1920×1080 与页码+ID 命名', async () => {
  const outDir = await makeTempDir('vis-zh-')
  try {
    const res = await runQaCli(['visual', '--out-dir', outDir], { cwd: FIXTURE_ZH })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.equal(report.ok, true)
    assert.deepEqual(report.locales, ['zh-CN'])
    const visualPages = report.pages.filter((p) => p.phase === 'visual')
    assert.deepEqual(visualPages.map((p) => p.pageId), ['cover', 'detail', 'summary'])
    assert.deepEqual(visualPages.map((p) => p.pageIndex), [1, 2, 3])
    for (const page of visualPages) {
      assert.ok(page.screenshot && !path.isAbsolute(page.screenshot), 'screenshot 应为相对路径')
      const dims = await readPngDimensions(path.join(outDir, page.screenshot))
      assert.deepEqual(dims, { width: 1920, height: 1080 }, '截图必须严格为 1920x1080')
    }
    const rmPages = report.pages.filter((p) => p.phase === 'reduced-motion')
    assert.equal(rmPages.length, 3)

    // --slides / --locales 局部复验
    const subOut = path.join(outDir, 'subset')
    const sub = await runQaCli(['visual', '--slides', '2,3', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', subOut], { cwd: FIXTURE_ZH })
    assert.equal(sub.status, 0, sub.combined)
    const subReport = readReport(subOut)
    assert.deepEqual(subReport.pages.filter((p) => p.phase === 'visual').map((p) => p.pageIndex), [2, 3])
    assert.ok(!subReport.pages.some((p) => p.phase === 'reduced-motion'))
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-4 partial-en 多语言 visual 通过且 en 下运行时回退到中文默认字段', async () => {
  const outDir = await makeTempDir('vis-partial-')
  try {
    const res = await runQaCli(['visual', '--out-dir', outDir], { cwd: FIXTURE_PARTIAL })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.deepEqual(report.locales, ['zh-CN', 'en'])
    assert.equal(report.summary.errors, 0)
    assert.equal(report.pages.filter((p) => p.phase === 'visual').length, 4)

    const server = await startQaServer({ cwd: FIXTURE_PARTIAL })
    let browser
    try {
      browser = await launchEdge()
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
      await seedLocaleStorage(context, 'en')
      const page = await context.newPage()
      await page.goto(`${server.url}#/1`, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('[data-slidecraft-canvas] [data-slide-id]')
      await settlePage(page)
      assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
      const text = await page.evaluate(() => document.querySelector('[data-slidecraft-canvas]')?.textContent || '')
      assert.ok(text.includes('English Partial Title'), '英文 title 应显示英文')
      assert.ok(text.includes('中文要点甲（英文缺省时应回退）'), 'en 缺 bullets 应回退到中文 bullets')
      assert.ok(!text.split(/\s+/).includes('bullets'), '不应显示原始 bullets 路径')
      await context.close()
    } finally {
      await browser?.close().catch(() => undefined)
      await server.close()
    }
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-6 人为制造溢出 visual 非零退出，报告含 pageId/locale/screenshot 且文件存在', async () => {
  const outDir = await makeTempDir('vis-overflow-')
  try {
    const res = await runQaCli([
      'visual', '--query', '?case=overflow', '--slides', '1', '--locales', 'zh-CN', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0, `溢出必须非零退出：${res.combined}`)
    const report = readReport(outDir)
    assert.equal(report.ok, false)
    const issue = report.issues.find((i) => i.rule === 'slide-overflow' && i.phase === 'visual')
    assert.ok(issue, JSON.stringify(report.issues))
    assert.equal(issue.pageId, 'cover')
    assert.equal(issue.slideId, 'cover')
    assert.equal(issue.pageIndex, 1)
    assert.equal(issue.locale, 'zh-CN')
    assert.ok(issue.screenshot)
    assert.ok(fsSync.existsSync(path.join(outDir, issue.screenshot)), '失败截图必须真实存在')
    assert.ok(res.stdout.length < 4000, '终端只应输出精简摘要')
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-7 总览假阳性防护：含 overview class 的按钮不误判，真实总览打不开时 smoke 非零退出', async () => {
  const outOk = await makeTempDir('smoke-fake-ov-')
  try {
    const okRes = await runQaCli(['smoke', '--query', '?case=fake-overview', '--out-dir', outOk], { cwd: FIXTURE_ZH })
    assert.equal(okRes.status, 0, `假 overview class 不应导致误判：${okRes.combined}`)
    const reportOk = readReport(outOk)
    const ovCheck = reportOk.details.smokeChecks.find((c) => c.name === 'overview-notes-help-open-and-escape-close')
    assert.equal(ovCheck.ok, true)
  } finally {
    await fs.rm(outOk, { recursive: true, force: true })
  }

  const outNeg = await makeTempDir('smoke-broken-ov-')
  try {
    const negRes = await runQaCli(['smoke', '--query', '?case=broken-smoke', '--out-dir', outNeg], { cwd: FIXTURE_ZH })
    assert.notEqual(negRes.status, 0, '真实总览未打开时 smoke 必须非零退出')
    const reportNeg = readReport(outNeg)
    assert.equal(reportNeg.ok, false)
    assert.ok(reportNeg.issues.some((i) => i.rule === 'smoke-check-failed' && i.details?.check === 'overview-notes-help-open-and-escape-close'))
  } finally {
    await fs.rm(outNeg, { recursive: true, force: true })
  }
})

test('§15-8 语言菜单假阳性防护：DOM 残留 option 不判为打开，Enter 打不开时非零退出', async () => {
  const outOk = await makeTempDir('smoke-leftover-opt-')
  try {
    const okRes = await runQaCli(['smoke', '--query', '?case=leftover-language-option', '--out-dir', outOk], { cwd: FIXTURE_ZH })
    assert.equal(okRes.status, 0, `DOM 残留 option 不应误判菜单打开：${okRes.combined}`)
  } finally {
    await fs.rm(outOk, { recursive: true, force: true })
  }

  const outNeg = await makeTempDir('smoke-broken-menu-')
  try {
    const negRes = await runQaCli(['smoke', '--query', '?case=broken-language-menu', '--out-dir', outNeg], { cwd: FIXTURE_ZH })
    assert.notEqual(negRes.status, 0, 'Enter 无法打开菜单时 smoke 必须非零退出')
    const reportNeg = readReport(outNeg)
    assert.ok(reportNeg.issues.some((i) => i.rule === 'smoke-check-failed' && i.details?.check === 'language-picker-keyboard-and-locale'))
  } finally {
    await fs.rm(outNeg, { recursive: true, force: true })
  }
})

test('§15-9 无限动画不卡死、不为每页固定白等全部超时', async () => {
  const outDir = await makeTempDir('vis-inf-anim-')
  try {
    const start = Date.now()
    const res = await runQaCli([
      'visual', '--query', '?case=infinite-animation', '--slides', '1-3', '--locales', 'zh-CN', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH, timeout: 90_000 })
    const wallMs = Date.now() - start
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    const visualPages = report.pages.filter((p) => p.phase === 'visual')
    assert.equal(visualPages.length, 3)
    for (const p of visualPages) {
      assert.ok(p.settleMs < 1500, `存在无限动画时单页 settle 不应接近 3s 超时，实际 ${p.settleMs}ms`)
      assert.ok(p.checks.skippedInfiniteAnimations >= 1, `应识别并跳过无限动画：${JSON.stringify(p.checks)}`)
    }
    assert.ok(wallMs < 45_000, `3 页含无限动画整轮耗时异常：${wallMs}ms`)
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-10 reduced-motion 下应可见文字 opacity:0 被报告并非零退出，data-qa-ignore 排除生效', async () => {
  const outDir = await makeTempDir('vis-rm-hidden-')
  try {
    const res = await runQaCli([
      'visual', '--query', '?case=reduced-motion-hidden', '--slides', '1', '--locales', 'zh-CN', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0, 'reduced-motion 隐藏文字必须导致非零退出')
    const report = readReport(outDir)
    const rmIssues = report.issues.filter((i) => i.phase === 'reduced-motion' && i.rule === 'reduced-motion-hidden-text')
    assert.ok(rmIssues.length >= 1, JSON.stringify(report.issues))
    assert.equal(rmIssues[0].pageId, 'cover')
    assert.equal(rmIssues[0].locale, 'zh-CN')
    assert.ok(!rmIssues.some((i) => String(i.selector).includes('edge-rm-ignored')), 'data-qa-ignore 元素不应被报告')
    assert.ok(rmIssues[0].screenshot && fsSync.existsSync(path.join(outDir, rmIssues[0].screenshot)))
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-13 纯内嵌课件在 offline:true + file:// 下遍历全部页面、验证深链接/键盘与附件下载', async () => {
  const outDir = await makeTempDir('offline-pos-')
  try {
    const res = await runQaCli(['offline', '--html', builtHtml, '--out-dir', outDir])
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.equal(report.ok, true)
    assert.deepEqual(report.pages.filter((p) => p.phase === 'offline').map((p) => p.pageIndex), [1, 2, 3])
    assert.equal(report.details.externalRequestCount, 0)
    assert.equal(report.details.attachmentDownload?.ok, true)
    assert.equal(report.details.attachmentDownload?.fileName, 'fixture-handout.txt')
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§15-12 离线外部 https 图片请求被 route abort 捕获并非零退出', async () => {
  const outDir = await makeTempDir('offline-remote-')
  try {
    const res = await runQaCli([
      'offline', '--html', builtHtml, '--query', '?case=remote-image', '--slides', '1', '--locales', 'zh-CN', '--out-dir', outDir,
    ])
    assert.notEqual(res.status, 0, '离线外部请求必须非零退出')
    const report = readReport(outDir)
    assert.equal(report.ok, false)
    assert.ok(report.issues.some((i) => i.rule === 'offline-external-request' && String(i.message).includes('https://example.invalid/qa-remote-image.png')))
    assert.ok(report.details.externalRequests.some((u) => u.includes('https://example.invalid/qa-remote-image.png')))
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('补充：离线 HTML 不存在与页面运行时异常均非零退出且报告写盘', async () => {
  const outMissing = await makeTempDir('offline-missing-')
  try {
    const res = await runQaCli(['offline', '--html', path.join(outMissing, 'nope.html'), '--out-dir', outMissing])
    assert.notEqual(res.status, 0)
    assert.equal(readReport(outMissing).ok, false)
  } finally {
    await fs.rm(outMissing, { recursive: true, force: true })
  }

  const outErr = await makeTempDir('vis-runtime-error-')
  try {
    const res = await runQaCli([
      'visual', '--query', '?case=runtime-error', '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', outErr,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0)
    const report = readReport(outErr)
    assert.ok(report.issues.some((i) => i.rule === 'page-error'))
  } finally {
    await fs.rm(outErr, { recursive: true, force: true })
  }
})
