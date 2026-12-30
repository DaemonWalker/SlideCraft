# 课件制作

SlideCraft 的页面结构使用 **Vue SFC**（不引入 JSON 页面描述），页面本地化内容放在同目录 TypeScript `content` 对象中。**不要求三语言齐全**：可以只做中文，也可以只给部分页面、部分字段提供英文或日文。

两类课件位置：

- **仓库内课件**：`decks/<course>/`（内置 `decks/demo/`、`decks/blueprint/`），由开发组装层 `app/src/main.ts` 传给 `createSlideCraftApp({ deck })`。
- **独立外部课件**：自己的目录或仓库，参考 [`examples/external-minimal/`](../examples/external-minimal/) 和 [`examples/external-blueprint/`](../examples/external-blueprint/)，通过 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，拥有自己的 `package.json`、lockfile、`index.html`、`src/main.ts` 与 `vite.config.ts`。

框架组件、类型和 API 一律从 `@slidecraft/core` 公共入口导入，**禁止**深引 `packages/core/src/...`。

## 0. 选择视觉主题（可选）

默认主题为 `'default'`；工程培训、架构或流程讲解可在 `defineDeck` 中设置 `theme: 'engineering-blueprint'`。蓝图会自动统一标题、卡片、结论条、表格与图节点样式，并用 `Slide` 的 `density`（`'auto' | 'low' | 'regular' | 'full'`）控制空间分配；未声明该主题的课件外观不变。

启用示例、色板、字阶与 `density` 规范统一见[工程蓝图主题](engineering-blueprint.md#1-启用主题)。预览内置 9 页蓝图示例可打开 `http://localhost:7100/?deck=blueprint`（或离线 HTML 加 `?deck=blueprint`）。

## 1. 创建按页面聚合的目录

参考 `decks/demo/` 结构：

```text
decks/my-course/
├─ package.json                     # 可选（纳入根 workspaces 时建议建）
├─ index.ts                         # defineDeck：id、语言、theme、messages、slides 顺序
├─ messages.ts                      # 课件级多语言 title、subtitle
├─ assets/                          # 课件专属图片、SVG、附件（也可就近放 slides/<id>/ 下）
└─ slides/
   ├─ cover/
   │  ├─ Slide.vue                  # 页面组件
   │  └─ index.ts                   # defineSlide：id、component、content
   └─ order-api/
      ├─ Slide.vue
      └─ index.ts
```

- `slides` 数组顺序决定页序；增删或排序页面只改 `index.ts` 的 `slides` 数组和对应目录。
- `slide.id` 与 `deck.id` 必须非空且不含 `.`；`slide.id` 在课件内唯一（建议与目录名一致）。
- 不在 `slides` 注册表另存一份 `title/section/duration/notes`；这些元数据只存各语言 `content`。
- 若给 `decks/my-course` 建 `package.json` 并纳入根 workspaces，`dependencies` 声明 `"@slidecraft/core": "file:../../packages/core"` 与 `"vue": "^3.5.13"`，然后在根目录运行 `npm install`。

## 2. 复制公共页面模板（推荐起点）

`templates/slides/` 提供 7 个普通 Vue SFC 模板，每个配同名 `.ts` 的 `defineSlide` 内容示例：

| 模板文件 | 配套内容示例 | 适用场景 | `density` 示例 |
| --- | --- | --- | --- |
| `CoverSlide.vue` | `CoverSlide.ts` | 深色封面 + `TitleLayout` + 标签 | 封面（`dark`） |
| `BulletSlide.vue` | `BulletSlide.ts` | 要点列表 + `Callout` 结论 | `auto` |
| `TwoColumnSlide.vue` | `TwoColumnSlide.ts` | 左右双栏 `Card` 组对照 | `regular` |
| `CodeExplainSlide.vue` | `CodeExplainSlide.ts` | 左 `CodeBlock` + 右要点 `BulletList` | `regular` |
| `DataTableSlide.vue` | `DataTableSlide.ts` | `DataTable` 主表 + 结论条 | `regular` |
| `ArchitectureSlide.vue` | `ArchitectureSlide.ts` | `ArchitectureDiagram` 主图 + 结论 | `low` |
| `CustomSlide.vue` | `CustomSlide.ts` | 自定义 HTML/CSS 网格（引用主题变量） | `auto` |

使用步骤：

1. 复制 `templates/slides/<Name>Slide.vue` 到课件的 `slides/<my-page>/Slide.vue`。
2. 参考同名 `.ts` 新建 `slides/<my-page>/index.ts`，改 `id` 与 `content`，保留 `title` 和 `section`。
3. 保持从 `@slidecraft/core` 导入 `defineSlide` 和组件，不要改成相对路径深引。
4. 在课件 `index.ts` 的 `slides` 数组中按页序加入该页。
5. 搭配蓝图时在 `defineDeck` 写 `theme: 'engineering-blueprint'`。完整组合示例见 `templates/slides/index.ts` 的 `templateExampleDeck`。

## 3. 编写页面 `Slide.vue`

所有组件、类型和取词 API 从 `@slidecraft/core` 导入：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, ImageFigure, Slide, TwoColumn, useSlideI18n } from '@slidecraft/core'
import flowImage from '../../assets/flow.svg'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    footer="业务开发培训"
  >
    <TwoColumn ratio="1.2fr 0.8fr">
      <template #left><BulletList :items="bullets" /></template>
      <template #right><ImageFigure :src="flowImage" :alt="t('imageAlt')" /></template>
    </TwoColumn>
  </Slide>
