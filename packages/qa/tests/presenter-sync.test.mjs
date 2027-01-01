// 多屏逻辑与同步仿真测试（Playwright 编排层）。
// 本文件放在 packages/qa/tests 而非 core/tests：复用 QA 的 playwright-core 依赖、launchEdge 本机 Edge 查找
// 与 startQaServer 临时 Vite 生命周期管理；QA test:unit 只匹配 *-unit.test.mjs 不会带入浏览器测试，
// 完整 npm test 按 --test-concurrency=1 串行执行本文件。core/tests 保持纯 Node 无浏览器约束。
// 注意：本测试通过 mock getScreenDetails / requestFullscreen 验证多屏逻辑与同步仿真，不代表实机 Window Management
// 权限、跨屏全屏实际落屏或 OS 扩展模式已验收（实机验收见 docs/deployment.md）。
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'

import { startQaServer } from '../src/server.ts'
import { launchEdge } from '../src/browser.ts'
import { QA_ROOT } from './helpers/test-utils.mjs'

const FIXTURE = path.join(QA_ROOT, 'fixtures', 'presenter-sync')
let server
let browser

before(async () => {
  server = await startQaServer({ cwd: FIXTURE })
  browser = await launchEdge()
}, { timeout: 120_000 })

after(async () => {
  await browser?.close().catch(() => undefined)
  await server?.close().catch(() => undefined)
})

const INIT_MOCK = `
(() => {
  if (window.__pr6PresenterMockInstalled) return
  window.__pr6PresenterMockInstalled = true
  const mainScreen = { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1080, width: 1920, height: 1080, isInternal: true, label: 'Mock Main' }
  const secondScreen = { availLeft: 1920, availTop: 0, availWidth: 2560, availHeight: 1440, width: 2560, height: 1440, isInternal: false, label: 'Mock External' }
  window.__pr6PresenterMock = {
    screenMode: 'resolve',
    fullscreenMode: 'resolve',
    fullscreenEl: null,
    requestOrder: [],
    fullscreenCalls: [],
    windowOpenCalls: [],
    screens: { main: mainScreen, second: secondScreen },
  }
  window.getScreenDetails = async () => {
    window.__pr6PresenterMock.requestOrder.push('getScreenDetails')
    if (window.__pr6PresenterMock.screenMode === 'reject') {
      throw new DOMException('mock window management permission denied', 'NotAllowedError')
    }
    return {
      screens: [mainScreen, secondScreen],
      currentScreen: mainScreen,
      addEventListener() {},
      removeEventListener() {},
    }
  }
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    get: () => window.__pr6PresenterMock.fullscreenEl,
  })
  Element.prototype.requestFullscreen = function requestFullscreenMock(options) {
    window.__pr6PresenterMock.requestOrder.push(options && options.screen ? 'requestFullscreen:screen' : 'requestFullscreen:plain')
    window.__pr6PresenterMock.fullscreenCalls.push(options ? JSON.parse(JSON.stringify(options)) : null)
    if (window.__pr6PresenterMock.fullscreenMode === 'reject' && options && options.screen) {
      return Promise.reject(new DOMException('mock cross-screen fullscreen denied', 'NotAllowedError'))
    }
    window.__pr6PresenterMock.fullscreenEl = document.documentElement
    document.dispatchEvent(new Event('fullscreenchange'))
    return Promise.resolve()
  }
  document.exitFullscreen = async () => {
    window.__pr6PresenterMock.fullscreenEl = null
    document.dispatchEvent(new Event('fullscreenchange'))
  }
  const originalOpen = window.open.bind(window)
  window.open = function openMock(url, target, features) {
    window.__pr6PresenterMock.requestOrder.push('window.open')
    window.__pr6PresenterMock.windowOpenCalls.push({ url: String(url), target: String(target ?? ''), features: String(features ?? '') })
    return originalOpen(url, target, features)
  }
})()
`

const makeContext = async (options = {}) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...options,
  })
  await context.addInitScript(INIT_MOCK)
  if (options.timingOverrides) {
    await context.addInitScript((timing) => {
      window.__SLIDECRAFT_PRESENTER_TIMING__ = timing
    }, options.timingOverrides)
  }
  return context
}

