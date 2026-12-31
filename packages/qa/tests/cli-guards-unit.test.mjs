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

function assertNoReport(dir) {
  assert.equal(fs.existsSync(path.join(dir, 'report.json')), false, `${dir} 不应生成 report.json`)
  assert.deepEqual(fs.readdirSync(dir), [], '早退分支不应写出任何报告文件')
}

const guardCases = [
  ['verify-snapshot-update', ['verify-snapshot', '--update']],
  ['verify-snapshot-update-baseline', ['verify-snapshot', '--update-baseline']],
  ['probes-slides-missing-value', ['probes', '--slides']],
  ['sheets-update-baseline', ['sheets', '--update-baseline']],
  ['content-unsupported-slides', ['content', '--slides', '1']],
]

for (const [name, args] of guardCases) {
  test(`CLI 参数守卫早退返回 2 且不写报告：${args.join(' ')}`, async () => {
    const { code, outDir, errors } = await runGuardedCli(name, args)
    assert.equal(code, 2)
    assert.ok(errors.some((line) => line.includes('参数错误')), 'stderr 应输出参数错误说明')
    assertNoReport(outDir)
    assert.equal(fs.existsSync(path.join(tmpRoot, 'report.json')), false)
  })
}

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
