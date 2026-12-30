import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import path from 'node:path'
import { diffSnapshots, findMatchingAllowRule, matchesAllowPath } from '../src/snapshot.ts'
import { checkDeckContent } from '../src/content-check.ts'
import { FIXTURE_ZH, REPO_ROOT, makeTempDir, readReport, runQaCli, toPosix } from './helpers/test-utils.mjs'

test('external-blueprint 与原 decks/blueprint 三语言 content/messages/页序/theme 完全一致', async () => {
  const src = await checkDeckContent({ entry: path.join(REPO_ROOT, 'decks/blueprint/index.ts'), cwd: REPO_ROOT })
  const ext = await checkDeckContent({ entry: path.join(REPO_ROOT, 'examples/external-blueprint/src/deck/index.ts'), cwd: path.join(REPO_ROOT, 'examples/external-blueprint') })
  assert.equal(src.ok && ext.ok, true, JSON.stringify([...src.errors, ...ext.errors].slice(0, 3)))
  assert.deepEqual(ext.deck.slides.map((s) => s.id), src.deck.slides.map((s) => s.id))
  for (let i = 0; i < src.deck.slides.length; i += 1) {
    assert.deepEqual(ext.deck.slides[i].content, src.deck.slides[i].content, src.deck.slides[i].id)
  }
  assert.deepEqual(ext.deck.messages, src.deck.messages)
  assert.equal(ext.deck.theme, src.deck.theme)
  assert.deepEqual(ext.deck.locales, src.deck.locales)
})

test('allowChanges 路径匹配器与快照纯 diff 逻辑单元测试', () => {
  assert.equal(matchesAllowPath('content.*.*.bullets', 'content.cover.zh-CN.bullets.0'), true)
  assert.equal(matchesAllowPath('content.*.*.bullets', 'content.cover.zh-CN.bullets'), true)
  assert.equal(matchesAllowPath('content.*.*.bullets', 'content.cover.zh-CN.title'), false)
  assert.equal(matchesAllowPath('messages.**', 'messages.zh-CN.title'), true)
  assert.equal(matchesAllowPath('messages.title', 'messages.title'), true)
  assert.equal(matchesAllowPath('messages.title', 'messages.title.extra'), true, '非通配路径支持前缀匹配')
  assert.equal(matchesAllowPath('content.cover', 'content.detail.zh-CN.title'), false)
  assert.equal(matchesAllowPath('components.*', 'components.cover'), true)
  assert.equal(matchesAllowPath('**', 'slideIds'), true)
  assert.equal(findMatchingAllowRule(['messages.title', 'content.*.*.subtitle'], 'content.cover.zh-CN.subtitle'), 'content.*.*.subtitle')

  const base = {
    version: 1, createdAt: '', entry: 'a.ts', deck: { id: 'd', defaultLocale: 'zh-CN' },
    slideIds: ['a', 'b'], components: { a: 'A.vue', b: 'B.vue' },
    content: { a: { 'zh-CN': { title: 'A', tags: ['x', 'y'] } }, b: { 'zh-CN': { title: 'B' } } },
    messages: { 'zh-CN': { title: 'Deck' } }, allowChanges: [],
  }
  const next = {
    ...base,
    slideIds: ['b', 'a'],
    content: { ...base.content, a: { 'zh-CN': { title: 'A2', tags: ['x'] } } },
  }
  const diffs = diffSnapshots(base, next)
  assert.deepEqual(diffs.map((d) => d.path).sort(), ['content.a.zh-CN.tags.1', 'content.a.zh-CN.title', 'slideIds'])
})

