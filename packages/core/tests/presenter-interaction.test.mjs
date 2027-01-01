import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createRenderer, h, nextTick, provide, reactive } from 'vue'
import { parsePresenterMessage } from '../src/core/presenterProtocol.ts'
import { resolvePresenterSessionTiming, DEFAULT_PRESENTER_SESSION_TIMING } from '../src/core/presenterSessionMachine.ts'
import {
  buildTabInteractionKey,
  clampStepValue,
  createAudienceInteractionTracker,
  createSlideInteractionStore,
  reduceAudienceInteractionState,
  resolveControlledTabId,
  resolveStepRevealViewState,
  slideInteractionKey,
} from '../src/runtime/slideInteraction.ts'
import { slideContextKey } from '../src/runtime/slideContext.ts'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

test('parsePresenterMessage 透传合法 steps/activeTabs/preview/previewSeq 并剥离未知字段', () => {
  const parsed = parsePresenterMessage({
    type: 'state',
    slideIndex: 2,
    locale: 'en',
    steps: { 'slide-a': 3, 'slide-b': 0 },
    activeTabs: { 'slide-a:alpha': 'tab2', 'slide-a:beta': 'x' },
    preview: { slideId: 'slide-a', src: '/assets/diagram.svg', extra: 'strip-me' },
    previewSeq: 7,
    unknownTopLevel: { anything: true },
  })
  assert.deepEqual(parsed, {
    type: 'state',
    slideIndex: 2,
    locale: 'en',
    steps: { 'slide-a': 3, 'slide-b': 0 },
    activeTabs: { 'slide-a:alpha': 'tab2', 'slide-a:beta': 'x' },
    preview: { slideId: 'slide-a', src: '/assets/diagram.svg' },
    previewSeq: 7,
  })
  assert.equal('unknownTopLevel' in parsed, false)
  assert.equal('extra' in parsed.preview, false)

  const legacy = parsePresenterMessage({ type: 'state', slideIndex: 1, locale: 'zh-CN' })
  assert.deepEqual(legacy, { type: 'state', slideIndex: 1, locale: 'zh-CN' })
  assert.equal(legacy.steps, undefined)
  assert.equal(legacy.activeTabs, undefined)
  assert.equal(legacy.preview, undefined)
  assert.equal(legacy.previewSeq, undefined)

  const closed = parsePresenterMessage({
    type: 'state', slideIndex: 0, locale: 'ja', preview: null, previewSeq: 9, steps: {}, activeTabs: {},
  })
  assert.deepEqual(closed, {
    type: 'state', slideIndex: 0, locale: 'ja', preview: null, previewSeq: 9, steps: {}, activeTabs: {},
  })
})

test('parsePresenterMessage 拒绝各新字段坏 payload', () => {
  const base = { type: 'state', slideIndex: 0, locale: 'zh-CN' }
  const badStates = [
    { steps: null }, { steps: [] }, { steps: 'x' },
    { steps: { 's1': -1 } }, { steps: { 's1': 1.5 } }, { steps: { 's1': '2' } },
    { steps: { 's1': Number.NaN } }, { steps: { '': 1 } },
    { activeTabs: null }, { activeTabs: [] }, { activeTabs: { 's1': 1 } }, { activeTabs: { '': 'a' } },
    { preview: { slideId: '', src: 'a.png' } }, { preview: { slideId: 's1', src: '' } },
    { preview: { slideId: 's1' } }, { preview: { src: 'a.png' } }, { preview: 123 }, { preview: 'open' },
    { previewSeq: -1 }, { previewSeq: 1.2 }, { previewSeq: '2' }, { previewSeq: Number.NaN },
  ]
  for (const patch of badStates) {
    assert.equal(parsePresenterMessage({ ...base, ...patch }), null, JSON.stringify(patch))
  }
})

test('resolvePresenterSessionTiming 默认保持原常量，只接受正有限数字覆盖', () => {
  assert.deepEqual(resolvePresenterSessionTiming(), DEFAULT_PRESENTER_SESSION_TIMING)
  assert.deepEqual(resolvePresenterSessionTiming({ presenterLivenessGraceMs: 9000 }), DEFAULT_PRESENTER_SESSION_TIMING)
  const custom = resolvePresenterSessionTiming({ livenessIntervalMs: 80, audienceLivenessGraceMs: 400, presenterLivenessGraceMs: -5, handshakeTimeoutMs: Number.NaN })
  assert.equal(custom.livenessIntervalMs, 80)
  assert.equal(custom.audienceLivenessGraceMs, 400)
  assert.equal(custom.presenterLivenessGraceMs, DEFAULT_PRESENTER_SESSION_TIMING.presenterLivenessGraceMs)
  assert.equal(custom.handshakeTimeoutMs, DEFAULT_PRESENTER_SESSION_TIMING.handshakeTimeoutMs)
})