const audienceSlideState = (page) => page.evaluate(() => {
  const canvas = document.querySelector('.audience-shell [data-slidecraft-canvas]') || document.querySelector('.app-shell [data-slidecraft-canvas]')
  return {
    slideId: canvas?.querySelector('[data-slide-id]')?.getAttribute('data-slide-id') ?? '',
    hash: location.hash,
    lang: document.documentElement.lang,
    roleAudience: Boolean(document.querySelector('main.audience-shell')),
    roleNormal: Boolean(document.querySelector('.app-shell')),
    tabs: Array.from(document.querySelectorAll('.tab-panel')).map((tp) => tp.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim() ?? ''),
    stepProgress: document.querySelector('.step-reveal__progress')?.textContent?.trim() ?? '',
    stepVisibleCount: Array.from(document.querySelectorAll('.step-reveal__step')).filter((li) => li.classList.contains('step-reveal__step--visible')).length,
    lightboxOpen: Boolean(document.querySelector('dialog.image-lightbox[open]')),
  }
})

const presenterCurrentProgress = (page) => page.evaluate(() => (
  document.querySelector('.current-slide .step-reveal__progress')?.textContent?.trim() ?? ''
))

const startAutoSession = async (context, label = '') => {
  const audiencePage = await context.newPage()
  audiencePage.on('pageerror', (err) => console.error(`[audience pageerror ${label}]`, err.message))
  await audiencePage.goto(`${server.url}#/1`, { waitUntil: 'domcontentloaded' })
  await audiencePage.waitForSelector('.app-shell [data-slidecraft-canvas]')
  await audiencePage.waitForSelector('button[title="演讲者"]', { state: 'visible' })

  const [presenterPage] = await Promise.all([
    context.waitForEvent('page', { timeout: 20_000 }),
    audiencePage.click('button[title="演讲者"]'),
  ])
  presenterPage.on('pageerror', (err) => console.error(`[presenter pageerror ${label}]`, err.message))
  await presenterPage.waitForSelector('.presenter-shell', { timeout: 20_000 })
  await audiencePage.waitForSelector('main.audience-shell', { timeout: 20_000 })
  await presenterPage.waitForSelector('.connection-status--connected', { timeout: 10_000 })
  return { audiencePage, presenterPage }
}

