import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import fsSync from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import {
  BIN_PATH,
  FIXTURE_ZH,
  QA_ROOT,
  makeTempDir,
  readReport,
  runProcess,
  runQaCli,
  isPortBindable,
  isPortListening,
  listenOnPort,
} from './helpers/test-utils.mjs'

let distDir = ''
let builtHtml = ''
let baselineHeadlessEdge = 0

const countHeadlessEdge = () => {
  try {
    const out = execFileSync('powershell.exe', [
      '-NoProfile', '-Command',
      "(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*--headless*' } | Measure-Object).Count",
    ], { encoding: 'utf8', timeout: 15_000 }).trim()
    const n = Number(out)
    return Number.isFinite(n) ? n : 0
  } catch {
    return 0
  }
}

before(async () => {
  baselineHeadlessEdge = countHeadlessEdge()
  distDir = await makeTempDir('proc-dist-')
  await build({
    root: FIXTURE_ZH,
    configFile: path.join(FIXTURE_ZH, 'vite.config.ts'),
    logLevel: 'error',
    build: { outDir: distDir, emptyOutDir: true },
  })
  builtHtml = path.join(distDir, 'index.html')
}, { timeout: 120_000 })

after(async () => {
  await new Promise((r) => setTimeout(r, 1000))
  const endCount = countHeadlessEdge()
  assert.ok(endCount <= baselineHeadlessEdge, `测试结束后无头 Edge 进程未清理：基线 ${baselineHeadlessEdge}，结束 ${endCount}`)
  if (distDir) await fs.rm(distDir, { recursive: true, force: true })
})

test('§9.5-1 预占 7100/5173/7148/7152 等常见端口，默认 QA 不受影响', async () => {
  const preoccupied = []
  const boundPorts = []
  for (const port of [7100, 5173, 7148, 7152]) {
    try {
      preoccupied.push(await listenOnPort(port))
      boundPorts.push(port)
    } catch {
      // port already occupied by someone else: still counts as occupied
      boundPorts.push(port)
    }
  }
  assert.ok(boundPorts.includes(7100))
  try {
    const outDir = await makeTempDir('proc-ports-')
    const res = await runQaCli(['visual', '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', outDir], { cwd: FIXTURE_ZH })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.ok(report.serverPort && !boundPorts.includes(report.serverPort), `QA 端口 ${report.serverPort} 不应使用被预占端口`)
    assert.equal(await isPortBindable(report.serverPort), true, 'QA 结束后其临时端口应可重新绑定')
    await fs.rm(outDir, { recursive: true, force: true })
  } finally {
    for (const server of preoccupied) await new Promise((r) => server.close(r))
  }
})

test('§9.5-2 同一课件并行运行两个 visual：均成功且使用不同端口，结束后均释放', async () => {
  const outA = await makeTempDir('proc-par-a-')
  const outB = await makeTempDir('proc-par-b-')
  try {
    const [resA, resB] = await Promise.all([
      runQaCli(['visual', '--slides', '1-2', '--locales', 'zh-CN', '--out-dir', outA], { cwd: FIXTURE_ZH }),
      runQaCli(['visual', '--slides', '1-2', '--locales', 'zh-CN', '--out-dir', outB], { cwd: FIXTURE_ZH }),
    ])
    assert.equal(resA.status, 0, resA.combined)
    assert.equal(resB.status, 0, resB.combined)
    const portA = readReport(outA).serverPort
    const portB = readReport(outB).serverPort
    assert.ok(portA && portB && portA !== portB, `并行 QA 应使用不同端口：${portA} vs ${portB}`)
    assert.equal(await isPortBindable(portA), true)
    assert.equal(await isPortBindable(portB), true)
  } finally {
    await fs.rm(outA, { recursive: true, force: true })
    await fs.rm(outB, { recursive: true, force: true })
  }
})

