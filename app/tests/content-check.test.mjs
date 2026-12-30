import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import {
  checkDeckContent,
  createContentCheckServer,
} from '@slidecraft/qa/content'

const testsDir = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(testsDir, '..')
const repoRoot = path.resolve(appRoot, '..')
const binPath = path.resolve(repoRoot, 'packages', 'qa', 'bin', 'slidecraft-qa.mjs')
const tempRoot = path.join(appRoot, 'tests', `.tmp-content-${process.pid}-${Date.now()}`)

const toImportPath = (fromDir, target) => {
  const rel = path.relative(fromDir, target).replace(/\\/g, '/')
  return rel.startsWith('.') ? rel : `./${rel}`
}

const writeFixture = async (name, files) => {
  const dir = path.join(tempRoot, name)
  await fs.mkdir(dir, { recursive: true })
  for (const [fileName, rawContent] of Object.entries(files)) {
    const content = rawContent.replaceAll('__DEFINE_TS_IMPORT__', '@slidecraft/core')
    await fs.writeFile(path.join(dir, fileName), content, 'utf-8')
  }
  return path.join(dir, 'entry.ts')
}

const runCli = (entry) => {
  const outDir = mkdtempSync(path.join(os.tmpdir(), 'slidecraft-qa-content-cli-'))
  try {
    const result = spawnSync(process.execPath, [binPath, 'content', '--entry', entry, '--out-dir', outDir], {
      cwd: appRoot,
      encoding: 'utf-8',
      timeout: 90_000,
    })
    return {
      status: result.status,
      stdout: result.stdout || '',
      stderr: result.stderr || '',
      output: `${result.stdout || ''}\n${result.stderr || ''}`,
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}

const inlineComponent = `{ render: () => null }`

after(async () => {
  await fs.rm(tempRoot, { recursive: true, force: true })
})

test('1 & 2. 中文单语课件（locales: ["zh-CN"]、部分固定英文文案）通过检查且 CLI 退出码为 0', async () => {
  const entry = await writeFixture('zh-only', {
    'entry.ts': `
      import { defineDeck, defineSlide } from '__DEFINE_TS_IMPORT__'
      const SlideA = ${inlineComponent}
      const SlideB = ${inlineComponent}
      export default defineDeck({
        id: 'zh-only-course',
        defaultLocale: 'zh-CN',
        locales: ['zh-CN'],
        messages: { 'zh-CN': { title: '中文单语课程' } },
        slides: [
          defineSlide({
            id: 'intro',
            component: SlideA,
            content: {
              'zh-CN': {
                title: '课程介绍',
                section: '开场',
                fixedText: 'Fixed English heading on slide',
                bullets: ['要点一', '要点二'],
              },
            },
          }),
          defineSlide({
            id: 'api',
            component: SlideB,
            content: {
              'zh-CN': {
                title: 'API Reference',
                section: 'Reference',
              },
            },
          }),
        ],
      })
    `,
  })

  const result = await checkDeckContent({ entry })
  assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2))
  assert.deepEqual(result.errors, [])
  assert.equal(result.deck.locales.join(','), 'zh-CN')

  const cli = runCli(entry)
  assert.equal(cli.status, 0, cli.output)
})

test('2. 未提供 ja / en 内容时不报翻译缺失；locales 省略时按 defaultLocale 检查', async () => {
  const entry = await writeFixture('no-locales-field', {
    'entry.ts': `
      import { defineDeck } from '__DEFINE_TS_IMPORT__'
      export default defineDeck({
        id: 'implicit-zh-default',
        messages: { 'zh-CN': { title: '仅中文课件' } },
        slides: [
          {
            id: 'only-slide',
            component: ${inlineComponent},
            content: { 'zh-CN': { title: '唯一页面', section: '章节', extra: { deep: ['a', 1, true] } } },
          },
        ],
      })
    `,
  })
  const result = await checkDeckContent({ entry })
  assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2))
})

