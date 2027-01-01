import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runTarballConsumerVerification } from '../../../scripts/verify-tarball-consumer.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

test('W9.3 tarball 在仓库外干净安装（非 symlink、无 allowImportingTsExtensions、content/visual/offline/vite build 全过、LF 行尾）', { timeout: 900_000 }, async (t) => {
  const screenshotOutDir = path.join(repoRoot, '.slidecraft-qa', 'tarball-install-screenshots')
  const result = await runTarballConsumerVerification({ withBrowser: true, screenshotOutDir })
  assert.equal(result.ok, true)
  assert.equal(result.withBrowser, true)
  t.diagnostic(`tarball 验证各阶段耗时：${JSON.stringify(result.timings)}`)
  t.diagnostic(`代表页截图已保留供实看：${screenshotOutDir}`)
})
