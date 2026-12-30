import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { FIXTURE_ZH, REPO_ROOT, makeTempDir, readReport, runQaCli } from './helpers/test-utils.mjs'

test('smoke 图片预览：有 ImageFigure 时验证 Escape/关闭按钮与焦点归还；无图课件明确 skipped info 不报错', async () => {
  const tmp = await makeTempDir('smoke-img-')
  try {
    const outWithImg = path.join(tmp, 'with-img')
    const outNoImg = path.join(tmp, 'no-img')
    const [rWith, rWithout] = await Promise.all([
      runQaCli(['smoke', '--out-dir', outWithImg], { cwd: FIXTURE_ZH, timeout: 120_000 }),
      runQaCli(['smoke', '--query', '?deck=blueprint', '--out-dir', outNoImg], { cwd: REPO_ROOT, timeout: 120_000 }),
    ])
    assert.equal(rWith.status, 0, rWith.combined)
    assert.equal(rWithout.status, 0, rWithout.combined)

    const withReport = readReport(outWithImg)
    const imgCheck = withReport.details.smokeChecks.find((c) => c.name === 'image-preview-open-close-and-focus')
    assert.equal(imgCheck.ok, true)
    assert.deepEqual(
      { skipped: imgCheck.details.skipped, testedEscape: imgCheck.details.testedEscape, testedCloseButton: imgCheck.details.testedCloseButton, focusRestored: imgCheck.details.focusRestored },
      { skipped: false, testedEscape: true, testedCloseButton: true, focusRestored: true },
    )

    const noImgReport = readReport(outNoImg)
    const skippedCheck = noImgReport.details.smokeChecks.find((c) => c.name === 'image-preview-open-close-and-focus')
    assert.equal(skippedCheck.ok, true)
    assert.equal(skippedCheck.details.skipped, true)
    assert.ok(noImgReport.issues.some((i) => i.rule === 'image-preview-skipped' && i.severity === 'info'))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('smoke 触屏手势：CDP 模拟左/右滑与阈值/比例拒绝正向通过；拦截手势或预览时非零退出', async () => {
  const tmp = await makeTempDir('smoke-touch-neg-')
  try {
    const outPos = path.join(tmp, 'pos')
    const pos = await runQaCli(['smoke', '--out-dir', outPos], { cwd: FIXTURE_ZH, timeout: 120_000 })
    assert.equal(pos.status, 0, pos.combined)
    const touchCheck = readReport(outPos).details.smokeChecks.find((c) => c.name === 'touch-swipe-navigation')
    assert.equal(touchCheck.ok, true)
    assert.equal(touchCheck.details.skipped, false)
    assert.equal(touchCheck.details.results.length, 5)

    const outBadTouch = path.join(tmp, 'bad-touch')
    const outBadImg = path.join(tmp, 'bad-img')
    const [badTouch, badImg] = await Promise.all([
      runQaCli(['smoke', '--query', '?case=broken-touch-swipe', '--out-dir', outBadTouch], { cwd: FIXTURE_ZH, timeout: 120_000 }),
      runQaCli(['smoke', '--query', '?case=broken-image-preview', '--out-dir', outBadImg], { cwd: FIXTURE_ZH, timeout: 120_000 }),
    ])
    assert.notEqual(badTouch.status, 0, '触屏翻页被拦截时 smoke 必须非零退出')
    assert.notEqual(badImg.status, 0, '图片预览打不开时 smoke 必须非零退出')
    assert.ok(readReport(outBadTouch).issues.some((i) => i.rule === 'smoke-check-failed' && i.details?.check === 'touch-swipe-navigation'))
    assert.ok(readReport(outBadImg).issues.some((i) => i.rule === 'smoke-check-failed' && i.details?.check === 'image-preview-open-close-and-focus'))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