test('交互 store 按 slideId 与 tab key 隔离，previewSeq 单调递增且 null 关闭带序号', () => {
  const store = createSlideInteractionStore()
  store.setStep('s1', 2)
  store.setStep('s2', 1)
  assert.deepEqual({ ...store.steps }, { s1: 2, s2: 1 })
  store.setStep('s1', -3)
  assert.equal(store.steps.s1, 0)

  const keyA = buildTabInteractionKey('s1', 'alpha')
  const keyB = buildTabInteractionKey('s1', 'beta')
  const keyNext = buildTabInteractionKey('s2', 'alpha')
  store.setActiveTab(keyA, 'a2')
  store.setActiveTab(keyB, 'b1')
  assert.equal(store.activeTabs[keyA], 'a2')
  assert.equal(store.activeTabs[keyB], 'b1')
  assert.equal(store.activeTabs[keyNext], undefined)

  assert.equal(store.previewSeq, 0)
  store.openPreview('s1', '/a.svg')
  assert.deepEqual({ ...store.preview }, { slideId: 's1', src: '/a.svg' })
  assert.equal(store.previewSeq, 1)
  store.closePreview('s2')
  assert.equal(store.previewSeq, 1, '其它页 closePreview 不应误关当前预览')
  store.closePreview('s1')
  assert.equal(store.preview, null)
  assert.equal(store.previewSeq, 2, 'null 关闭同样递增 previewSeq')
})

test('reduceAudienceInteractionState 按值去重 steps/tabs，previewSeq 去重保证观众 Esc 后心跳不重开', () => {
  let tracker = createAudienceInteractionTracker()
  const first = reduceAudienceInteractionState(tracker, {
    steps: { s1: 1 },
    activeTabs: { 's1:0': 'a' },
    preview: { slideId: 's1', src: '/a.svg' },
    previewSeq: 1,
  })
  tracker = first.tracker
  assert.deepEqual(first.patch.steps, { s1: 1 })
  assert.deepEqual(first.patch.activeTabs, { 's1:0': 'a' })
  assert.equal(first.patch.hasPreview, true)
  assert.equal(first.patch.previewSeq, 1)

  const store = createSlideInteractionStore()
  store.applyAudiencePatch(first.patch)
  assert.deepEqual({ ...store.steps }, { s1: 1 })

  // 观众本地切 tab 或 Esc 关闭预览后，收到内容未变的周期 state：patch 不应携带本地已改项
  store.setActiveTab('s1:0', 'local-choice')
  store.applyAudiencePatch(reduceAudienceInteractionState(tracker, {
    steps: { s1: 1 },
    activeTabs: { 's1:0': 'a' },
    preview: { slideId: 's1', src: '/a.svg' },
    previewSeq: 1,
  }).patch)
  assert.equal(store.activeTabs['s1:0'], 'local-choice', '未变化的 activeTabs 不应覆盖观众本地修改')

  store.closePreview('s1') // 观众本地 Esc 只改本地 store
  const afterLocalClose = reduceAudienceInteractionState(tracker, {
    steps: { s1: 1 },
    preview: { slideId: 's1', src: '/a.svg' },
    previewSeq: 1,
  })
  tracker = afterLocalClose.tracker
  assert.equal(afterLocalClose.patch.hasPreview, false)
  assert.equal(afterLocalClose.patch.steps, undefined)
  store.applyAudiencePatch(afterLocalClose.patch)
  assert.equal(store.preview, null, 'previewSeq 未变化的心跳/state 不应重开观众 Esc 关闭的预览')

  // presenter 用新 previewSeq 发送 null 关闭或开新图都会应用
  const nullClose = reduceAudienceInteractionState(tracker, { preview: null, previewSeq: 2 })
  tracker = nullClose.tracker
  assert.equal(nullClose.patch.hasPreview, true)
  assert.equal(nullClose.patch.preview, null)
  store.applyAudiencePatch(nullClose.patch)
  assert.equal(store.preview, null)

  store.openPreview('s1', '/b.svg') // 本地开图 bumps local seq（观众端不会广播，仅模拟 presenter 本地）
  const presenterOpenOther = reduceAudienceInteractionState(tracker, { preview: { slideId: 's2', src: '/c.svg' }, previewSeq: 3 })
  tracker = presenterOpenOther.tracker
  assert.equal(presenterOpenOther.patch.hasPreview, true)
  assert.deepEqual(presenterOpenOther.patch.preview, { slideId: 's2', src: '/c.svg' })

  // 旧消息无新字段：完全不触碰本地 store
  const legacyOnly = reduceAudienceInteractionState(tracker, { })
  assert.deepEqual(legacyOnly.patch, { hasPreview: false })
  assert.deepEqual(legacyOnly.tracker, tracker)
})