test('SVG 图片与 ?attachment 导入以及 Vue SFC 模块图可被 SSR 解析并通过检查', async () => {
  const entry = await writeFixture('with-assets', {
    'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>',
    'note.txt': 'offline attachment fixture content',
    'FixtureSlide.vue': `
      <script setup lang="ts">
      const props = defineProps<{ label?: string }>()
      </script>
      <template><div class="asset-slide">{{ props.label }}</div></template>
    `,
    'entry.ts': `
      import { defineDeck, defineSlide } from '__DEFINE_TS_IMPORT__'
      import SlideComponent from './FixtureSlide.vue'
      import iconUrl from './icon.svg'
      import attachmentUrl from './note.txt?attachment'
      export default defineDeck({
        id: 'asset-course',
        messages: { 'zh-CN': { title: '资源测试课件' } },
        slides: [
          defineSlide({
            id: 'asset-page',
            component: SlideComponent,
            content: {
              'zh-CN': {
                title: '资源页',
                section: '资源',
                iconUrl: iconUrl,
                attachmentUrl: attachmentUrl,
                duration: '5 分钟',
              },
            },
          }),
        ],
      })
    `,
  })

  const result = await checkDeckContent({ entry })
  assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2))
  assert.ok(String(result.deck.slides[0].content['zh-CN'].iconUrl).length > 0)
})

test('3. 默认语言缺 title 或 section 时检查失败，CLI 非零退出且错误含字段路径、ID、语言、文件与建议', async () => {
  for (const missingField of ['title', 'section']) {
    const otherField = missingField === 'title' ? "section: '章节'," : "title: '有标题',"
    const entry = await writeFixture(`missing-${missingField}`, {
      'entry.ts': `
        import { defineDeck } from '__DEFINE_TS_IMPORT__'
        export default defineDeck({
          id: 'missing-field-course',
          defaultLocale: 'zh-CN',
          messages: { 'zh-CN': { title: '测试课件' } },
          slides: [
            {
              id: 'broken-page',
              component: ${inlineComponent},
              content: { 'zh-CN': { ${otherField} } },
            },
          ],
        })
      `,
    })

    const result = await checkDeckContent({ entry })
    assert.equal(result.ok, false)
    const fieldPath = `content.${missingField}`
    assert.ok(result.errors.some((e) => e.path === fieldPath && e.locale === 'zh-CN' && e.slideId === 'broken-page'))

    const cli = runCli(entry)
    assert.notEqual(cli.status, 0, `期望非零退出码，输出：${cli.output}`)
    assert.match(cli.output, new RegExp(fieldPath.replace('.', '\\.')))
    assert.match(cli.output, /broken-page/)
    assert.match(cli.output, /zh-CN/)
    assert.match(cli.output, /entry\.ts/)
    assert.match(cli.output, /修复建议/)
  }
})

test('5. 重复页面 ID、含点 ID、空 ID（以及非法 deck.id）均检查失败且 CLI 返回非零退出码', async () => {
  const cases = [
    {
      name: 'duplicate-id',
      slides: [
        `{ id: 'same', component: ${inlineComponent}, content: { 'zh-CN': { title: 'A', section: 'S' } } }`,
        `{ id: 'same', component: ${inlineComponent}, content: { 'zh-CN': { title: 'B', section: 'S' } } }`,
      ],
      expectRule: 'duplicate-slide-id',
    },
    {
      name: 'dot-id',
      slides: [
        `{ id: 'page.one', component: ${inlineComponent}, content: { 'zh-CN': { title: 'A', section: 'S' } } }`,
      ],
      expectRule: 'invalid-slide-id',
    },
    {
      name: 'empty-id',
      slides: [
        `{ id: '', component: ${inlineComponent}, content: { 'zh-CN': { title: 'A', section: 'S' } } }`,
      ],
      expectRule: 'invalid-slide-id',
    },
  ]

  for (const item of cases) {
    const entry = await writeFixture(`id-${item.name}`, {
      'entry.ts': `
        import { defineDeck } from '__DEFINE_TS_IMPORT__'
        export default defineDeck({
          id: 'id-check-course',
          messages: { 'zh-CN': { title: 'ID 测试' } },
          slides: [${item.slides.join(',\n')}],
        })
      `,
    })
    const result = await checkDeckContent({ entry })
    assert.equal(result.ok, false, `${item.name} 应失败`)
    assert.ok(result.errors.some((e) => e.rule === item.expectRule), JSON.stringify(result.errors))

    const cli = runCli(entry)
    assert.notEqual(cli.status, 0, `${item.name} CLI 应返回非零退出码`)
  }

  for (const badDeckId of ['', 'deck.one']) {
    const entry = await writeFixture(`deck-id-${badDeckId.length}-${badDeckId.includes('.')}`, {
      'entry.ts': `
        import { defineDeck } from '__DEFINE_TS_IMPORT__'
        export default defineDeck({
          id: ${JSON.stringify(badDeckId)},
          messages: { 'zh-CN': { title: 'ID 测试' } },
          slides: [{ id: 'ok', component: ${inlineComponent}, content: { 'zh-CN': { title: 'A', section: 'S' } } }],
        })
      `,
    })
    const cli = runCli(entry)
    assert.notEqual(cli.status, 0)
  }
})