test('自动授权顺序：先副屏跨屏全屏后主屏开弹窗，翻页/语言/步进/双页签/图片预览同步且按 slideId 与 previewSeq 隔离', { timeout: 120_000 }, async () => {
  const context = await makeContext()
  try {
    const { audiencePage, presenterPage } = await startAutoSession(context, 'auto-sync')

    // 1. 调用顺序与参数：getScreenDetails -> requestFullscreen({screen: 副屏}) -> window.open
    const mockData = await audiencePage.evaluate(() => ({
      requestOrder: window.__pr6PresenterMock.requestOrder,
      fullscreenCalls: window.__pr6PresenterMock.fullscreenCalls,
      windowOpenCalls: window.__pr6PresenterMock.windowOpenCalls,
    }))
    assert.deepEqual(mockData.requestOrder.slice(0, 3), ['getScreenDetails', 'requestFullscreen:screen', 'window.open'])
    assert.equal(mockData.fullscreenCalls.length, 1)
    assert.equal(mockData.fullscreenCalls[0].screen.availLeft, 1920)
    assert.equal(mockData.fullscreenCalls[0].screen.availWidth, 2560)
    assert.equal(mockData.fullscreenCalls[0].screen.isInternal, false)
    assert.equal(mockData.windowOpenCalls.length, 1)
    const presenterUrl = new URL(mockData.windowOpenCalls[0].url)
    const sessionId = presenterUrl.searchParams.get('session')
    assert.ok(sessionId && presenterPage.url().includes(`session=${encodeURIComponent(sessionId)}`))
    assert.equal(presenterUrl.hash, '#/1')
    assert.ok(mockData.windowOpenCalls[0].features.includes('left=0'), '演讲者弹窗定位在主屏 availLeft')

    // 2. presenter 翻页 -> audience slideIndex/hash 同步；再验证 audience hash 不反向驱动 presenter
    await presenterPage.locator('.presenter-footer > button').nth(1).click()
    await audiencePage.waitForFunction(() => window.location.hash === '#/2', undefined, { timeout: 5000 })
    let aud = await audiencePage.evaluate(() => ({ id: document.querySelector('[data-slide-id]')?.getAttribute('data-slide-id'), hash: location.hash }))
    assert.deepEqual(aud, { id: 'sync-next', hash: '#/2' })

    await presenterPage.locator('.presenter-footer > button').nth(0).click()
    await audiencePage.waitForFunction(() => window.location.hash === '#/1', undefined, { timeout: 5000 })

    // 切语言 -> audience locale 同步
    await presenterPage.locator('.presenter-header .language-picker__trigger').click()
    await presenterPage.locator('.presenter-header .language-picker__option[data-locale="en"]').click()
    await audiencePage.waitForFunction(() => document.documentElement.lang === 'en', undefined, { timeout: 5000 })
    assert.ok((await audiencePage.locator('.slide__title').first().innerText()).includes('Dual-screen interaction sync main'))

    await presenterPage.locator('.presenter-header .language-picker__trigger').click()
    await presenterPage.locator('.presenter-header .language-picker__option[data-locale="zh-CN"]').click()
    await audiencePage.waitForFunction(() => document.documentElement.lang === 'zh-CN', undefined, { timeout: 5000 })

    // 3. 步进同步：presenter 当前页 StepReveal 点击下一步 -> audience 同步，下一页预览不被污染
    assert.equal(await presenterCurrentProgress(presenterPage), '0 / 3')
    const nextPreviewBefore = await presenterPage.locator('.next-slide .step-reveal__progress').innerText()
    assert.equal(nextPreviewBefore.trim(), '0 / 3')

    await presenterPage.locator('.current-slide .step-reveal__button--primary').first().click()
    await audiencePage.waitForFunction(() => document.querySelector('.step-reveal__progress')?.textContent?.trim() === '1 / 3', undefined, { timeout: 5000 })
    aud = await audiencePage.evaluate(() => ({ stepVisibleCount: document.querySelectorAll('.step-reveal__step--visible').length }))
    assert.equal(aud.stepVisibleCount, 1)

    // 键盘步进链路：ArrowRight 由 StepReveal capture 消费推进步进，不直接翻页
    await presenterPage.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
    await presenterPage.keyboard.press('ArrowRight')
    await audiencePage.waitForFunction(() => document.querySelector('.step-reveal__progress')?.textContent?.trim() === '2 / 3', undefined, { timeout: 5000 })
    assert.equal(await presenterPage.evaluate(() => location.hash), '#/1', '步进未消费完前键盘不应翻页')
    assert.equal((await presenterPage.locator('.next-slide .step-reveal__progress').innerText()).trim(), '0 / 3', '下一页预览 StepReveal 不被当前页步进污染')

    // 4. 同页两个 TabPanel 各自独立同步，不串台
    const alphaSecondTab = presenterPage.locator('.current-slide .tab-panel').nth(0).locator('button[role="tab"]').nth(1)
    await alphaSecondTab.click()
    await audiencePage.waitForFunction(() => {
      const active = Array.from(document.querySelectorAll('.tab-panel'))[0]?.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()
      return active === 'Alpha Two'
    }, undefined, { timeout: 5000 })
    let activeTabs = (await audienceSlideState(audiencePage)).tabs
    assert.deepEqual(activeTabs, ['Alpha Two', 'Beta One'], '切第一个 TabPanel 不改变第二个 TabPanel')
    assert.equal(await audiencePage.locator('.alpha-panel-two').isVisible(), true)
    assert.equal(await audiencePage.locator('.alpha-panel-one').isVisible(), false)

    await presenterPage.locator('.current-slide .tab-panel').nth(1).locator('button[role="tab"]').nth(1).click()
    await audiencePage.waitForFunction(() => {
      const active = Array.from(document.querySelectorAll('.tab-panel'))[1]?.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim()
      return active === 'Beta Two'
    }, undefined, { timeout: 5000 })
    activeTabs = (await audienceSlideState(audiencePage)).tabs
    assert.deepEqual(activeTabs, ['Alpha Two', 'Beta Two'])
    assert.equal(await audiencePage.locator('.beta-panel-two').isVisible(), true)

    // 5. 图片预览 previewSeq 同步与观众 Esc 本地去重
    await audiencePage.evaluate((sid) => {
      const ch = new BroadcastChannel(`slidecraft-presenter:${sid}`)
      window.__pr6ProbeChannel = ch
      window.__pr6States = []
      ch.onmessage = (event) => {
        if (event.data?.type === 'state') window.__pr6States.push(event.data)
      }
    }, sessionId)

    await presenterPage.locator('.current-slide .image-figure__canvas--button').click()
    await presenterPage.waitForSelector('dialog.image-lightbox[open]', { state: 'visible', timeout: 5000 })
    await audiencePage.waitForSelector('dialog.image-lightbox[open]', { state: 'visible', timeout: 5000 })
    const presenterImgSrc = await presenterPage.locator('dialog.image-lightbox img').getAttribute('src')
    const audienceImgSrc = await audiencePage.locator('dialog.image-lightbox img').getAttribute('src')
    assert.equal(audienceImgSrc, presenterImgSrc, '观众打开的预览图 src 与演讲者一致')

    // 观众本地 Esc 只关本地，演讲者预览保持打开
    await audiencePage.keyboard.press('Escape')
    await audiencePage.waitForFunction(() => !document.querySelector('dialog.image-lightbox[open]'), undefined, { timeout: 5000 })
    assert.equal(await presenterPage.locator('dialog.image-lightbox[open]').count(), 1, '观众 Esc 不应关闭 presenter 预览')

    // 用相同 previewSeq 的 state 重放（模拟心跳/周期状态）：不得重开已被观众 Esc 关闭的预览
    const lastStatePreview = await audiencePage.evaluate(() => {
      const last = window.__pr6States.filter((s) => s.preview).slice(-1)[0]
      return { seq: last?.previewSeq, hasPreview: Boolean(last?.preview) }
    })
    assert.ok(lastStatePreview.hasPreview && typeof lastStatePreview.seq === 'number')
    await audiencePage.evaluate(() => {
      const last = window.__pr6States.filter((s) => s.preview).slice(-1)[0]
      window.__pr6ProbeChannel.postMessage(last)
    })
    await audiencePage.waitForTimeout(400)
    assert.equal(await audiencePage.locator('dialog.image-lightbox[open]').count(), 0, '相同 previewSeq 重放不应重开预览')

    // presenter 主动关闭（preview: null + 新 previewSeq）-> 观众保持关闭；再打开新 previewSeq -> 观众重新同步打开
    await presenterPage.locator('.image-lightbox__close').click()
    await presenterPage.waitForFunction(() => !document.querySelector('dialog.image-lightbox[open]'), undefined, { timeout: 5000 })
    await audiencePage.waitForTimeout(300)
    assert.equal(await audiencePage.locator('dialog.image-lightbox[open]').count(), 0)

    await presenterPage.locator('.current-slide .image-figure__canvas--button').click()
    await audiencePage.waitForSelector('dialog.image-lightbox[open]', { state: 'visible', timeout: 5000 })

    // 观众再次打开后由 presenter 关闭预览 -> 观众也关闭
    await presenterPage.locator('.image-lightbox__close').click()
    await audiencePage.waitForFunction(() => !document.querySelector('dialog.image-lightbox[open]'), undefined, { timeout: 5000 })

    // 辅助目检截图：presenter 与 audience 关键状态同步后保存到 /tmp/pr6-screenshots
    await presenterPage.locator('.current-slide .step-reveal__button--primary').first().click().catch(() => undefined)
    await audiencePage.waitForTimeout(300)
    const fs = await import('node:fs/promises')
    await fs.mkdir('/tmp/pr6-screenshots', { recursive: true })
    await presenterPage.screenshot({ path: '/tmp/pr6-screenshots/presenter-sim-presenter.png' }).catch(() => undefined)
    await audiencePage.screenshot({ path: '/tmp/pr6-screenshots/presenter-sim-audience.png' }).catch(() => undefined)

    assert.equal(await presenterCurrentProgress(presenterPage), '3 / 3')
    assert.equal(await audiencePage.evaluate(() => document.querySelector('.step-reveal__progress')?.textContent?.trim()), '3 / 3')

    // audience 本地 hash 不反向驱动（hashchange 拉回 presenter 当前页码）
    await audiencePage.evaluate(() => { window.location.hash = '/3' })
    await audiencePage.waitForFunction(() => window.location.hash === '#/1', undefined, { timeout: 5000 })
    assert.equal(await presenterPage.evaluate(() => document.querySelector('.presenter-counter strong')?.textContent), '1')
  } finally {
    await context.close().catch(() => undefined)
  }
})

