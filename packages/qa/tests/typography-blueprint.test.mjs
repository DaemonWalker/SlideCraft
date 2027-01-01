import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { engineeringBlueprintTypographyProfile } from '../src/typography.ts'
import {
  QA_ROOT,
  makeTempDir,
  readReport,
  runQaCli,
} from './helpers/test-utils.mjs'

const FIXTURE = path.join(QA_ROOT, 'fixtures', 'typography-blueprint')

test('engineeringBlueprintTypographyProfile exceptions 每项均为非空合法选择器字符串', () => {
  assert.ok(engineeringBlueprintTypographyProfile.exceptions.length >= 30)
  for (const selector of engineeringBlueprintTypographyProfile.exceptions) {
    assert.equal(typeof selector, 'string')
    assert.ok(selector.trim().length > 0)
  }
})

test('全组件 typography-blueprint fixture 在显式蓝图主题与预设下 visual 0 字号/字重 issue 且无溢出 error', async () => {
  const tmp = await makeTempDir('typo-all-bp-')
  try {
    const outDir = path.join(tmp, 'out')
    const res = await runQaCli([
      'visual',
      '--config', path.join(FIXTURE, 'slidecraft.qa.config.ts'),
      '--no-reduced-motion',
      '--out-dir', outDir,
    ], { cwd: FIXTURE, timeout: 120_000 })

    const report = readReport(outDir)
    assert.equal(res.status, 0, `${res.combined}\nissues=${JSON.stringify(report.issues.filter((i) => i.severity === 'error'), null, 2)}`)
    assert.equal(report.ok, true)
    assert.equal(report.issues.filter((i) => i.rule === 'typography-font-size').length, 0)
    assert.equal(report.issues.filter((i) => i.rule === 'typography-font-weight').length, 0)
    assert.equal(report.issues.filter((i) => i.rule === 'dom-overflow' && i.severity === 'error').length, 0)
    assert.equal(report.issues.filter((i) => i.rule === 'slide-overflow').length, 0)
    const typoPages = report.pages.filter((p) => p.phase === 'typography')
    assert.equal(typoPages.length, 6)
    assert.ok(typoPages.every((p) => p.ok))
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
