# SlideCraft

基于 Vue 3 + TypeScript + Vite 的组件化 HTML 幻灯片框架。源码按组件维护，构建后交付一个可离线双击打开的 `dist/index.html`。

## 已实现

- 固定 1920 × 1080 设计画布。
- 小窗口等比缩小，大窗口保持原始尺寸并居中留空，缩放比例不超过 1。
- 页面内部不随窗口重排，开发模式下提供内容溢出提示。
- 按钮、键盘、触屏翻页和 Hash 页码定位。
- 幻灯片总览、讲师备注、快捷键帮助和全屏演示。
- Chrome／Edge 多屏演讲者模式，支持双窗口页码与语言同步，以及本地当前时间、总用时和按页累计的讲述时间；权限或自动跨屏全屏失败时可手动布置兼容双窗口，其余初始化失败回退普通演示。
- 全屏时隐藏工具栏、底部导航和进度条。
- 30 个布局与内容组件，以及 9 页示例课件。
- GitHub Pages 组件展示站，提供搜索、真实预览、API、示例代码和三语言切换。
- 中文、日文、英文切换，覆盖工具栏、课件正文、总览、讲师备注和浏览器标题；课件通过 `defaultLocale` 回退和可选 `locales` 支持单语言或部分翻译。
- 自动保存语言选择，下次打开时恢复。
- CSS、JavaScript、本地图片和下载附件全部内嵌的单文件构建。

## 启动与构建

```bash
npm install
npm run dev
```

开发服务器默认使用 7100 端口；如果已被占用，会自动尝试下一个可用端口。也支持通过 Vite 参数覆盖，例如：

```bash
npm run dev -- --port 7200
```

生成单文件离线版：

```bash
npm run check
npm run build:offline
```

常用检查命令：

- `npm run typecheck`：`vue-tsc --noEmit`。
- `npm run check:content`：默认检查 `src/decks/demo/index.ts`；用 `npm run check:content -- --entry src/decks/my-course/index.ts` 检查指定课件，也可重复多个 `--entry`。
- `npm test`：运行 `tests/content-check.test.mjs`（`node --test`），覆盖单语言/固定英文通过、缺语言不误报、缺基础字段非零失败、部分翻译回退与包装器外报错、重复/含点/空 ID 失败。
- `npm run check`：类型检查＋demo 和 blueprint 两套示例的 `check:content`。

交付文件：

```text
dist/index.html
```

该文件不需要服务器。接收方可以使用现代 Chrome 或 Edge 直接打开，也可以在断网后切换语言。

组件展示站：

```bash
npm run dev:showcase -- --port 7101
npm run build:pages
```

Pages 构建同样输出 `dist/index.html`，但根组件切换为 `src/showcase/ShowcaseApp.vue`。自动部署配置见根目录 `.github/workflows/pages.yml`。

## 项目结构

```text
src/
├─ core/                 # Slide、SlideViewport、翻页、演讲者模式、types 与 defineDeck/defineSlide
├─ runtime/              # DeckSlide 统一包装器、useSlideI18n 与页面上下文
├─ components/
│  ├─ layout/            # TwoColumn、Grid、Stack
│  ├─ content/           # 列表、卡片、代码、图片、表格、流程等
│  ├─ LanguagePicker.vue # 自定义语言菜单与键盘交互（选项带 data-locale）
│  └─ index.ts           # 统一组件出口
├─ decks/
│  └─ demo/              # 示例课件（blueprint 结构相同）
│     ├─ index.ts        # defineDeck：id、defaultLocale、locales、theme、messages、slides
│     ├─ messages.ts     # 课件级多语言 title / subtitle
│     └─ slides/<id>/    # 每页一个目录：Slide.vue + index.ts（defineSlide 的 content）
├─ i18n/index.ts         # 框架字典（app、showcase）、decks 注册表、语言状态与 useDeckContent
├─ styles/global.css     # 主题变量、字体与语言排版
├─ index.ts              # 公共 API 汇总导出
├─ createSlideCraftApp.ts # 注册课件字典、加载样式并挂载课件外壳或 showcase 展示站
├─ main.ts               # 组装层：选择 demo／blueprint 或 showcase
└─ App.vue               # 演示工具栏、导航和弹层（只接收 deck prop）
scripts/                 # check:content 核心模块与 CLI（不进运行时 HTML）
tests/                   # node:test 内容与回退自动化测试
```

## 多语言

工具栏右上角可以切换中文、日文和英文，默认使用中文。`LanguagePicker.vue` 支持鼠标、方向键、Home、End、Enter、Esc 和点击外部关闭。选择保存在当前浏览器的 `localStorage` 中（键名 `slidecraft-locale`），并同步更新 `<html lang>`；存储受限时当次切换仍有效。