test('snapshot / verify-snapshot：基线通过且不改写快照；文案/页序/messages/组件变化非零并指出路径；allowChanges 放行特定项', async () => {
  const tmp = await makeTempDir('snap-cli-')
  // 临时 wrapper 放在 fixtures 目录内以确保 Vite SSR 向上找到根 node_modules，finally 中清理
  const wrapperDir = path.join(FIXTURE_ZH, '..', `.tmp-snap-${process.pid}-${Date.now()}`)
  await fs.mkdir(wrapperDir, { recursive: true })

  try {
    const fixtureEntryPosix = toPosix(path.join(FIXTURE_ZH, 'src', 'deck', 'index.ts'))
    const makeEntry = async (name, body) => {
      const file = path.join(wrapperDir, `${name}.ts`)
      await fs.writeFile(file, `import base from ${JSON.stringify(fixtureEntryPosix)}\n` + body, 'utf8')
      return file
    }
    const entryUnchanged = await makeEntry('unchanged', `export default base\n`)
    const entryTitle = await makeEntry('title', `
export default {
  ...base,
  slides: base.slides.map((s) => s.id === 'cover' ? { ...s, content: { ...s.content, 'zh-CN': { ...s.content['zh-CN'], title: '修改后的封面标题' } } } : s),
}
`)
    const entryBoth = await makeEntry('both', `
export default {
  ...base,
  slides: base.slides.map((s) => s.id === 'cover' ? { ...s, content: { ...s.content, 'zh-CN': { ...s.content['zh-CN'], title: '修改后的封面标题', notes: '改动了备注' } } } : s),
}
`)
    const entryOrder = await makeEntry('order', `const [a, b, c] = base.slides\nexport default { ...base, slides: [b, a, c] }\n`)
    const entryMessages = await makeEntry('messages', `export default { ...base, messages: { ...base.messages, 'zh-CN': { ...base.messages['zh-CN'], title: '新课件标题' } } }\n`)
    const entryComp = await makeEntry('comp', `
export default {
  ...base,
  slides: base.slides.map((s) => s.id === 'cover' ? { ...s, component: { name: 'ReplacedInlineComp' } } : s),
}
`)

    const outDir = path.join(tmp, 'out')
    const snapFile = path.join(tmp, 'deck-snapshot.json')
    const runVerify = async (entry, extraArgs = []) => {
      const res = await runQaCli([
        'verify-snapshot', '--entry', entry, '--file', snapFile, '--out-dir', outDir, ...extraArgs,
      ], { cwd: FIXTURE_ZH })
      return { res, report: fsSync.existsSync(path.join(outDir, 'report.json')) ? readReport(outDir) : null }
    }

    const snapRes = await runQaCli([
      'snapshot', '--entry', path.join(FIXTURE_ZH, 'src', 'deck', 'index.ts'), '--file', snapFile, '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.equal(snapRes.status, 0, snapRes.combined)
    const snapshotBytes = await fs.readFile(snapFile, 'utf8')
    const snapshotMtime = fsSync.statSync(snapFile).mtimeMs
    const snapJson = JSON.parse(snapshotBytes)
    assert.deepEqual(snapJson.slideIds, ['cover', 'detail', 'summary'])
    assert.ok(snapJson.content.cover['zh-CN'].title)
    assert.ok(snapJson.messages['zh-CN'].title)
    assert.ok(snapJson.components.cover.endsWith('Slide.vue') && !path.isAbsolute(snapJson.components.cover))

    // 未改动通过且 verify 不改写快照
    const v0 = await runVerify(entryUnchanged)
    assert.equal(v0.res.status, 0, v0.res.combined)
    assert.equal(v0.report.details.snapshot.written, false)
    assert.equal(v0.report.details.cleanupDone, true)
    assert.equal(fsSync.statSync(snapFile).mtimeMs, snapshotMtime)
    assert.equal(await fs.readFile(snapFile, 'utf8'), snapshotBytes)

    // 文案改动非零
    const vTitle = await runVerify(entryTitle)
    assert.notEqual(vTitle.res.status, 0)
    const titleIssue = vTitle.report.issues.find((i) => i.path === 'content.cover.zh-CN.title')
    assert.ok(titleIssue, JSON.stringify(vTitle.report.issues))
    assert.equal(titleIssue.rule, 'snapshot-content-changed')
    assert.equal(titleIssue.details.before, snapJson.content.cover['zh-CN'].title)
    assert.equal(titleIssue.details.after, '修改后的封面标题')
    assert.equal(fsSync.statSync(snapFile).mtimeMs, snapshotMtime)

    // 页序改动非零且只报 slideIds 顺序差异
    const vOrder = await runVerify(entryOrder)
    assert.notEqual(vOrder.res.status, 0)
    assert.ok(vOrder.report.issues.some((i) => i.rule === 'snapshot-slide-order-changed' && i.path === 'slideIds'))
    assert.equal(vOrder.report.details.snapshot.disallowedDiffs, 1, '页序变化不应连带大量 content diff')

    // messages 改动非零
    const vMsg = await runVerify(entryMessages)
    assert.notEqual(vMsg.res.status, 0)
    assert.ok(vMsg.report.issues.some((i) => i.rule === 'snapshot-messages-changed' && i.path === 'messages.zh-CN.title'))

    // 组件引用变化非零
    const vComp = await runVerify(entryComp)
    assert.notEqual(vComp.res.status, 0)
    assert.ok(vComp.report.issues.some((i) => i.rule === 'snapshot-component-changed' && i.path === 'components.cover'))

    // 配置 allowChanges：允许 title 的改动，同时改 notes 仍失败
    const allowCfg = path.join(tmp, 'allow.config.ts')
    await fs.writeFile(allowCfg, `export default { snapshot: { allowChanges: ['content.*.*.title'] } }\n`, 'utf8')
    const vAllowedOnly = await runVerify(entryTitle, ['--config', allowCfg])
    assert.equal(vAllowedOnly.res.status, 0, `allowChanges 内文案变更应通过：${vAllowedOnly.res.combined}`)
    const allowedIssues = vAllowedOnly.report.issues.filter((i) => i.rule === 'snapshot-allowed-change')
    assert.ok(allowedIssues.length >= 1)
    assert.equal(allowedIssues[0].severity, 'info')
    assert.ok(allowedIssues.some((i) => i.path === 'content.cover.zh-CN.title'))

    const vMixed = await runVerify(entryBoth, ['--config', allowCfg])
    assert.notEqual(vMixed.res.status, 0, 'allowChanges 之外的 notes 改动仍必须非零退出')
    assert.ok(vMixed.report.issues.some((i) => i.path === 'content.cover.zh-CN.notes' && i.severity === 'error'))
    assert.ok(!vMixed.report.issues.some((i) => i.path === 'content.cover.zh-CN.title' && i.severity === 'error'))

    // snapshot --update 语义允许，verify-snapshot --update 参数拒绝且不写文件
    const verifyUpdate = await runVerify(entryUnchanged, ['--update'])
    assert.equal(verifyUpdate.res.status, 2)
    const snapUpdate = await runQaCli([
      'snapshot', '--update', '--entry', entryTitle, '--file', snapFile, '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.equal(snapUpdate.status, 0, snapUpdate.combined)
    assert.notEqual(await fs.readFile(snapFile, 'utf8'), snapshotBytes)
  } finally {
    await fs.rm(wrapperDir, { recursive: true, force: true })
    await fs.rm(tmp, { recursive: true, force: true })
  }
})

test('verify-snapshot 在快照文件缺失时非零退出且不创建快照文件', async () => {
  const tmp = await makeTempDir('snap-missing-')
  try {
    const missingSnap = path.join(tmp, 'never-created.json')
    const outDir = path.join(tmp, 'out')
    const res = await runQaCli([
      'verify-snapshot', '--entry', path.join(FIXTURE_ZH, 'src', 'deck', 'index.ts'), '--file', missingSnap, '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0)
    assert.ok(readReport(outDir).issues.some((i) => i.rule === 'snapshot-file-missing'))
    assert.equal(fsSync.existsSync(missingSnap), false)
  } finally {
    await fs.rm(tmp, { recursive: true, force: true })
  }
})