</template>
```

- 字符串用 `t('field')`（支持 `{param}` 插值）；数组、对象用 `computed(() => tm<T>('field'))` 保证响应式。
- 可选字符串字段可用 `tm<string | undefined>('subtitle') ?? ''`，避免读取不存在字段时提示缺失。
- 命令、代码、专有名词或固定中英文案可以直接写死；非基础语言缺字段回退到 `defaultLocale`。语言参数和巡检规则见[多语言](internationalization.md)。
- `useSlideI18n()` 只能在 `DeckSlide` 包装的页面或其子组件中使用（普通演示、演讲者当前/下一页与观众视图已自动包装）；包装器外调用会抛错。框架界面标签用 `useI18n().t('app.xxx')`。

特殊页面可直接写 HTML、CSS 或 SVG。深色页用 `<Slide dark>` 和 `--on-dark`、`--on-dark-muted`、`--accent-on-dark` 等主题变量。蓝图主题下可用 `.bp-icon`、`.bp-number`、`.bp-svg-*` 辅助类，普通正文不要低于 20px。

## 4. 编写页面内容 `slides/<id>/index.ts`

每页用 `defineSlide` 定义 `id`、`component` 和按语言聚合的 `content`：

```ts
import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'order-api',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '订单查询 API',
      section: '核心流程',
      duration: '5 分钟',
      notes: '介绍订单查询的请求与响应流程。',
      eyebrow: '01 · 核心流程',
      subtitle: '从接收请求到返回响应',
      bullets: ['接收请求', '查询数据', '组装响应'],
      imageAlt: '订单查询流程图',
    },
    en: {
      title: 'Order Query API',
      section: 'Core Flow',
      bullets: ['Receive request', 'Query data'],
    },
  },
})
```

- 每个提供的语言对象至少满足 TS `SlideContent` 的 `title`、`section` 字符串要求；运行时 `check:content` 强制校验基础语言必填，非基础语言只校验已提供字段类型。
- `content` 只放字符串、有限数字、布尔值及其数组和普通对象，不放函数、组件实例或 `null` / `undefined` 字段值。上例 `en` 省略的字段会自动回退 `'zh-CN'`。

## 5. 编写课件级 `messages.ts` 与 `index.ts`

`messages.ts` 放课件级多语言信息（`defaultLocale` 对应的 `title` 必填，`subtitle` 可选）：

```ts
export default {
  'zh-CN': {
    title: '业务开发培训',
    subtitle: '订单查询 API',
  },
}
```

课件 `index.ts` 用 `defineDeck` 汇总并决定页序：

```ts
import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import orderApi from './slides/order-api'
import messages from './messages'

export const myCourse = defineDeck({
  id: 'my-course',
  defaultLocale: 'zh-CN',           // 可省略，默认 'zh-CN'
  locales: ['zh-CN'],               // 可省略，默认 [defaultLocale]；提供时必须包含 defaultLocale
  messages,
  slides: [cover, orderApi],
})

export default myCourse
```

`defaultLocale` 与 `locales` 完整语义见[多语言 §2](internationalization.md#2-课件语言策略defaultlocale-与-locales)。

## 6. 在应用中启用课件

### 仓库内开发预览

不要修改 `App.vue`。编辑开发组装入口 `app/src/main.ts` 选择课件：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import { myCourse } from '../../decks/my-course'

createSlideCraftApp({ deck: myCourse })
```

如需保留 `?deck=blueprint` 切换，可仿照 `main.ts` 现有 `URLSearchParams` 逻辑选择不同 `deck`。`createSlideCraftApp` 会自动注册课件消息，普通演示、总览、备注、浏览器标题、演讲者与观众视图共用这份数据。

### 独立外部课件（`file:` 依赖）

以可直接运行的 [`examples/external-minimal/`](../examples/external-minimal/) 为起点：