test('§9.5-3 连续多轮 QA 后无新增残留 Vite 监听端口', async () => {
  const ports = []
  for (let round = 1; round <= 3; round += 1) {
    const outDir = await makeTempDir(`proc-seq-${round}-`)
    const res = await runQaCli(['visual', '--slides', '1', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', outDir], { cwd: FIXTURE_ZH })
    assert.equal(res.status, 0, `第 ${round} 轮失败：${res.combined}`)
    const port = readReport(outDir).serverPort
    ports.push(port)
    assert.equal(await isPortListening(port), false, `第 ${round} 轮端口 ${port} 仍在监听`)
    assert.equal(await isPortBindable(port), true, `第 ${round} 轮端口 ${port} 不可重新绑定`)
    await fs.rm(outDir, { recursive: true, force: true })
  }
  assert.equal(new Set(ports).size >= 2, true, `多轮应使用系统分配端口（实际 ${ports.join(',')}）`)
})

test('§9.5-4 人为页面断言失败：QA 非零退出，报告写盘，浏览器与 server 已关闭', async () => {
  const outDir = await makeTempDir('proc-fail-')
  try {
    const res = await runQaCli([
      'visual', '--query', '?case=overflow', '--slides', '1', '--locales', 'zh-CN', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0)
    assert.equal(res.timedOut, false, '失败时也应完成清理并自然退出，不应卡到超时强杀')
    const report = readReport(outDir)
    assert.equal(report.ok, false)
    assert.equal(report.details.cleanupDone, true)
    assert.ok(report.serverPort)
    assert.equal(await isPortBindable(report.serverPort), true)
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§9.5-5 SIGINT / SIGTERM 触发同一套异步清理，自然退出且端口释放、报告写盘', async () => {
  const signalHelper = path.join(QA_ROOT, 'tests', 'helpers', 'sigint-child.mjs')
  for (const [signal, expectedExit] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    const outDir = await makeTempDir(`proc-${signal}-`)
    try {
      const res = await runProcess(process.execPath, [
        signalHelper,
        'visual', '--slides', '1-3', '--locales', 'zh-CN', '--out-dir', outDir,
      ], {
        cwd: FIXTURE_ZH,
        timeout: 90_000,
        env: { SLIDECRAFT_QA_SELF_SIGNAL: signal, SLIDECRAFT_QA_SELF_SIGNAL_DELAY_MS: '3800' },
      })
      assert.equal(res.timedOut, false, `${signal} 后进程卡死未退出：${res.combined.slice(-1500)}`)
      assert.equal(res.status, expectedExit, `${signal} 期望退出码 ${expectedExit}，输出：${res.combined.slice(-1500)}`)
      assert.ok(res.stdout.includes(`收到 ${signal}`), '应进入信号处理逻辑')
      assert.ok(res.stdout.includes(`信号清理完成 (${signal})`), `应完成统一异步清理后再退出（status=${res.status}, timedOut=${res.timedOut}）：${res.combined.slice(-600)}`)
      const report = readReport(outDir)
      assert.equal(report.details.cleanupDone, true)
      assert.ok(report.serverPort)
      assert.equal(await isPortBindable(report.serverPort), true, `${signal} 后 Vite 端口应已释放`)
    } finally {
      await fs.rm(outDir, { recursive: true, force: true })
    }
  }
})

test('§9.5-6 --base-url 复用外部服务：结束后外部服务仍可访问；不可达时直接非零失败不 fallback', async () => {
  const htmlBuffer = await fs.readFile(builtHtml)
  const externalServer = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(htmlBuffer)
  })
  await new Promise((resolve) => externalServer.listen(0, '127.0.0.1', resolve))
  const externalUrl = `http://127.0.0.1:${externalServer.address().port}/`
  const outDir = await makeTempDir('proc-baseurl-')
  try {
    const res = await runQaCli([
      'visual', '--base-url', externalUrl, '--slides', '1-2', '--locales', 'zh-CN', '--no-reduced-motion', '--out-dir', outDir,
    ], { cwd: FIXTURE_ZH })
    assert.equal(res.status, 0, res.combined)
    const report = readReport(outDir)
    assert.equal(report.serverUrl, undefined, '--base-url 模式不应启动内部 Vite server')
    assert.equal(report.serverPort, undefined)
    const response = await fetch(externalUrl)
    assert.equal(response.status, 200, 'QA 结束后外部 --base-url 服务必须仍然可访问')

    // 不可达 base-url 直接失败
    const tmpServer = await listenOnPort(0)
    const closedPort = tmpServer.address().port
    await new Promise((r) => tmpServer.close(r))
    const badOut = path.join(outDir, 'unreachable')
    const badRes = await runQaCli(['smoke', '--base-url', `http://127.0.0.1:${closedPort}/`, '--out-dir', badOut], { cwd: FIXTURE_ZH })
    assert.notEqual(badRes.status, 0)
    const badReport = readReport(badOut)
    assert.ok(badReport.issues.some((i) => i.rule === 'base-url-unreachable'), JSON.stringify(badReport.issues))
    assert.equal(badReport.serverUrl, undefined, '不可达时不允许悄悄 fallback 启动新服务器')
  } finally {
    await new Promise((resolve) => externalServer.close(resolve))
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('§9.5-7 offline 全程不监听新 HTTP/TCP 端口（net.Server.listen 守卫 + 正向对照）', async () => {
  const guardPath = path.join(QA_ROOT, 'tests', 'helpers', 'net-guard.mjs')
  const guardUrl = pathToFileURL(guardPath).href
  const outDir = await makeTempDir('offline-nolisten-')
  try {
    const res = await runProcess(process.execPath, [
      '--import', guardUrl,
      BIN_PATH,
      'offline', '--html', builtHtml, '--out-dir', outDir,
    ])
    assert.equal(res.status, 0, `offline 在禁止任何 TCP listen 的守卫下应通过：${res.combined}`)
    assert.equal(readReport(outDir).ok, true)
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }

  // 正向对照：证明守卫确实会拦截并阻断 TCP listen
  const control = await runProcess(process.execPath, [
    '--import', guardUrl,
    '-e', "const net = require('node:net'); net.createServer().listen(0, '127.0.0.1')",
  ])
  assert.notEqual(control.status, 0)
  assert.ok(control.stderr.includes('[net-guard]'), control.stderr)
})

test('§15-11 浏览器路径错误与服务器启动失败返回非零，且已创建资源被清理、报告写盘', async () => {
  const outBrowser = await makeTempDir('neg-browser-path-')
  try {
    const res = await runQaCli([
      'visual', '--edge-path', path.join(outBrowser, 'nonexistent', 'msedge.exe'),
      '--slides', '1', '--locales', 'zh-CN', '--out-dir', outBrowser,
    ], { cwd: FIXTURE_ZH })
    assert.notEqual(res.status, 0, '浏览器路径错误必须非零退出')
    assert.equal(res.timedOut, false)
    const report = readReport(outBrowser)
    assert.equal(report.ok, false)
    assert.ok(report.issues.some((i) => i.rule === 'browser-path-invalid'), JSON.stringify(report.issues.map((i) => i.rule)))
    assert.equal(report.details.cleanupDone, true)
    assert.ok(report.serverPort, '浏览器启动前已启动临时 server')
    assert.equal(await isPortBindable(report.serverPort), true, '浏览器启动失败后临时 server 端口必须已关闭')
  } finally {
    await fs.rm(outBrowser, { recursive: true, force: true })
  }

  const badRoot = await makeTempDir('bad-vite-root-')
  const outServer = await makeTempDir('neg-server-out-')
  try {
    await fs.writeFile(path.join(badRoot, 'index.html'), '<div id="app"></div>', 'utf8')
    await fs.writeFile(path.join(badRoot, 'vite.config.ts'), 'export default { plugins: [ { name: ', 'utf8')
    const res = await runQaCli(['visual', '--root', badRoot, '--out-dir', outServer])
    assert.notEqual(res.status, 0, '服务器配置损坏必须非零退出')
    assert.equal(res.timedOut, false)
    const report = readReport(outServer)
    assert.equal(report.ok, false)
    assert.equal(report.details.cleanupDone, true)
  } finally {
    await fs.rm(badRoot, { recursive: true, force: true })
    await fs.rm(outServer, { recursive: true, force: true })
  }
})