- 框架界面文案在 `src/i18n/index.ts` 的 `app` 命名空间（展示站为 `showcase`），使用 `useI18n()` 的 `t`/`tm`，缺失回退 `zh-CN`。
- 课件内容写在各页 `index.ts` 的 `content` 和课件 `messages.ts` 中，启动时由 `createSlideCraftApp` 注册到响应式字典的 `decks.<deck.id>` 下。页面组件使用 `useSlideI18n()` 的 `t`/`tm`（路径相对本页 `content`），按当前语言 → 课件 `defaultLocale` 回退。
- 非基础语言缺少某些字段时自动回退 `defaultLocale`；课件可以只提供 `zh-CN`，也可以保留固定英文文案，不会被 `check:content` 判错。

页面内示例：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { BulletList } from '../../../../components'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <h2>{{ t('title') }}</h2>
  <BulletList :items="bullets" />
</template>
```

`t()` 用于字符串并支持 `{参数}` 替换；`tm()` 用于数组或对象，在 `script setup` 中应包在 `computed()` 内。`useSlideI18n()` 只能在 `DeckSlide` 包装的页面内使用（普通、演讲者、观众视图均已自动包装），包装器外调用会抛错。

## 制作一套新课件

### 1. 按页创建目录

复制 `src/decks/demo` 结构为 `src/decks/my-course`，每页建立 `slides/<id>/Slide.vue` 与 `slides/<id>/index.ts`。

### 2. 定义页面内容 `slides/order-api/index.ts`

```ts
import { defineSlide } from '../../../../core/define'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'order-api',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '订单查询 API',
      section: '核心流程',
      duration: '5 分钟',
      notes: '介绍订单查询的请求与响应。',
      eyebrow: '01 · 核心流程',
      subtitle: '从接收请求到返回响应',
      bullets: ['接收请求', '查询数据', '组装响应'],
    },
  },
})
```

`Slide.vue` 中用 `<Slide :title="t('title')" :subtitle="t('subtitle')" :eyebrow="t('eyebrow')">` 和 `computed(() => tm<string[]>('bullets'))` 组合 `TwoColumn`、`BulletList` 等组件。

### 3. 注册课件 `index.ts` 与 `messages.ts`

```ts
// messages.ts
export default { 'zh-CN': { title: '业务开发培训', subtitle: '订单查询 API' } }

// index.ts
import { defineDeck } from '../../core/define'
import orderApi from './slides/order-api'
import messages from './messages'

export const myCourse = defineDeck({
  id: 'my-course',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  messages,
  slides: [orderApi],
})
```

然后在 `src/main.ts` 组装层中导入你的课件，并调用 `createSlideCraftApp({ deck: myCourse })` 替换默认示例（无需也不应修改 `App.vue`）。

## 组件目录

| 类型 | 组件 |
| --- | --- |
| 页面 | `Slide`、`SlideViewport` |
| 布局 | `TwoColumn`、`Grid`、`Stack`、`TabPanel` |
| 文本 | `BulletList`、`TagList`、`Metric` |
| 容器 | `Card`、`Callout` |
| 媒体 | `AttachmentDownload`、`CodeBlock`、`ExampleFlow`、`CodeDiff`、`TerminalBlock`、`ImageFigure` |
| 开发配置 | `ConfigBlock`、`RequestResponse` |
| 数据 | `DataHighlight`、`DataTable` |
| 图形 | `FlowDiagram`、`Timeline`、`ArchitectureDiagram`、`SequenceDiagram`、`CycleDiagram` |
| 动效 | `StepReveal`、`TypewriterText` |

所有组件都可以使用 Vue Props 和 Slots 扩展。特殊页面可以直接编写 HTML、CSS 或 SVG，不必强行套用现有组件。

### 图片放大预览

`ImageFigure` 默认启用点击放大，现有图片无需修改。课件中的普通图片应优先统一使用该组件：

```vue
<ImageFigure
  :src="diagram"
  alt="系统流程图"
  caption="从接收请求到返回响应"
/>
```

点击图片后会在页面顶层打开大图，支持关闭按钮、Esc 和点击遮罩关闭；关闭后焦点回到原图，预览打开时翻页快捷键不会误触。只有装饰性或明确不需要放大的图片才设置 `:zoomable="false"`。

## 缩放规则

```ts
scale = Math.min(
  1,
  availableWidth / 1920,
  availableHeight / 1080,
)
```

可用空间已经扣除工具栏、导航栏和舞台内边距。全屏时这些区域隐藏，因此 1920 × 1080 的屏幕可以实现 1:1 显示。

## 单文件制作注意事项

- 图片通过 ES Module 导入，构建时自动内嵌。
- 不使用 CDN、远程字体或运行时 `fetch` 本地文件。
- 图片优先使用 SVG、WebP 或压缩后的 PNG。
- 页码使用 `#/1` 形式，适配 `file://`。
- 当前版本不包含 PDF、PPTX 导出和可视化编辑器。

## 第三方资源

图标来自 Lucide，通过 `@lucide/vue` 使用，许可证为 ISC。示例示意图由项目内 SVG 绘制，无外部图片依赖。