1. 复制其 [`package.json`](../examples/external-minimal/package.json) 与 [`vite.config.ts`](../examples/external-minimal/vite.config.ts) 到独立目录，按相对位置调整 `"@slidecraft/core": "file:..."` 和 `"@slidecraft/qa": "file:..."`，不把它加入外部无关的 workspaces。scripts 与 Vite 配置细节见[构建与交付](deployment.md#独立外部课件构建与-qafile-依赖)。
2. 在该目录独立运行 `npm install`，生成自己的 lockfile 和 `node_modules/.bin/slidecraft-qa`；不要依赖外部 `.qa/node_modules`。
3. 复制 `packages/qa/templates/AGENTS.md` 到课件根目录作为 AI 协作规则（含 11 条规则与自验证顺序）。若使用模板里的 `docs/components.md` 等仓库文档路径查阅参考，请在 SlideCraft 仓库中打开或改用项目文档地址。
4. 按 `src/deck/` 结构组织课件，`src/main.ts` 调用 `createSlideCraftApp({ deck })`；运行 `npm run check`、`check:visual`、`check:smoke`、`check:offline` 并浏览器打开 `dist/index.html` 抽查。

外部 Vite 配置的关键点：`base: './'`、`attachmentLimits()`、`vue()`、`viteSingleFile()`、`moduleGraphGuard()`，以及**只 dedupe `'vue'`**（不强 dedupe `'@lucide/vue'`）。

## 7. 添加图片和其他资源

图片、SVG 和附件放在课件自己的目录（如 `assets/` 或 `slides/<id>/assets/`），通过静态 ES import 引入：

```ts
import architectureImage from '../../assets/architecture.svg'
```

```vue
<ImageFigure :src="architectureImage" alt="系统架构图" />
```

推荐 SVG、WebP 或压缩后的 PNG。不要运行时 `fetch()` 本地资源，也不要依赖 CDN、远程字体或脚本。跨课件或展示站共享的资源才放共享资源目录（展示站自用资源在 `app/src/showcase/assets/`）。

### 添加可下载附件

使用 `?attachment` 导入并通过 `AttachmentDownload` 展示：

```vue
<script setup lang="ts">
import { AttachmentDownload } from '@slidecraft/core'
import practiceFile from '../../assets/attachments/practice.zip?attachment'
</script>

<template>
  <AttachmentDownload
    :src="practiceFile"
    file-name="practice.zip"
    description="本节课的源码与练习。"
  />
</template>
```

`attachmentLimits` 在构建时校验大小并生成 Base64 Data URL：默认单文件 ≤10MiB、同一构建总量 ≤30MiB、重复导入同一文件只计一次。消费方需在类型声明文件中加入 `declare module '*?attachment'`；调整上限见[构建与交付](deployment.md#离线资源规则与附件限制)。

## 8. 检查页面

QA 统一使用 `@slidecraft/qa` 的 `slidecraft-qa` CLI（根目录和 `app/` 的 `check:content` 已转发到它）：

```bash
# 仓库根目录
npm run check                                                   # typecheck + check:content
npm run check:content -- --entry decks/my-course/index.ts       # 指定课件入口（--entry 可重复）
npm run check:visual -- --slides 1,3 --locales zh-CN            # 局部截图与 reduced-motion 检查
npm run check:smoke                                             # 框架交互冒烟
npm run check:offline                                           # 普通 build + file:// 断网检查

# 独立外部课件（按 examples/external-minimal 的 scripts）
npm run check                                                   # typecheck + check:content + build:offline
npm run check:offline                                           # build:offline + 离线检查
```

使用要点：

- 无需预启 `npm run dev`；QA 自己管理临时 Vite server、端口和 Edge 生命周期。`check:content` 用 Vite SSR 加载真实模块图，校验 ID、语言配置、基础语言必填字段、`MessageValue` 类型、组件有效性以及静态 `density`/`theme`；**不会**因缺少 `ja`/`en`、各语言键集合不同或固定英文文案报错。
- 报告和截图默认在 `.slidecraft-qa/`。`visual` 默认硬失败项包括 `data-overflow`、`pageerror`、`[SlideCraft]` 溢出警告和图片加载失败；`reduced-motion` pass 默认随 `visual` 运行。视觉检查必须实际打开失败页和代表页 PNG 查看，必要时显式运行 `npx slidecraft-qa sheets` 生成六宫格。
- `slidecraft.qa.config.ts` 只由 QA CLI 在 Node 侧加载，绝不要在页面或课件入口中 import。配置项与 `rules` 汇总示例见 [`packages/qa/README.md`](../packages/qa/README.md)。
- 可选的高级能力——字阶校验（含蓝图 profile）、`probes` 测量基线、`snapshot`/`verify-snapshot` 内容保真和 `sheets` 缩略拼图——按需查阅 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md) 与可运行示例 [`examples/external-blueprint/`](../examples/external-blueprint/)。蓝图字阶 profile 只有显式设置 `typography.preset: 'engineering-blueprint'` 才启用。
- 样式保真任务可在开工前确认快照，收尾用 `npx slidecraft-qa verify-snapshot` 核对未被 `allowChanges` 覆盖的文案与页序变化；它绝不写快照文件。
- `smoke` 已自动覆盖图片预览（Escape/按钮关闭与焦点归还）、触屏水平滑动阈值、弹层、语言选择器和键盘导航；多屏 Window Management、副屏同步与实机全屏仍需按[离线验收清单](deployment.md#离线验收清单)做人工实机检查。
