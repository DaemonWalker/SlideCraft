import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const cacheDir = path.join(os.tmpdir(), `slidecraft-labels-ssr-${process.pid}-${Date.now()}`)

const countOccurrences = (text, needle) => text.split(needle).length - 1

test('组件内置 label 与 SVG aria-label 三语 SSR 契约（Vite middleware SSR）', async (t) => {
  const server = await createServer({
    root: repoRoot,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    plugins: [(await import('@vitejs/plugin-vue')).default()],
    resolve: { dedupe: ['vue'] },
    optimizeDeps: { noDiscovery: true, include: [] },
    cacheDir,
    server: {
      middlewareMode: true,
      hmr: false,
      ws: false,
      watch: null,
      fs: { allow: [repoRoot] },
    },
  })

  let i18n = null
  try {
    const { createSSRApp, h } = await import('vue')
    const { renderToString } = await import('@vue/server-renderer')
    const i18nModule = await server.ssrLoadModule('/packages/core/src/i18n/index.ts')
    i18n = i18nModule.useI18n()
    const loadComp = async (name, category = 'content') => (
      (await server.ssrLoadModule(`/packages/core/src/components/${category}/${name}.vue`)).default
    )

    const [
      TagList, ConfigBlock, RequestResponse,
      CycleDiagram, ArchitectureDiagram, SequenceDiagram,
      TypewriterText, StepReveal, SectionLayout, CodeDiff, Card, Callout,
    ] = await Promise.all([
      loadComp('TagList'),
      loadComp('ConfigBlock'),
      loadComp('RequestResponse'),
      loadComp('CycleDiagram'),
      loadComp('ArchitectureDiagram'),
      loadComp('SequenceDiagram'),
      loadComp('TypewriterText'),
      loadComp('StepReveal'),
      loadComp('SectionLayout', 'layout'),
      loadComp('CodeDiff'),
      loadComp('Card'),
      loadComp('Callout'),
    ])

    const render = (component, props = {}) => renderToString(createSSRApp({
      render: () => h(component, props),
    }))

    assert.equal(i18n.locale.value, 'zh-CN', 'SSR 初始语言应为 zh-CN')

    await t.test('TagList：默认标签本地化与 ariaLabel prop 覆盖', async () => {
      const expected = { 'zh-CN': '标签', ja: 'タグ', en: 'Tags' }
      for (const [locale, label] of Object.entries(expected)) {
        i18n.setLocale(locale)
        const html = await render(TagList, { items: ['Vue', 'Vite'] })
        assert.ok(html.includes(`aria-label="${label}"`), `TagList ${locale} 应输出 ${label}，实际 ${html}`)
        assert.ok(/<li[^>]*>Vue<\/li>/.test(html))
      }
      i18n.setLocale('en')
      const overridden = await render(TagList, { items: ['Vue'], ariaLabel: 'Custom topics' })
      assert.ok(overridden.includes('aria-label="Custom topics"'))
      const defaultItems = await render(TagList)
      assert.ok(defaultItems.includes('aria-label="Tags"'))
    })

    await t.test('ConfigBlock：secret 徽标本地化与 secretLabel 覆盖', async () => {
      const entries = [{ key: 'TOKEN', value: 'abc', sensitive: true }, { key: 'PORT', value: '8080' }]
      const expected = { 'zh-CN': 'secret', ja: 'シークレット', en: 'secret' }
      for (const [locale, label] of Object.entries(expected)) {
        i18n.setLocale(locale)
        const html = await render(ConfigBlock, { entries })
        assert.ok(new RegExp(`config-block__secret"[^>]*>${label}</span>`).test(html), `ConfigBlock ${locale} 徽标应为 ${label}，实际 ${html}`)
      }
      const custom = await render(ConfigBlock, { entries, secretLabel: '非公開ラベル' })
      assert.ok(/config-block__secret"[^>]*>非公開ラベル<\/span>/.test(custom))
    })

    await t.test('RequestResponse：四 label 与根 aria 三语同步、?? 空串与显式覆盖', async () => {
      const baseProps = {
        request: { method: 'POST', path: '/api/orders', headers: { 'Content-Type': 'application/json' }, body: '{"id":1}' },
        response: { status: 200, headers: { 'X-Trace': '1' }, body: '{"ok":true}' },
      }
      i18n.setLocale('zh-CN')
      const zh = await render(RequestResponse, baseProps)
      for (const text of ['>Headers<', '>Body<', '>Request<', '>Response<']) assert.ok(zh.includes(text), `zh 缺少 ${text}`)
      assert.ok(zh.includes('aria-label="Request / Response"'))

      i18n.setLocale('ja')
      const ja = await render(RequestResponse, baseProps)
      for (const text of ['>ヘッダー<', '>ボディ<', '>リクエスト<', '>レスポンス<']) assert.ok(ja.includes(text), `ja 缺少 ${text}`)
      assert.ok(ja.includes('aria-label="リクエスト / レスポンス"'))

      i18n.setLocale('en')
      const en = await render(RequestResponse, baseProps)
      for (const text of ['>Headers<', '>Body<', '>Request<', '>Response<']) assert.ok(en.includes(text))
      assert.ok(en.includes('aria-label="Request / Response"'))

      const custom = await render(RequestResponse, {
        ...baseProps,
        requestLabel: 'Req',
        responseLabel: 'Res',
        headersLabel: 'H',
        bodyLabel: '',
      })
      assert.ok(custom.includes('aria-label="Req / Res"'))
      assert.ok(custom.includes('>Req<') && custom.includes('>Res<') && custom.includes('>H<'))
      assert.ok(!custom.includes('>Body<'), 'bodyLabel 传空串时应保留空标题能力且不显示 Body')
      assert.ok(/<h3[^>]*><\/h3>/.test(custom))

      const withCaption = await render(RequestResponse, { ...baseProps, caption: 'Create order' })
      assert.ok(withCaption.includes('aria-label="Create order"'))
    })

    await t.test('三个 SVG 组件：ariaLabel > caption > 非空本地化兜底，绝不输出空 aria-label', async () => {
      const cases = [
        {
          comp: CycleDiagram,
          props: { items: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] },
          expected: { 'zh-CN': '循环图', ja: 'サイクル図', en: 'Cycle diagram' },
        },
        {
          comp: ArchitectureDiagram,
          props: { nodes: [{ id: 'n1', title: 'Node', x: 100, y: 100 }] },
          expected: { 'zh-CN': '架构图', ja: 'アーキテクチャ図', en: 'Architecture diagram' },
        },
        {
          comp: SequenceDiagram,
          props: {
            participants: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
            messages: [{ from: 'a', to: 'b', label: 'ping' }],
          },
          expected: { 'zh-CN': '时序图', ja: 'シーケンス図', en: 'Sequence diagram' },
        },
      ]

      for (const { comp, props, expected } of cases) {
        for (const [locale, fallback] of Object.entries(expected)) {
          i18n.setLocale(locale)
          const html = await render(comp, { ...props, caption: '' })
          assert.ok(html.includes('role="img"'), `${fallback} 应保留 role="img"`)
          assert.ok(html.includes(`aria-label="${fallback}"`), `${locale} 兜底 aria 应为 ${fallback}，实际 ${html.slice(0, 400)}`)
          assert.ok(!html.includes('aria-label=""'), '不应输出空 aria-label')

          const withCaption = await render(comp, { ...props, caption: 'Figure caption' })
          assert.ok(withCaption.includes('aria-label="Figure caption"'))

          const withExplicit = await render(comp, { ...props, caption: 'Figure caption', ariaLabel: 'Explicit aria' })
          assert.ok(withExplicit.includes('aria-label="Explicit aria"'))
        }
      }
    })

    await t.test('CycleDiagram 超 5 截断标记与三语生产可见提示、<3 横向降级标记', async () => {
      const items = ['一', '二', '三', '四', '五', '六'].map((title) => ({ title }))
      const expected = {
        'zh-CN': '仅显示前 5 步，共 6 步，请拆页',
        ja: '先頭 5 ステップのみ表示しています（全 6 ステップ）。スライドを分割してください',
        en: 'Showing the first 5 of 6 steps. Split into multiple slides.',
      }
      for (const [locale, label] of Object.entries(expected)) {
        i18n.setLocale(locale)
        const html = await render(CycleDiagram, { items })
        assert.ok(html.includes('data-cycle-truncated="true"'))
        assert.ok(html.includes('data-item-count="6"'))
        assert.ok(html.includes(label), `${locale} 截断提示缺失：${html}`)
        assert.equal(countOccurrences(html, 'class="cycle-diagram__node"'), 5)
      }
      i18n.setLocale('zh-CN')
      const linear = await render(CycleDiagram, { items: items.slice(0, 2) })
      assert.ok(linear.includes('data-cycle-degraded="linear"'))
      assert.ok(!linear.includes('data-cycle-truncated'))
    })

    await t.test('CodeDiff 支持字符串、CRLF 归一化、空串为空数组与字符串元素容错，非法类型清晰抛错', async () => {
      const html = await render(CodeDiff, { lines: 'const a = 1\r\nconst b = 2', syntax: false })
      assert.equal(countOccurrences(html, 'code-diff__line--context'), 2)
      const empty = await render(CodeDiff, { lines: '' })
      assert.equal(countOccurrences(empty, 'code-diff__line--context'), 0)
      const mixed = await render(CodeDiff, { lines: ['raw line', { type: 'added', content: 'new line' }] })
      assert.equal(countOccurrences(mixed, 'code-diff__line--context'), 1)
      assert.equal(countOccurrences(mixed, 'code-diff__line--added'), 1)
      await assert.rejects(render(CodeDiff, { lines: 42 }), /CodeDiff lines 必须是代码字符串或 DiffLine 数组/)
      await assert.rejects(render(CodeDiff, { lines: [42] }), /数组元素必须是字符串或含字符串 content/)
    })

    await t.test('ArchitectureDiagram wrap 折行 tspan、截断 id 标记与 Card/Callout tone validator', async () => {
      const html = await render(ArchitectureDiagram, {
        nodes: [{
          id: 'long-node',
          title: '这是一个长度明显超过默认节点宽度限制需要折行的长标题',
          description: '这段说明文字同样很长用于验证两行折行与超出最大行数时的省略号截断行为以及节点标识输出',
          x: 200,
          y: 120,
        }],
      })
      assert.ok(html.includes('data-node-text-truncated="long-node"'))
      assert.ok(html.includes('<tspan'))
      assert.ok(html.includes('…'))

      assert.equal(Card.props.tone.validator('accent'), true)
      assert.equal(Card.props.tone.validator('blue'), false)
      assert.equal(Callout.props.tone.validator('default'), false)
      assert.equal(Callout.props.tone.validator('success'), true)
    })

    await t.test('SequenceDiagram 丢弃非法消息时输出数量标记且不保留空白槽位', async () => {
      const html = await render(SequenceDiagram, {
        participants: [{ id: 'a', title: 'A', subtitle: 'sub' }, { id: 'b', title: 'B' }],
        showNumbers: false,
        messages: [
          { from: 'a', to: 'b', label: 'ok' },
          { from: 'missing', to: 'b', label: 'drop' },
        ],
      })
      assert.ok(html.includes('data-sequence-dropped-messages="1"'))
      assert.ok(html.includes('viewBox="0 0 1200 240"'), html.slice(0, 300))
      assert.ok(html.includes('>ok</text>'))
      assert.ok(!html.includes('>drop</text>'))
    })

    await t.test('SectionLayout 不传 description 时不渲染 p，传入时正常渲染', async () => {
      const empty = await render(SectionLayout, { number: 1, title: 'Section' })
      assert.ok(!empty.includes('<p'))
      const filled = await render(SectionLayout, { number: 2, title: 'Section', description: 'Sub' })
      assert.ok(/<p[^>]*>Sub<\/p>/.test(filled))
      assert.ok(/>02<\/div>/.test(filled))
    })

    await t.test('TypewriterText / StepReveal 在 SSR 脱离 DeckSlide 渲染不抛错且静态全量/步骤状态正确', async () => {
      i18n.setLocale('zh-CN')
      const tokens = ['今天', '天气', '很好']
      const tw = await render(TypewriterText, { tokens, autoPlay: false })
      assert.ok(/class="typewriter-text__sr-only"[^>]*>今天天气很好<\/span>/.test(tw))
      assert.equal(countOccurrences(tw, 'typewriter-text__token--visible'), tokens.length, 'autoPlay=false 时 SSR 全部 token 应带可见 class')

      const twCustomAria = await render(TypewriterText, { tokens, autoPlay: false, ariaLabel: '完整句' })
      assert.ok(/class="typewriter-text__sr-only"[^>]*>完整句<\/span>/.test(twCustomAria))

      const twAuto = await render(TypewriterText, { tokens })
      assert.equal(countOccurrences(twAuto, 'typewriter-text__token--visible'), 0, 'autoPlay=true 初始进度为 0')

      const steps = [{ title: 'S1' }, { title: 'S2' }, { title: 'S3' }]
      const sr = await render(StepReveal, { steps, activeStep: 2, restartOnEnter: false, keyboard: false })
      assert.equal(countOccurrences(sr, 'step-reveal__step--visible'), 2)
      assert.equal(countOccurrences(sr, 'step-reveal__step--current'), 1)
      assert.ok(sr.includes('2 / 3'))

      i18n.setLocale('en')
      const srEn = await render(StepReveal, { steps, activeStep: 0 })
      assert.ok(srEn.includes('Previous step') && srEn.includes('Next step'))
      i18n.setLocale('zh-CN')
    })
  } finally {
    if (i18n) i18n.setLocale('zh-CN')
    try {
      await server.close()
    } finally {
      await fs.rm(cacheDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
})
