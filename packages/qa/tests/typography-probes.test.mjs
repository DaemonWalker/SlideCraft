import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { engineeringBlueprintTypographyProfile } from '../src/typography.ts'
import {
  FIXTURE_ZH,
  REPO_ROOT,
  makeTempDir,
  readReport,
  runQaCli,
  toPosix,
} from './helpers/test-utils.mjs'

test('蓝图 typography profile 契约与真实 blueprint 三语言 27 页组合实测通过（0 error）', async () => {
  assert.deepEqual(engineeringBlueprintTypographyProfile.allowedFontWeights, [400, 600, 700, 800])
  assert.equal(engineeringBlueprintTypographyProfile.minFontSize, 20)
  assert.ok(engineeringBlueprintTypographyProfile.exceptions.length >= 8)

  const tmp = await makeTempDir('typo-bp-')
  try {
    const cfgPath = path.join(tmp, 'slidecraft.qa.config.ts')
    await fs.writeFile(cfgPath, `export default { typography: { enabled: true, preset: 'engineering-blueprint' } }\n`, 'utf8')
    const outDir = path.join(tmp, 'out')
    const res = await runQaCli([
      'visual', '--query', '?deck=blueprint', '--config', cfgPath, '--no-reduced-motion', '--out-dir', outDir,
    ], { cwd: REPO_ROOT, timeout: 120_000 })
    assert.equal(res.status, 0, `蓝图 profile 在 blueprint 课件应通过：${res.combined}`)
    const report = readReport(outDir)
    const typoPages = report.pages.filter((p) => p.phase === 'typography')
    assert.equal(typoPages.length, 27)
    assert.deepEqual([...new Set(typoPages.map((p) => p.locale))].sort(), ['en', 'ja', 'zh-CN'])
    assert.equal(report.issues.filter((i) => i.phase === 'typography' && i.severity === 'error').length, 0)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('typography 默认不开启；开启 error 后违规非零退出，含 pageId/locale/selector/实际值并去重、跳过不可见与例外', async () => {
  const tmp = await makeTempDir('typo-neg-')
  try {
    // 默认不开启：带违规探针但未启用 typography 时 visual 仍通过且无 typography phase
    const defaultOut = path.join(tmp, 'default-out')
    const defaultRes = await runQaCli([
      'visual', '--query', '?case=typography-bad', '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', defaultOut,
    ], { cwd: FIXTURE_ZH })
    assert.equal(defaultRes.status, 0, `默认不开启 typography 不应硬失败：${defaultRes.combined}`)
    assert.equal(readReport(defaultOut).pages.some((p) => p.phase === 'typography'), false)

    const cfgPath = path.join(tmp, 'typo.config.ts')
    await fs.writeFile(cfgPath, `export default {
  typography: {
    enabled: true,
    allowedFontWeights: [400, 600, 700, 800],
    minFontSize: 20,
    severity: 'error',
    exceptions: ['.edge-typo-except'],
  },
}\n`, 'utf8')
    const badOut = path.join(tmp, 'bad-out')
    const bad = await runQaCli([
      'visual', '--query', '?case=typography-bad', '--config', cfgPath, '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', badOut,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(bad.status, 0, '开启 error 级 typography 后禁用字重/过小字号必须非零退出')
    const report = readReport(badOut)
    assert.equal(report.ok, false)
    const typoIssues = report.issues.filter((i) => i.phase === 'typography')
    const weightIssue = typoIssues.find((i) => i.rule === 'typography-font-weight' && String(i.selector).includes('edge-typo-weight'))
    assert.ok(weightIssue, JSON.stringify(typoIssues))
    assert.equal(weightIssue.pageId, 'cover')
    assert.equal(weightIssue.locale, 'zh-CN')
    assert.equal(weightIssue.details.fontWeight, 500)
    assert.equal(weightIssue.details.fontSize, 26)

    const sizeIssue = typoIssues.find((i) => i.rule === 'typography-font-size' && String(i.selector).includes('edge-typo-size'))
    assert.ok(sizeIssue, '应报告 13px 过小字号')
    assert.equal(sizeIssue.details.fontSize, 13)
    assert.equal(sizeIssue.details.minFontSize, 20)
    assert.match(sizeIssue.message, /13/)

    assert.equal(typoIssues.filter((i) => i.details?.text === 'Nested Same Text').length, 1, '嵌套相同文本应去重只报一次')
    assert.ok(typoIssues.some((i) => i.details?.text === 'Nested Same Text' && i.selector.includes('edge-typo-inner')))
    assert.equal(typoIssues.some((i) => String(i.selector).includes('edge-typo-hidden') || i.details?.text === 'Hidden Tiny Text'), false, 'display:none 元素应跳过')
    assert.equal(typoIssues.some((i) => i.rule === 'typography-font-size' && String(i.selector).includes('edge-typo-except')), false, 'exceptions 内元素不应报字号问题')
    assert.ok(typoIssues.every((i) => i.screenshot), 'typography issue 应附带截图路径')

    // rules 覆盖降级为 warning 后退出码恢复为 0
    const warnCfg = path.join(tmp, 'typo-warn.config.ts')
    await fs.writeFile(warnCfg, `export default {
  typography: { enabled: true, allowedFontWeights: [400, 600, 700, 800], minFontSize: 20, exceptions: ['.edge-typo-except'] },
  rules: { 'typography-font-weight': 'warning', 'typography-font-size': 'warning' },
}\n`, 'utf8')
    const warnOut = path.join(tmp, 'warn-out')
    const warnRes = await runQaCli([
      'visual', '--query', '?case=typography-bad', '--config', warnCfg, '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', warnOut,
    ], { cwd: FIXTURE_ZH })
    assert.equal(warnRes.status, 0, `降级为 warning 后应退出 0：${warnRes.combined}`)
    assert.ok(readReport(warnOut).summary.warnings >= 2)

    // 独立子命令/CLI --typography 开关（--typography 覆盖 config 中 enabled:false）
    const offCfg = path.join(tmp, 'typo-off.config.ts')
    await fs.writeFile(offCfg, `export default { typography: { enabled: false, allowedFontWeights: [400, 600, 700, 800], minFontSize: 20 } }\n`, 'utf8')
    const flagOut = path.join(tmp, 'flag-out')
    const flagRes = await runQaCli([
      'visual', '--typography', '--query', '?case=typography-bad', '--config', offCfg, '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', flagOut,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(flagRes.status, 0, '--typography 开关应能强制开启并触发非零退出')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('probes 基线：仅 --update-baseline 改写；容差外非零并输出前后数值；visual 集成；选择器缺失非零且不写坏基线', async () => {
  const tmp = await makeTempDir('probes-flow-')
  try {
    const baselineFile = path.join(tmp, 'qa-baseline.json')
    const writeConfig = async (selector = '.edge-probe-box', tolerance = 2) => {
      const cfg = path.join(tmp, `probes-${selector.replace(/\W/g, '')}-${tolerance}.config.ts`)
      await fs.writeFile(cfg, `export default {
  baselineFile: ${JSON.stringify(toPosix(baselineFile))},
  probeTolerancePx: ${tolerance},
  probes: [{ name: 'box-pos', selector: ${JSON.stringify(selector)}, pages: [1], fields: ['top', 'height'], spacing: { selector: '.edge-probe-anchor', axis: 'vertical' } }],
}\n`, 'utf8')
      return cfg
    }
    const cfg = await writeConfig()

    // 未写基线先比较 -> 非零，且不生成基线文件
    const noBaseOut = path.join(tmp, 'out-no-base')
    const noBase = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-baseline', '--locales', 'zh-CN', '--out-dir', noBaseOut], { cwd: FIXTURE_ZH })
    assert.notEqual(noBase.status, 0, '基线文件不存在时比较必须非零退出')
    assert.ok(readReport(noBaseOut).issues.some((i) => i.rule === 'probe-baseline-file-missing'))
    assert.equal(fsSync.existsSync(baselineFile), false)

    // 显式生成基线
    const updateOut = path.join(tmp, 'out-update')
    const upd = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-baseline', '--locales', 'zh-CN', '--update-baseline', '--out-dir', updateOut], { cwd: FIXTURE_ZH })
    assert.equal(upd.status, 0, upd.combined)
    const originalContent = await fs.readFile(baselineFile, 'utf8')
    const originalMtime = fsSync.statSync(baselineFile).mtimeMs
    assert.ok(originalContent.includes('box-pos'))

    // 不改布局比较通过且不改 mtime/内容
    const passOut = path.join(tmp, 'out-pass')
    const pass = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-baseline', '--locales', 'zh-CN', '--out-dir', passOut], { cwd: FIXTURE_ZH })
    assert.equal(pass.status, 0, pass.combined)
    assert.equal(fsSync.statSync(baselineFile).mtimeMs, originalMtime)
    assert.equal(await fs.readFile(baselineFile, 'utf8'), originalContent)

    // visual 内自动 probes 比较（配置启用 probes，非 update 时执行）
    const visOut = path.join(tmp, 'out-vis-probes')
    const visRes = await runQaCli([
      'visual', '--config', cfg, '--query', '?case=probe-baseline', '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', visOut,
    ], { cwd: FIXTURE_ZH })
    assert.equal(visRes.status, 0, `visual 自动 probes 比较应通过：${visRes.combined}`)
    assert.ok(readReport(visOut).details.probes.comparedCount >= 1)
    assert.equal(fsSync.statSync(baselineFile).mtimeMs, originalMtime)

    // 改动布局后非零，报告前后数值与 delta，基线不被改写
    const shiftOut = path.join(tmp, 'out-shift')
    const shift = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-shift', '--locales', 'zh-CN', '--out-dir', shiftOut], { cwd: FIXTURE_ZH })
    assert.notEqual(shift.status, 0, '超容差布局变化必须非零退出')
    const shiftReport = readReport(shiftOut)
    const mismatches = shiftReport.issues.filter((i) => i.rule === 'probe-baseline-mismatch')
    assert.ok(mismatches.length >= 2, JSON.stringify(shiftReport.issues))
    const spacingIssue = mismatches.find((i) => i.details?.field === 'spacing')
    assert.ok(spacingIssue)
    assert.equal(spacingIssue.pageId, 'cover')
    assert.equal(spacingIssue.locale, 'zh-CN')
    assert.ok(spacingIssue.message.includes(`baseline=${spacingIssue.details.baseline}`))
    assert.ok(spacingIssue.message.includes(`current=${spacingIssue.details.current}`))
    assert.equal(spacingIssue.details.current - spacingIssue.details.baseline, spacingIssue.details.delta)
    assert.ok(Math.abs(spacingIssue.details.delta) > 2)
    assert.equal(await fs.readFile(baselineFile, 'utf8'), originalContent)
    assert.equal(fsSync.statSync(baselineFile).mtimeMs, originalMtime)

    // --update-baseline 更新后再次通过
    const reUpd = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-shift', '--locales', 'zh-CN', '--update-baseline', '--out-dir', path.join(tmp, 'out-update2')], { cwd: FIXTURE_ZH })
    assert.equal(reUpd.status, 0, reUpd.combined)
    assert.notEqual(await fs.readFile(baselineFile, 'utf8'), originalContent)
    const passAfter = await runQaCli(['probes', '--config', cfg, '--query', '?case=probe-shift', '--locales', 'zh-CN', '--out-dir', path.join(tmp, 'out-pass-after')], { cwd: FIXTURE_ZH })
    assert.equal(passAfter.status, 0, passAfter.combined)

    // 选择器找不到：普通比较非零且报 probe-selector-not-found；--update-baseline 也不改写旧基线
    const beforeBadCfg = await fs.readFile(baselineFile, 'utf8')
    const missingCfg = await writeConfig('.selector-does-not-exist-qa')
    const missOut = path.join(tmp, 'out-missing-sel')
    const miss = await runQaCli(['probes', '--config', missingCfg, '--query', '?case=probe-baseline', '--locales', 'zh-CN', '--update-baseline', '--out-dir', missOut], { cwd: FIXTURE_ZH })
    assert.notEqual(miss.status, 0, '选择器找不到必须非零退出')
    assert.ok(readReport(missOut).issues.some((i) => i.rule === 'probe-selector-not-found' && String(i.selector).includes('selector-does-not-exist-qa')))
    assert.equal(await fs.readFile(baselineFile, 'utf8'), beforeBadCfg, '失败的 --update-baseline 不得污染已有基线文件')
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