test('StepReveal / TabPanel 纯规则：RM 默认全展开、步进钳制、受控 tab id 校验', () => {
  assert.equal(clampStepValue(5, 3), 3)
  assert.equal(clampStepValue(-2, 3), 0)
  assert.equal(clampStepValue(1.8, 3), 1)
  assert.equal(clampStepValue(Number.NaN, 3), 0)

  assert.deepEqual(resolveStepRevealViewState(0, 3, true), { isInteractive: false, isComplete: true, currentIndex: -1 })
  assert.deepEqual(resolveStepRevealViewState(0, 3, false), { isInteractive: true, isComplete: false, currentIndex: -1 })
  assert.deepEqual(resolveStepRevealViewState(3, 3, false), { isInteractive: true, isComplete: true, currentIndex: 2 })

  const items = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]
  assert.equal(resolveControlledTabId('b', items), 'b')
  assert.equal(resolveControlledTabId('missing', items), null)
  assert.equal(resolveControlledTabId(undefined, items), null)
})

test('TabPanel / StepReveal 受控 props 与 DeckSlide 自动 tabGroupKey 分配（Vite SSR）', async () => {
  const cacheDir = path.join(os.tmpdir(), `slidecraft-pr6-ssr-${process.pid}-${Date.now()}`)
  const server = await createServer({
    root: repoRoot,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    plugins: [(await import('@vitejs/plugin-vue')).default()],
    resolve: { dedupe: ['vue'] },
    optimizeDeps: { noDiscovery: true, include: [] },
    cacheDir,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null, fs: { allow: [repoRoot] } },
  })
  try {
    const { createSSRApp, defineComponent, h: hFn, inject: injectFn } = await import('vue')
    const { renderToString } = await import('@vue/server-renderer')
    const { slideContextKey: ctxKey } = await server.ssrLoadModule('/packages/core/src/runtime/slideContext.ts')
    const TabPanel = (await server.ssrLoadModule('/packages/core/src/components/layout/TabPanel.vue')).default
    const StepReveal = (await server.ssrLoadModule('/packages/core/src/components/content/StepReveal.vue')).default
    const DeckSlide = (await server.ssrLoadModule('/packages/core/src/runtime/DeckSlide.vue')).default

    assert.ok(TabPanel.emits.includes('update:activeId'))
    assert.ok(StepReveal.emits.includes('update:activeStep'))

    const items = [{ id: 'a', label: 'AlphaTab' }, { id: 'b', label: 'BetaTab' }]
    const renderOne = (comp, props, providers) => renderToString(createSSRApp({
      setup() {
        for (const [key, val] of providers ?? []) provide(key, val)
        return () => hFn(comp, props)
      },
    }))

    const controlledHtml = await renderOne(TabPanel, { items, activeId: 'b', defaultActive: 'a' })
    assert.match(controlledHtml, /aria-selected="true"[^>]*>BetaTab<\/button>/)
    assert.doesNotMatch(controlledHtml, /aria-selected="true"[^>]*>AlphaTab<\/button>/)
    // SSR v-show=false 输出 display:none
    assert.ok(controlledHtml.includes('display:none'))

    const invalidControlled = await renderOne(TabPanel, { items, activeId: 'not-exist', defaultActive: 'b' })
    assert.match(invalidControlled, /aria-selected="true"[^>]*>BetaTab<\/button>/)

    const legacyDefault = await renderOne(TabPanel, { items, defaultActive: 'b' })
    assert.match(legacyDefault, /aria-selected="true"[^>]*>BetaTab<\/button>/)

    const steps = [{ title: 'S1' }, { title: 'S2' }, { title: 'S3' }]
    const sr2 = await renderOne(StepReveal, { steps, activeStep: 2, restartOnEnter: false })
    assert.equal(sr2.split('step-reveal__step--visible').length - 1, 2)
    const sr0 = await renderOne(StepReveal, { steps, activeStep: 0, restartOnEnter: false })
    assert.equal(sr0.split('step-reveal__step--visible').length - 1, 0)

    const ProbeChild = defineComponent({
      setup() {
        const ctx = injectFn(ctxKey, null)
        const keys = [ctx?.allocateTabGroupKey?.(), ctx?.allocateTabGroupKey?.()]
        return () => hFn('span', { class: 'probe-keys' }, keys.join(','))
      },
    })
    const deck = { id: 'd1', defaultLocale: 'zh-CN', slides: [] }
    const slideA = { id: 's-a', component: ProbeChild, content: {} }
    const slideB = { id: 's-b', component: ProbeChild, content: {} }
    const dsHtml = await renderToString(createSSRApp({
      render: () => hFn('div', null, [
        hFn(DeckSlide, { deck, slide: slideA }),
        hFn(DeckSlide, { deck, slide: slideB }),
      ]),
    }))
    const matches = [...dsHtml.matchAll(/class="probe-keys"[^>]*>([^<]+)</g)].map((m) => m[1])
    assert.deepEqual(matches, ['0,1', '0,1'], '每个 DeckSlide 子树独立从 0 分配 tab 组序号，跨窗口渲染顺序确定一致')
  } finally {
    await server.close()
    await fs.rm(cacheDir, { recursive: true, force: true }).catch(() => undefined)
  }
})