test('权限拒绝与跨屏全屏失败自动回退兼容双窗口且手动模式同步可用', { timeout: 120_000 }, async () => {
  for (const mode of ['permission', 'fullscreen']) {
    const context = await makeContext()
    try {
      const audiencePage = await context.newPage()
      await audiencePage.goto(`${server.url}#/1`, { waitUntil: 'domcontentloaded' })
      await audiencePage.waitForSelector('button[title="演讲者"]', { state: 'visible' })
      await audiencePage.evaluate((m) => {
        if (m === 'permission') window.__pr6PresenterMock.screenMode = 'reject'
        else window.__pr6PresenterMock.fullscreenMode = 'reject'
      }, mode)

      const [presenterPage] = await Promise.all([
        context.waitForEvent('page', { timeout: 20_000 }),
        audiencePage.click('button[title="演讲者"]'),
      ])
      await presenterPage.waitForSelector('.presenter-shell', { timeout: 20_000 })
      await audiencePage.waitForSelector('main.audience-shell .audience-controls', { state: 'visible', timeout: 10_000 })
      await audiencePage.waitForSelector('.audience-shell [data-slidecraft-canvas]', { timeout: 10_000 })

      const mockInfo = await audiencePage.evaluate(() => ({
        screenCalls: window.__pr6PresenterMock.fullscreenCalls,
        openCalls: window.__pr6PresenterMock.windowOpenCalls,
        order: window.__pr6PresenterMock.requestOrder,
      }))
      assert.equal(mockInfo.screenCalls.length, mode === 'fullscreen' ? 1 : 0)
      assert.ok(mockInfo.openCalls[0].features.includes('popup=yes,width=1200,height=800'), `${mode} 回退弹窗不带副屏定位坐标`)
      assert.equal(new URL(mockInfo.openCalls[0].url).searchParams.get('presenter'), '1')
      assert.equal(await audiencePage.evaluate(() => document.querySelector('.audience-shell') !== null), true)

      // 手动模式仍可通过 BroadcastChannel 同步翻页
      await presenterPage.locator('.presenter-footer > button').nth(1).click()
      await audiencePage.waitForFunction(() => document.querySelector('.audience-shell [data-slide-id]')?.getAttribute('data-slide-id') === 'sync-next', undefined, { timeout: 5000 })
      assert.equal(await presenterPage.evaluate(() => window.__pr6PresenterMock.requestOrder.filter((x) => x === 'getScreenDetails').length), 0, 'presenter 弹窗自身不请求屏幕详情')
    } finally {
      await context.close().catch(() => undefined)
    }
  }
})

