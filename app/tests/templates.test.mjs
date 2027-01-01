import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createContentCheckServer, checkDeckContent } from '@slidecraft/qa/content'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(testsDir, '..', '..')
const templatesEntry = path.join(repoRoot, 'templates', 'slides', 'index.ts')

test('templates/slides 7 个公共模板内容合法、类型检查覆盖且可按默认/蓝图主题与中英语言渲染', async () => {
  const contentResult = await checkDeckContent({ entry: templatesEntry, root: repoRoot })
  assert.equal(contentResult.ok, true, JSON.stringify(contentResult.errors, null, 2))
  assert.equal(contentResult.deck.slides.length, 7)
  assert.equal(contentResult.deck.theme, 'engineering-blueprint')

  const server = await createContentCheckServer(repoRoot)
  try {
    await server.listen()
    const [{ createSSRApp, h }, { renderToString }] = await Promise.all([
      import('vue'),
      import('@vue/server-renderer'),
    ])
    const coreMod = await server.ssrLoadModule('@slidecraft/core')
    const templatesMod = await server.ssrLoadModule(templatesEntry)
    const deck = templatesMod.templateExampleDeck
    coreMod.registerDeckMessages(deck)
    const { useI18n, DeckSlide, SlideViewport } = coreMod

    for (const theme of ['engineering-blueprint', 'default']) {
      for (const locale of ['zh-CN', 'en']) {
        useI18n().setLocale(locale)
        for (const slide of deck.slides) {
          const app = createSSRApp({
            render: () => h(SlideViewport, { theme }, {
              default: () => h(DeckSlide, { deck, slide }),
            }),
          })
          const html = await renderToString(app)
          assert.ok(html.includes(`data-theme="${theme}"`), `${slide.id} 应输出画布主题 ${theme}`)
          assert.ok(html.includes(`data-slide-id="${slide.id}"`), `${slide.id} 应输出稳定 data-slide-id`)
          const expectedTitle = slide.content[locale]?.title ?? slide.content['zh-CN'].title
          assert.ok(html.includes(expectedTitle), `${slide.id} 在 ${theme}/${locale} 下应渲染标题 ${expectedTitle}，实际片段：${html.slice(0, 300)}`)
        }
      }
    }
    useI18n().setLocale('zh-CN')
  } finally {
    await server.close()
  }
})
