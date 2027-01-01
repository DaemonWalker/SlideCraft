import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

let server
let coreMod
let slideMod
let ctxMod
let showcaseMessages
let vue
let renderToString
let storageWrites
let memoryStore
let htmlDocument

const createDeck = (overrides = {}) => ({
  id: 'partial-deck',
  defaultLocale: 'en',
  locales: ['en', 'zh-CN'],
  messages: {
    en: { title: 'EN Deck Title', subtitle: 'EN Subtitle' },
  },
  slides: [
    {
      id: 's1',
      component: {},
      content: {
        en: { title: 'EN Slide 1', section: 'EN Section', notes: 'EN notes', bullets: ['EN one'] },
        'zh-CN': { title: '中文页 1' },
      },
    },
  ],
  ...overrides,
})

test('i18n engine (Vite SSR module graph)', async (t) => {
  memoryStore = new Map([['slidecraft-locale', 'en']])
  storageWrites = []
  htmlDocument = { documentElement: { lang: '' } }
  server = await createServer({
    configFile: false,
    root: repoRoot,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    logLevel: 'error',
  })

  try {
    vue = await import('vue')
    ;({ renderToString } = await import('@vue/server-renderer'))

    globalThis.window = {
      localStorage: {
        getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
        setItem: (key, value) => {
          storageWrites.push([key, value])
          memoryStore.set(key, String(value))
        },
      },
    }
    globalThis.document = htmlDocument

    coreMod = await server.ssrLoadModule('/packages/core/src/i18n/index.ts')
    slideMod = await server.ssrLoadModule('/packages/core/src/runtime/useSlideI18n.ts')
    ctxMod = await server.ssrLoadModule('/packages/core/src/runtime/slideContext.ts')
    showcaseMessages = (await server.ssrLoadModule('/app/src/showcase/messages.ts')).showcaseMessages

    await t.test('模块 import 不触发副作用，首次 useI18n 在 detached scope 同步持久化与 <html lang>', async () => {
      assert.deepEqual(storageWrites, [])
      assert.equal(htmlDocument.documentElement.lang, '')
      const i18n = coreMod.useI18n()
      assert.equal(i18n.locale.value, 'en')
      assert.equal(htmlDocument.documentElement.lang, 'en')
      assert.deepEqual(storageWrites, [['slidecraft-locale', 'en']])
      assert.deepEqual(Object.keys(i18n).sort(), ['locale', 'locales', 'setLocale', 't', 'tm'])
      assert.deepEqual([...i18n.locales], ['zh-CN', 'ja', 'en'])

      i18n.setLocale('ja')
      await vue.nextTick()
      assert.equal(htmlDocument.documentElement.lang, 'ja')
      assert.equal(memoryStore.get('slidecraft-locale'), 'ja')

      i18n.setLocale('zh-CN')
      await vue.nextTick()
      assert.equal(htmlDocument.documentElement.lang, 'zh-CN')
      assert.equal(memoryStore.get('slidecraft-locale'), 'zh-CN')

      delete globalThis.window
      delete globalThis.document
    })

    await t.test('SSR 无 window/document 环境下 useI18n 可用且不抛错', () => {
      const pureSsrModulePromise = server.ssrLoadModule('/packages/core/src/i18n/index.ts?no-window=1')
      return pureSsrModulePromise.then((mod) => {
        const i18n = mod.useI18n()
        assert.equal(i18n.locale.value, 'zh-CN')
        assert.equal(i18n.t('app.notes'), '备注')
      })
    })

    await t.test('初始字典不含 showcase，registerMessages 注册三语字典并在语言切换后生效', () => {
      const i18n = coreMod.useI18n()
      assert.equal(coreMod.readMessage('showcase.title', 'zh-CN'), undefined)
      i18n.setLocale('en')
      assert.equal(i18n.t('showcase.title'), 'showcase.title')

      coreMod.registerMessages('showcase', showcaseMessages)
      const expectedTitles = { 'zh-CN': '组件库', ja: 'コンポーネントライブラリ', en: 'Component library' }
      for (const [lang, title] of Object.entries(expectedTitles)) {
        i18n.setLocale(lang)
        assert.equal(i18n.t('showcase.title'), title)
      }
      i18n.setLocale('ja')
      assert.equal(i18n.tm('showcase.examples.typewriterTokens').length, 4)
      i18n.setLocale('zh-CN')
      assert.equal(i18n.tm('showcase.examples.typewriterTokens').length, 5)
      i18n.setLocale('zh-CN')
    })

    await t.test('registerMessages 校验非法命名空间', () => {
      for (const bad of ['app', 'decks', 'a.b', '__proto__', 'constructor', 'prototype', '', '   ', null, 123]) {
        assert.throws(() => coreMod.registerMessages(bad, { en: { x: 'y' } }), /namespace/i)
      }
      assert.equal(coreMod.readMessage('app.subtitle', 'zh-CN'), '组件化 HTML 幻灯片框架')
    })

    await t.test('registerMessages 清理未提供语言的旧 namespace 且不影响其他 namespace', () => {
      const i18n = coreMod.useI18n()
      coreMod.registerMessages('customA', { 'zh-CN': { v: '中A' }, ja: { v: '日A' } })
      coreMod.registerMessages('customB', { 'zh-CN': { v: '中B' } })

      coreMod.registerMessages('customA', { 'zh-CN': { v: '新中A' } })
      i18n.setLocale('zh-CN')
      assert.equal(i18n.t('customA.v'), '新中A')
      assert.equal(i18n.t('customB.v'), '中B')
      assert.equal(coreMod.readMessage('customA.v', 'ja'), undefined)
      assert.equal(coreMod.readMessage('customB.v', 'ja'), undefined)

      i18n.setLocale('ja')
      assert.equal(i18n.t('customA.v'), '新中A')
      i18n.setLocale('zh-CN')
    })

    await t.test('useI18n().t 非字符串值回退 zh-CN 字符串，tm 保持 nullish 回退且不插值', () => {
      coreMod.registerMessages('probe', {
        'zh-CN': { s: '中文 {x}', numText: '中文数字', nested: { a: 1 }, raw: 'zh {a}' },
        ja: { s: 'JA {x}', numText: 42, raw: 'JA {a}' },
      })
      const i18n = coreMod.useI18n()
      i18n.setLocale('ja')
      assert.equal(i18n.t('probe.s', { x: '$&' }), 'JA $&')
      assert.equal(i18n.t('probe.numText'), '中文数字')
      assert.equal(i18n.t('probe.missing'), 'probe.missing')
      assert.deepEqual(i18n.tm('probe.nested'), { a: 1 })
      assert.equal(i18n.tm('probe.raw'), 'JA {a}')
      assert.equal(i18n.tm('probe.missingTm'), undefined)
      i18n.setLocale('zh-CN')
    })

    await t.test('getDeckLocales / getDeckDefaultLocale 口径', () => {
      assert.deepEqual(coreMod.getDeckLocales({ defaultLocale: 'en', locales: [] }), ['en'])
      assert.deepEqual(coreMod.getDeckLocales({ defaultLocale: 'ja' }), ['ja'])
      assert.deepEqual(coreMod.getDeckLocales({ locales: ['zh-CN', 'en'] }), ['zh-CN', 'en'])
      assert.equal(coreMod.getDeckDefaultLocale({}), 'zh-CN')
      assert.equal(coreMod.getDeckDefaultLocale({ defaultLocale: 'en' }), 'en')
    })

    await t.test('registerDeckMessages 不预填缺失语言，路径级回退由 useDeckContent 完成且返回空字符串兜底', () => {
      const i18n = coreMod.useI18n()
      coreMod.registerDeckMessages(createDeck({
        id: 'other-deck',
        defaultLocale: 'zh-CN',
        messages: { 'zh-CN': { title: '另一个课件' } },
        slides: [],
      }))

      const deck = createDeck()
      coreMod.registerDeckMessages(deck)

      assert.equal(coreMod.readMessage('decks.partial-deck.title', 'zh-CN'), undefined)
      assert.equal(coreMod.readMessage('decks.partial-deck.slides.s1.title', 'zh-CN'), '中文页 1')
      assert.equal(coreMod.readMessage('decks.partial-deck.slides.s1.bullets', 'zh-CN'), undefined)
      assert.equal(coreMod.readMessage('decks.partial-deck.title', 'ja'), undefined)

      i18n.setLocale('zh-CN')
      const content = coreMod.useDeckContent(deck)
      assert.equal(content.deckT('title'), 'EN Deck Title')
      assert.equal(content.deckT('title', { unused: 1 }), 'EN Deck Title')
      assert.equal(content.slideTitle('s1'), '中文页 1')
      assert.equal(content.slideSection('s1'), 'EN Section')
      assert.equal(content.slideNotes('s1'), 'EN notes')
      assert.equal(content.slideDuration('s1'), '')
      assert.equal(content.deckT('missingPath'), '')

      i18n.setLocale('ja')
      assert.equal(content.deckT('title'), 'EN Deck Title')
      assert.equal(content.slideTitle('s1'), 'EN Slide 1')

      coreMod.registerDeckMessages(createDeck({
        messages: { en: { title: 'EN Deck Title v2' } },
        slides: [{ id: 's2', component: {}, content: { en: { title: 'EN S2' } } }],
      }))
      assert.equal(coreMod.readMessage('decks.partial-deck.slides.s1.title', 'en'), undefined)
      assert.equal(coreMod.readMessage('decks.partial-deck.slides.s2.title', 'en'), 'EN S2')
      assert.equal(coreMod.readMessage('decks.partial-deck.title', 'zh-CN'), undefined)
      assert.equal(coreMod.readMessage('decks.partial-deck.slides.s1.title', 'zh-CN'), undefined)
      assert.equal(coreMod.readMessage('decks.other-deck.title', 'zh-CN'), '另一个课件')
      i18n.setLocale('zh-CN')
    })

    await t.test('useSlideI18n 字符串谓词回退、tm nullish 回退、实例级 DEV 警告去重与越界抛错', async (t2) => {
      coreMod.registerDeckMessages({
        id: 'slide-i18n-deck',
        defaultLocale: 'en',
        messages: { en: { title: 'Deck EN' } },
        slides: [{
          id: 's1',
          component: {},
          content: {
            en: { title: 'EN Title', numText: 'EN 42', greeting: 'Hi {name}', bullets: ['EN1'] },
            ja: { title: 'JA Title', numText: 42 },
          },
        }],
      })
      coreMod.useI18n().setLocale('ja')
      const context = { deckId: 'slide-i18n-deck', slideId: 's1', defaultLocale: 'en' }
      const results = []
      const warnMock = t2.mock.method(console, 'warn', () => {})

      const ProbeChild = {
        setup() {
          const { t, tm } = slideMod.useSlideI18n()
          results.push({
            title: t('title'),
            numText: t('numText'),
            greeting: t('greeting', { name: 'Ada' }),
            missingA: t('missingField'),
            missingB: t('missingField'),
            bullets: tm('bullets'),
            numRaw: tm('numText'),
          })
          const again = slideMod.useSlideI18n()
          results.push({ secondInstanceMissing: again.t('missingField') })
          return () => vue.h('div')
        },
      }
      const app = vue.createSSRApp({
        setup() {
          vue.provide(ctxMod.slideContextKey, context)
          return () => vue.h(ProbeChild)
        },
      })
      app.config.warnHandler = () => {}
      await renderToString(app)

      assert.equal(results[0].title, 'JA Title')
      assert.equal(results[0].numText, 'EN 42')
      assert.equal(results[0].greeting, 'Hi Ada')
      assert.equal(results[0].missingA, 'missingField')
      assert.equal(results[0].missingB, 'missingField')
      assert.deepEqual(results[0].bullets, ['EN1'])
      assert.equal(results[0].numRaw, 42)
      assert.equal(results[1].secondInstanceMissing, 'missingField')
      for (const call of warnMock.mock.calls) {
        const msg = String(call.arguments[0])
        assert.match(msg, /^\[SlideCraft\]/)
        assert.doesNotMatch(msg, /超出|溢出/)
      }
      assert.ok(warnMock.mock.calls.length <= 2)

      let outsideError
      const outsideApp = vue.createSSRApp({
        setup() {
          slideMod.useSlideI18n()
          return () => vue.h('div')
        },
      })
      outsideApp.config.warnHandler = () => {}
      try {
        await renderToString(outsideApp)
      } catch (error) {
        outsideError = error
      }
      assert.ok(outsideError instanceof Error)
      assert.match(outsideError.message, /useSlideI18n\(\)/)
      assert.match(outsideError.message, /DeckSlide/)
      coreMod.useI18n().setLocale('zh-CN')
    })

    await t.test('useSlideI18n tm 缺失在 DEV 下实例内去重告警，nullish 回退命中或原始值非 null 时静默', async (t2) => {
      coreMod.registerDeckMessages({
        id: 'tm-warn-deck',
        defaultLocale: 'en',
        messages: { en: { title: 'Deck EN' } },
        slides: [{
          id: 's1',
          component: {},
          content: {
            en: { title: 'EN', fallbackList: ['a'], obj: { a: 1 }, num: 0 },
            ja: { title: 'JA' },
          },
        }],
      })
      coreMod.useI18n().setLocale('ja')
      const warnMock = t2.mock.method(console, 'warn', () => {})
      const results = []
      const ProbeChild = {
        setup() {
          const { tm } = slideMod.useSlideI18n()
          results.push(tm('missingTm'), tm('missingTm'), tm('fallbackList'), tm('obj'), tm('num'))
          return () => vue.h('div')
        },
      }
      const app = vue.createSSRApp({
        setup() {
          vue.provide(ctxMod.slideContextKey, { deckId: 'tm-warn-deck', slideId: 's1', defaultLocale: 'en' })
          return () => vue.h(ProbeChild)
        },
      })
      app.config.warnHandler = () => {}
      await renderToString(app)

      assert.deepEqual(results[2], ['a'])
      assert.deepEqual(results[3], { a: 1 })
      assert.equal(results[4], 0)
      assert.equal(results[0], undefined)
      assert.equal(results[1], undefined)
      const tmWarnings = warnMock.mock.calls.map((call) => String(call.arguments[0])).filter((msg) => msg.includes('（tm）'))
      assert.equal(tmWarnings.length, 1)
      assert.match(tmWarnings[0], /^\[SlideCraft\]/)
      assert.match(tmWarnings[0], /tm-warn-deck\/s1/)
      assert.match(tmWarnings[0], /缺少字段 "missingTm"（tm）/)
      coreMod.useI18n().setLocale('zh-CN')
    })
  } finally {
    delete globalThis.window
    delete globalThis.document
    if (server) await server.close()
  }
})