test('刷新演讲者弹窗后按 URL 中同一 sessionId 重连，观众保持 audience 并恢复后续交互同步', { timeout: 120_000 }, async () => {
  const context = await makeContext()
  try {
    const { audiencePage, presenterPage } = await startAutoSession(context, 'reconnect')
    const before = new URL(presenterPage.url())
    const sessionId = before.searchParams.get('session')
    assert.ok(sessionId)

    await presenterPage.locator('.presenter-footer > button').nth(1).click()
    await audiencePage.waitForFunction(() => window.location.hash === '#/2', undefined, { timeout: 5000 })
    await presenterPage.locator('.presenter-header .language-picker__trigger').click()
    await presenterPage.locator('.presenter-header .language-picker__option[data-locale="en"]').click()
    await audiencePage.waitForFunction(() => document.documentElement.lang === 'en', undefined, { timeout: 5000 })

    await presenterPage.reload({ waitUntil: 'domcontentloaded' })
    await presenterPage.waitForSelector('.presenter-shell', { timeout: 20_000 })
    await presenterPage.waitForSelector('.connection-status--connected', { timeout: 10_000 })
    await audiencePage.waitForTimeout(500)

    assert.equal(new URL(presenterPage.url()).searchParams.get('session'), sessionId, '刷新后 sessionId 保持不变')
    assert.equal(await presenterPage.evaluate(() => location.hash), '#/2', '刷新后弹窗保留当前页 hash')
    assert.equal(audiencePage.isClosed(), false)
    assert.equal((await audienceSlideState(audiencePage)).roleAudience, true, '观众刷新演讲者弹窗期间始终保持 audience 视图')
    assert.equal(await audiencePage.evaluate(() => document.documentElement.lang), 'en', '观众语言保持演讲者同步的 en')
    assert.equal(await audiencePage.evaluate(() => location.hash), '#/2')

    // 重连后后续翻页与步进继续同步
    await presenterPage.locator('.presenter-footer > button').nth(1).click()
    await audiencePage.waitForFunction(() => window.location.hash === '#/3', undefined, { timeout: 5000 })
    assert.equal(await audiencePage.locator('[data-slide-id="sync-third"]').count(), 1)

    await presenterPage.locator('.presenter-footer > button').nth(0).click()
    await presenterPage.locator('.presenter-footer > button').nth(0).click()
    await audiencePage.waitForFunction(() => window.location.hash === '#/1', undefined, { timeout: 5000 })
    await presenterPage.locator('.current-slide .step-reveal__button--primary').first().click()
    await audiencePage.waitForFunction(() => document.querySelector('.step-reveal__progress')?.textContent?.trim() === '1 / 3', undefined, { timeout: 5000 })
  } finally {
    await context.close().catch(() => undefined)
  }
})

