import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { runCli } from '../src/cli.ts'

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-cli-guards-'))

after(async () => {
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

async function runGuardedCli(name, args) {
  const outDir = path.join(tmpRoot, name)
  fs.mkdirSync(outDir, { recursive: true })
  const logs = []
  const errors = []
  const origLog = console.log
  const origError = console.error
  console.log = (...items) => { logs.push(items.join(' ')) }
  console.error = (...items) => { errors.push(items.join(' ')) }
  let code
  try {
    code = await runCli(['--out-dir', outDir, ...args])
  } finally {
    console.log = origLog
    console.error = origError
  }
  return { code, outDir, logs, errors }
}

function assertCliFailureReport(dir, expectedCommand) {
  const report = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8'))
  assert.equal(report.ok, false, `${dir} 必须写入 ok:false 的 report.json`)
  assert.equal(report.command, expectedCommand)
  assert.equal(typeof report.runId, 'string')
  assert.ok(Array.isArray(report.issues) && report.issues.some((i) => i.rule === 'cli-args-invalid' && i.severity === 'error'))
  assert.deepEqual(fs.readdirSync(dir).sort(), ['report.json', `${expectedCommand}-report.json`].sort())
  return report
}

const guardCases = [
  ['verify-snapshot-update', ['verify-snapshot', '--update'], 'verify-snapshot'],
  ['verify-snapshot-update-baseline', ['verify-snapshot', '--update-baseline'], 'verify-snapshot'],
  ['probes-slides-missing-value', ['probes', '--slides'], 'probes'],
  ['sheets-update-baseline', ['sheets', '--update-baseline'], 'sheets'],
  ['content-unsupported-slides', ['content', '--slides', '1'], 'content'],
]

for (const [name, args, expectedCommand] of guardCases) {
  test(`CLI 参数守卫早退返回 2 并写本轮失败报告：${args.join(' ')}`, async () => {
    const outDir = path.join(tmpRoot, name)
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({ ok: true, command: expectedCommand, runId: 'old-pass' }), 'utf8')
    const { code, outDir: usedOutDir, errors } = await runGuardedCli(name, args)
    assert.equal(code, 2)
    assert.ok(errors.some((line) => line.includes('参数错误')), 'stderr 应输出参数错误说明')
    const report = assertCliFailureReport(usedOutDir, expectedCommand)
    assert.notEqual(report.runId, 'old-pass')
    assert.equal(fs.existsSync(path.join(tmpRoot, 'report.json')), false)
  })
}

test('CLI 未知位置参数（无法识别子命令）exit 2 写 command:"cli" 报告且不写命令专属报告', async () => {
  const { code, outDir } = await runGuardedCli('unknown-positional', ['not-a-command'])
  assert.equal(code, 2)
  const report = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
  assert.equal(report.ok, false)
  assert.equal(report.command, 'cli')
  assert.equal(report.details.unrecognizedCommand, 'not-a-command')
  assert.equal(report.issues[0].rule, 'cli-args-invalid')
  assert.equal(fs.existsSync(path.join(outDir, 'not-a-command-report.json')), false)
  assert.equal(fs.existsSync(path.join(outDir, 'cli-report.json')), false)
})

test('core 与 qa 包的 package.json 均配置了 scripts.test，根 test 纳入 core', () => {
  const qaPkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const corePkg = JSON.parse(fs.readFileSync(path.join(pkgDir, '..', 'core', 'package.json'), 'utf8'))
  const rootPkg = JSON.parse(fs.readFileSync(path.join(pkgDir, '..', '..', 'package.json'), 'utf8'))
  assert.equal(typeof qaPkg.scripts?.test, 'string')
  assert.ok(qaPkg.scripts.test.length > 0)
  assert.equal(typeof corePkg.scripts?.test, 'string')
  assert.ok(corePkg.scripts.test.length > 0)
  assert.ok(rootPkg.scripts.test.includes('@slidecraft/core'))
  assert.equal(typeof rootPkg.scripts['test:unit'], 'string')
})
