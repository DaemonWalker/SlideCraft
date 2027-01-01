import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { KNOWN_RULE_NAMES, validateQaConfig, QaConfigError } from '../src/config.ts'
import { strictRules } from '../src/presets.ts'
import { QaReporter } from '../src/reporter.ts'
import { runCli } from '../src/cli.ts'
import { resolveInteractionStatesEnabled } from '../src/interaction-states.ts'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-pr6-unit-'))

after(async () => {
  process.exitCode = 0
  await fsp.rm(tmpRoot, { recursive: true, force: true })
})

test('W7 两条规则登记进 KNOWN_RULE_NAMES、strictRules 共 7 项且默认 warning', () => {
  assert.ok(KNOWN_RULE_NAMES.has('text-clipped'))
  assert.ok(KNOWN_RULE_NAMES.has('svg-text-overlap'))
  assert.deepEqual(Object.keys(strictRules).sort(), [
    'console-error',
    'dom-overflow',
    'message-key-invalid',
    'settle-timeout',
    'slidecraft-warning',
    'svg-text-overlap',
    'text-clipped',
  ].sort())

  const reporter = new QaReporter({ command: 'visual', outDir: path.join(tmpRoot, 'sev'), config: {} })
  assert.equal(reporter.resolveSeverity('text-clipped', 'warning'), 'warning')
  assert.equal(reporter.resolveSeverity('svg-text-overlap', 'warning'), 'warning')

  const strict = new QaReporter({ command: 'visual', outDir: path.join(tmpRoot, 'sev-strict'), config: { preset: 'strict' } })
  assert.equal(strict.resolveSeverity('text-clipped', 'warning'), 'error')
  assert.equal(strict.resolveSeverity('svg-text-overlap', 'warning'), 'error')

  assert.equal(validateQaConfig({ interactionStates: true }).interactionStates, true)
  assert.equal(validateQaConfig({ interactionStates: false }).interactionStates, false)
  for (const bad of [{ interactionStates: 'true' }, { interactionStates: 0 }, { interactionStates: null }]) {
    assert.throws(() => validateQaConfig(bad), QaConfigError)
  }
})

test('interactionStates 优先级：显式 option（CLI）> config > 默认 false', () => {
  assert.equal(resolveInteractionStatesEnabled(undefined, undefined), false)
  assert.equal(resolveInteractionStatesEnabled(undefined, true), true)
  assert.equal(resolveInteractionStatesEnabled(undefined, false), false)
  assert.equal(resolveInteractionStatesEnabled(false, true), false)
  assert.equal(resolveInteractionStatesEnabled(true, false), true)
})

test('CLI --interaction-states/--no-interaction-states 只加入 visual 白名单，其它命令 exit 2 且帮助文案包含说明', async () => {
  for (const cmd of ['smoke', 'offline', 'content']) {
    const outDir = path.join(tmpRoot, `guard-${cmd}`)
    const code = await runCli([cmd, '--interaction-states', '--out-dir', outDir])
    assert.equal(code, 2, `${cmd} 应拒绝 --interaction-states`)
    const report = JSON.parse(fs.readFileSync(path.join(outDir, 'report.json'), 'utf8'))
    assert.equal(report.issues[0].rule, 'cli-args-invalid')
    assert.ok(!report.issues[0].details.allowedFlags.includes('--interaction-states'))

    const outDir2 = path.join(tmpRoot, `guard2-${cmd}`)
    const code2 = await runCli([cmd, '--no-interaction-states', '--out-dir', outDir2])
    assert.equal(code2, 2)
  }

  const logs = []
  const origLog = console.log
  console.log = (...args) => logs.push(args.join(' '))
  try {
    const helpCode = await runCli(['visual', '--help'])
    assert.equal(helpCode, 0)
  } finally {
    console.log = origLog
  }
  const helpText = logs.join('\n')
  assert.ok(helpText.includes('--interaction-states / --no-interaction-states'))
  assert.ok(helpText.includes('screenshots/interaction/'))
})