test('补充边界：locales 缺 defaultLocale、非法 theme 与静态 density 取值会被拦截；字段类型错误会被拦截', async () => {
  const entry = await writeFixture('extra-invalid', {
    'BadDensity.vue': `
      <template><Slide density="medium"><p>bad</p></Slide></template>
    `,
    'entry.ts': `
      import BadSlide from './BadDensity.vue'
      export default {
        id: 'bad-extra',
        defaultLocale: 'en',
        locales: ['zh-CN'],
        theme: 'neon-theme',
        messages: { en: { title: 'Bad' } },
        slides: [
          {
            id: 'bad-fields',
            component: BadSlide,
            content: { en: { title: 123, section: 'Sec', duration: 10 }, ja: { notes: ['not', 'string'] } },
          },
        ],
      }
    `,
  })
  const result = await checkDeckContent({ entry })
  assert.equal(result.ok, false)
  const rules = new Set(result.errors.map((e) => e.rule))
  for (const rule of [
    'locales-missing-default',
    'invalid-theme',
    'invalid-density',
    'content-field-type',
    'content-base-field-missing',
  ]) {
    assert.ok(rules.has(rule), `期望规则 ${rule} 触发，实际：${JSON.stringify(result.errors)}`)
  }
})

test('4. 提供英文但缺 bullets / notes 字段时检查通过；运行时按当前语言 → defaultLocale 回退且不显示原始路径', async () => {
  const slideI18nDir = path.join(tempRoot, 'partial-en-fallback')

  const entry = await writeFixture('partial-en-fallback', {
    'ProbeSlide.vue': `
      <script setup lang="ts">
      import { computed } from 'vue'
      import { useSlideI18n } from '@slidecraft/core'
      const { t, tm } = useSlideI18n()
      const bullets = computed(() => tm<string[]>('bullets'))
      const nested = computed(() => tm<string>('nested.value'))
      </script>
      <template>
        <article class="probe">
          <h2 class="probe-title">{{ t('title') }}</h2>
          <ul><li v-for="item in bullets" :key="item">{{ item }}</li></ul>
          <p class="probe-notes">{{ t('notes') }}</p>
          <p class="probe-nested">{{ nested }}</p>
        </article>
      </template>
    `,
    'entry.ts': `
      import { defineDeck, defineSlide } from '__DEFINE_TS_IMPORT__'
      import ProbeSlide from './ProbeSlide.vue'
      export default defineDeck({
        id: 'partial-en-course',
        defaultLocale: 'zh-CN',
        locales: ['zh-CN', 'en'],
        messages: {
          'zh-CN': { title: '默认课件标题', subtitle: '副标题' },
          en: { title: 'English Deck Title' },
        },
        slides: [
          defineSlide({
            id: 'partial-page',
            component: ProbeSlide,
            content: {
              'zh-CN': {
                title: '中文标题',
                section: '中文章节',
                bullets: ['中文要点一', '中文要点二'],
                notes: '中文讲师备注',
                nested: { value: '中文嵌套值' },
              },
              en: {
                title: 'English Partial Title',
                section: 'English Section',
              },
            },
          }),
        ],
      })
    `,
  })

  const result = await checkDeckContent({ entry })
  assert.equal(result.ok, true, JSON.stringify(result.errors, null, 2))

  // 非默认 defaultLocale 场景：defaultLocale='en'，zh-CN 缺少 bullets/notes/nested 时回退到 'en' 而非写死 zh-CN
  const enDefaultDir = path.join(tempRoot, 'partial-en-fallback')
  const enDefaultEntry = path.join(enDefaultDir, 'entry-en-default.ts')
  const slideImportRel = toImportPath(enDefaultDir, path.join(enDefaultDir, 'ProbeSlide.vue'))
  await fs.writeFile(enDefaultEntry, `
    import { defineDeck, defineSlide } from '@slidecraft/core'
    import ProbeSlide from '${slideImportRel}'
    export default defineDeck({
      id: 'en-default-course',
      defaultLocale: 'en',
      locales: ['en'],
      messages: { en: { title: 'English Default Deck' } },
      slides: [
        defineSlide({
          id: 'partial-page',
          component: ProbeSlide,
          content: {
            en: {
              title: 'English Default Title',
              section: 'EN Section',
              bullets: ['EN bullet 1', 'EN bullet 2'],
              notes: 'EN notes',
              nested: { value: 'EN nested' },
            },
            'zh-CN': {
              title: '中文覆盖标题',
              section: '中文章节',
            },
          },
        }),
      ],
    })
  `, 'utf-8')

  const enDefaultCheck = await checkDeckContent({ entry: enDefaultEntry })
  assert.equal(enDefaultCheck.ok, true, JSON.stringify(enDefaultCheck.errors, null, 2))

  const server = await createContentCheckServer(repoRoot)
  try {
    await server.listen()
    const [{ createSSRApp, h }, { renderToString }, coreMod] = await Promise.all([
      import('vue'),
      import('@vue/server-renderer'),
      server.ssrLoadModule('@slidecraft/core'),
    ])
    const DeckSlideComponent = coreMod.DeckSlide
    const i18nMod = coreMod
    const useSlideMod = coreMod

    const { default: partialDeck } = await server.ssrLoadModule(entry)
    i18nMod.registerDeckMessages(partialDeck)
    i18nMod.useI18n().setLocale('en')
    assert.equal(i18nMod.getDeckDefaultLocale(partialDeck), 'zh-CN')

    const renderProbe = async (deck, slide) => {
      const app = createSSRApp({
        render: () => h(DeckSlideComponent, { deck, slide }),
      })
      return renderToString(app)
    }

    const htmlEn = await renderProbe(partialDeck, partialDeck.slides[0])
    assert.match(htmlEn, /English Partial Title/)
    assert.match(htmlEn, /中文要点一/)
    assert.match(htmlEn, /中文讲师备注/)
    assert.match(htmlEn, /中文嵌套值/)
    assert.ok(!htmlEn.includes('>bullets<'), `不应显示原始 bullets 路径：${htmlEn}`)

    i18nMod.useI18n().setLocale('zh-CN')
    const htmlZh = await renderProbe(partialDeck, partialDeck.slides[0])
    assert.match(htmlZh, /中文标题/)
    assert.match(htmlZh, /中文要点一/)

    // 切回 en 验证 locale ref 切换后的渲染更新（模拟 computed 重新求值）
    i18nMod.useI18n().setLocale('en')
    const htmlEnAgain = await renderProbe(partialDeck, partialDeck.slides[0])
    assert.match(htmlEnAgain, /English Partial Title/)

    // defaultLocale = 'en'，当前 locale = 'zh-CN' 缺字段时回退到 'en'
    const { default: enDefaultDeck } = await server.ssrLoadModule(enDefaultEntry)
    i18nMod.registerDeckMessages(enDefaultDeck)
    i18nMod.useI18n().setLocale('zh-CN')
    assert.equal(i18nMod.getDeckDefaultLocale(enDefaultDeck), 'en')
    const htmlMixed = await renderProbe(enDefaultDeck, enDefaultDeck.slides[0])
    assert.match(htmlMixed, /中文覆盖标题/)
    assert.match(htmlMixed, /EN bullet 1/)
    assert.match(htmlMixed, /EN notes/)
    assert.match(htmlMixed, /EN nested/)

    // 检查课件元数据统一读取函数 useDeckContent 也使用 defaultLocale 回退
    i18nMod.useI18n().setLocale('ja')
    const deckContent = i18nMod.useDeckContent(enDefaultDeck)
    assert.equal(deckContent.deckT('title'), 'English Default Deck')
    assert.equal(deckContent.slideTitle(enDefaultDeck.slides[0]), 'English Default Title')
    assert.equal(deckContent.slideNotes(enDefaultDeck.slides[0]), 'EN notes')

    // 包装器之外调用 useSlideI18n 必须抛出清晰错误
    let outsideError
    try {
      const outsideApp = createSSRApp({
        setup() {
          useSlideMod.useSlideI18n()
          return () => h('div', 'unreachable')
        },
      })
      outsideApp.config.warnHandler = () => {}
      await renderToString(outsideApp)
    } catch (error) {
      outsideError = error
    }
    assert.ok(outsideError instanceof Error, 'useSlideI18n 在 DeckSlide 外必须抛错')
    assert.match(outsideError.message, /useSlideI18n\(\)/)
    assert.match(outsideError.message, /DeckSlide/)
  } finally {
    await server.close()
  }
})
