# @slidecraft/core

SlideCraft 的框架运行时、演示外壳、公共组件、主题样式与多语言引擎。

## 源码导出模式（重要）

本包当前采用**源码导出**，没有预构建 `dist`：

- `.` 入口指向 `./src/index.ts`（内部引用 `.ts` 与 `.vue` 源文件）。
- 修改 `packages/core/src/` 后，消费方 Vite 开发服务器或构建立即使用最新源码，无需先跑包构建。
- 消费方必须使用 **Vite + `@vitejs/plugin-vue`**，并配置 `resolve.dedupe: ['vue']`，保证 `vue` 只解析到消费方的一份运行时实例。独立 `file:` 外部课件只 dedupe `'vue'` 即可（`@lucide/vue` 是 core 的 dependency，由其真实 importer 位置解析；强 dedupe `'@lucide/vue'` 到外部消费方根目录在符号链接安装下反而可能解析失败）。
- 样式通过 CSS 子路径或直接由 `createSlideCraftApp()` 自动导入；离线单文件构建请配合 `vite-plugin-singlefile` 与 `assetsInlineLimit: 100_000_000`。
- QA 工具已抽离为独立的 Node 包 [`@slidecraft/qa`](../qa/README.md)（`slidecraft-qa` CLI）；core 本身不依赖、也不 import `@slidecraft/qa` 或 `playwright`，只在 `App.vue` / `LanguagePicker.vue` 保留 `data-slidecraft-canvas`、`data-slide-id`、`data-locales`、`data-default-locale`、`data-slide-count`、`data-action`、`data-locale` 等极少量稳定 DOM 契约属性。

## 安装与最小入口

外部独立课件通过本地 `file:` 依赖安装：

```json
{
  "dependencies": {
    "@slidecraft/core": "file:../../packages/core",
    "vue": "^3.5.13"
  }
}
```

`src/main.ts`：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import deck from './deck'

createSlideCraftApp({ deck })
```

完整可运行的最小外部示例见仓库 `examples/external-minimal/`（独立 `npm install`，含 SVG 与 `?attachment`）；完整的 9 页三语言工程蓝图外部独立工程示例见 `examples/external-blueprint/`（含 blueprint 字阶 profile、测量基线与内容快照配置）。版本升级策略与破坏性变更迁移记录见 [`MIGRATION.md`](./MIGRATION.md)（迁移说明位置固定为本文件，不承诺升级零改动）。

## `package.json` exports 映射

| 子路径 | 目标文件 | 用途 |
| --- | --- | --- |
| `@slidecraft/core` | `./src/index.ts` | 运行时、组件、类型、i18n API 公共入口 |
| `@slidecraft/core/styles/global.css` | `./src/styles/global.css` | 默认主题与全局样式（`createSlideCraftApp` 已自动导入） |
| `@slidecraft/core/styles/engineering-blueprint.css` | `./src/styles/themes/engineering-blueprint.css` | 工程蓝图主题样式（`createSlideCraftApp` 已自动导入） |
| `@slidecraft/core/vite` | `./src/vite.ts` | Node/Vite 构建辅助导出（含 `attachmentLimits`），不进浏览器运行时 |

`@slidecraft/core/vite` 内部用显式 `.ts` 相对导入引用 `attachment-limits.ts`：

- 在 Vite 配置（`vite.config.ts`）中导入时由 Vite/esbuild 处理；
- 若被 Node 原生直接 `import`（例如 `check:content` 这类未打包的 `.mjs` 脚本），Node 使用原生类型擦除直接执行 `.ts`，需要 **Node.js 22.18+（推荐 24）**。

## Vite 配置建议

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { attachmentLimits } from '@slidecraft/core/vite'

export default defineConfig({
  base: './',
  plugins: [attachmentLimits(), vue(), viteSingleFile()],
  // 独立 file: 外部课件只 dedupe 'vue'：@lucide/vue 由 core 包位置解析，避免符号链接安装到仓库外时找不到包
  resolve: { dedupe: ['vue'] },
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
```

附件默认上限：单文件 10MiB、同一构建总量 30MiB、达到 80% 时警告；可通过 `attachmentLimits({ maxFileSize, maxTotalSize, warningThreshold })` 调整。

## 公共入口导出摘要

- 应用与定义：`createSlideCraftApp`、`defineDeck`、`defineSlide`、`DeckSlide`（内部统一页面包装器，一般课件无需手动使用）。
- 核心页面组件：`Slide`、`SlideViewport`、`LanguagePicker`。
- 布局组件：`TwoColumn`、`Grid`、`Stack`、`TitleLayout`、`SectionLayout`、`ComparisonLayout`、`ProcessLayout`、`TabPanel`。
- 内容与图形组件：`AttachmentDownload`、`BulletList`、`Callout`、`Card`、`ArchitectureDiagram`、`CodeBlock`、`CodeDiff`、`ConfigBlock`、`CycleDiagram`、`DataHighlight`、`DataTable`、`ExampleFlow`、`FlowDiagram`、`ImageFigure`、`Metric`、`RequestResponse`、`SequenceDiagram`、`StepReveal`、`TagList`、`TerminalBlock`、`Timeline`、`TypewriterText`。
- 组合式与 i18n API：`useSlideI18n`、`useI18n`、`useDeckContent`、`useReducedMotion`、`registerDeckMessages`、`getDeckDefaultLocale`、`getDeckLocales`、`getDeckMessageRoot`。
- 公共类型：`DeckDefinition`、`DeckMessages`、`DeckTheme`、`Locale`、`LocaleMessages`、`MessageValue`、`SlideContent`、`SlideDefinition`、`SlideDensity`、`CreateSlideCraftAppOptions`、`SlideInput`，以及全部组件 Props/数据接口类型（如 `ArchitectureNode`、`ArchitectureEdge`、`CodeHighlightRange`、`DiffLine`、`ConfigEntry`、`CycleStep`、`FlowItem`、`HttpRequest`、`HttpResponse`、`SequenceParticipant`、`SequenceMessage`、`StepRevealStep`、`TerminalEntry`、`TimelineItem`、`ComparisonMetric`、`ProcessStep`、`TabPanelItem` 等）。
- `CreateSlideCraftAppOptions` 支持可选 `rootComponent?: Component` 供开发组装层挂载自定义根组件（例如 `app` 的组件展示站 `ShowcaseApp`）；普通课件只传 `{ deck, mount? }` 即可。core 内部**不导入** `ShowcaseApp` 或任何具体 `decks/*`。

## 包边界规则

- `packages/core/src/**` 不得 import 具体课件（`decks/*`）、`app/` 源码、`ShowcaseApp`、`packages/qa` 或 Playwright。
- `vue` 声明在 `peerDependencies`（`^3.5.13`），`@lucide/vue` 声明在 `dependencies`。
- 在 `packages/core` 运行 `npm run typecheck`（`vue-tsc --noEmit -p tsconfig.json`）检查包内全部 `.ts` 与 `.vue`。