test('注入缩短计时参数在 1 秒内验证心跳超时熄灯、恢复连接与观众本端恢复普通演示', { timeout: 60_000 }, async () => {
  const context = await makeContext({
    timingOverrides: {
      livenessIntervalMs: 80,
      presenterHeartbeatIntervalMs: 120,
      audienceHeartbeatIntervalMs: 120,
      audienceLivenessGraceMs: 450,
      presenterLivenessGraceMs: 450,
      handshakeTimeoutMs: 8000,
    },
  })
  try {
    const { audiencePage, presenterPage } = await startAutoSession(context, 'timing')
    await presenterPage.evaluate(() => {
      const original = BroadcastChannel.prototype.postMessage
      window.__pr6OrigPost = original
      window.__pr6DropOutgoing = false
      BroadcastChannel.prototype.postMessage = function patchedPost(data) {
        if (window.__pr6DropOutgoing) return
        return original.call(this, data)
      }
    })
    // 观众端同样拦截 outgoing，方便双向分别制造静默
    await audiencePage.evaluate(() => {
      const original = BroadcastChannel.prototype.postMessage
      window.__pr6OrigPost = original
      window.__pr6DropOutgoing = false
      BroadcastChannel.prototype.postMessage = function patchedPost(data) {
        if (window.__pr6DropOutgoing) return
        return original.call(this, data)
      }
    })

    // 初始健康：指示灯亮
    assert.equal(await presenterPage.locator('.connection-status--connected').count(), 1)

    // 观众静默 -> presenter 在缩短 grace 后判定 audience 失联、指示灯熄灯（audienceConnected=false），自身不关窗
    const t0 = Date.now()
    await audiencePage.evaluate(() => { window.__pr6DropOutgoing = true })
    await presenterPage.waitForFunction(() => !document.querySelector('.connection-status--connected'), undefined, { timeout: 2000 })
    const dimMs = Date.now() - t0
    assert.ok(dimMs < 1500, `心跳超时熄灯应在 1.5s 内完成，实际 ${dimMs}ms`)
    assert.equal(presenterPage.isClosed(), false)
    assert.equal((await audienceSlideState(audiencePage)).roleAudience, true, '观众未收到断连消息且仍收到 presenter 心跳，应保持 audience')

    // 恢复观众消息并发送 audience-ready -> presenter 恢复 connected 状态
    await audiencePage.evaluate((sid) => {
      window.__pr6DropOutgoing = false
      const ch = new BroadcastChannel(`slidecraft-presenter:${sid}`)
      ch.postMessage({ type: 'audience-ready' })
      setTimeout(() => ch.close(), 200)
    }, new URL(presenterPage.url()).searchParams.get('session'))
    await presenterPage.waitForSelector('.connection-status--connected', { timeout: 2000 })

    // presenter 静默 -> 观众超过 presenterLivenessGraceMs 后本端恢复普通演示（不关闭 presenter 窗口）
    const t1 = Date.now()
    await presenterPage.evaluate(() => { window.__pr6DropOutgoing = true })
    await audiencePage.waitForSelector('.app-shell [data-slidecraft-canvas]', { timeout: 2000 })
    const recoveredMs = Date.now() - t1
    assert.ok(recoveredMs < 1500, `观众心跳超时本端恢复应在 1.5s 内完成，实际 ${recoveredMs}ms`)
    assert.equal(await audiencePage.evaluate(() => Boolean(document.querySelector('main.audience-shell'))), false)
    assert.equal(presenterPage.isClosed(), false)
  } finally {
    await context.close().catch(() => undefined)
  }
})
