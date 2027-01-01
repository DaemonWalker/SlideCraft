# @slidecraft/core

SlideCraft 的框架运行时、演示外壳、公共组件、主题样式与多语言引擎。

## 预构建 `dist` 分发模式（自 0.2.0 起）

本包自 `0.2.0` 起采用**预构建 `dist` 分发**（`0.1.x` 为源码导出）：

- `.` 浏览器入口指向 `./dist/index.js`（类型 `./dist/index.d.ts`），`./vite` Node 构建辅助入口指向 `./dist/vite.js`（类型 `./dist/vite.d.ts`），SFC render 函数已预编译，内部 `.ts` 相对说明符在 `.js`/`.d.ts` 中均已改写为 `.js`。
- 消费方 `tsconfig.json` **不再需要** `allowImportingTsExtensions`（普通 `tsc` 非 `noEmit` 类型编译也可直接引用 `@slidecraft/core` 类型）。消费方自身仍写 Vue SFC，因此构建课件仍需 `@vitejs/plugin-vue`。
- 消费方需直接安装 `vue`（peer，`^3.5.13`）与 `@lucide/vue`（core 的 dependency 会自动安装；消费方直接 import 图标时也应显式声明）。外部 `file:` 或 tarball 工程建议配置 `resolve.dedupe: ['vue']` 保证 `vue` 只有一份实例；独立 `file:` 外部课件**只 dedupe `'vue'`**（不要强 dedupe `'@lucide/vue'`，原因见 [`docs/deployment.md`](../../docs/deployment.md)）。
- CSS：Vite 构建 core 时把全局样式、工程蓝图主题与所有组件 scoped 样式汇总到 `dist/style.css`，`dist/index.js` 顶部带带浏览器环境守卫（`window`/`document`/`matchMedia` 均存在时）的 `import('./style.css')` 动态副作用导入——在真实浏览器加载入口模块即触发样式加载（`createSlideCraftApp` 与直接用公共组件均覆盖），在消费方 Vite 生产构建中 CSS 被静态解析并内联/自动预加载（`vite-plugin-singlefile` + `cssCodeSplit: false` 下合并进唯一 `<style>`）。采用带守卫的动态导入而非顶层静态 `.css` import 的原因：tarball 安装后 Vite SSR 会将位于 `node_modules` 真实目录的 core 外部化为 Node 原生 ESM import，静态 CSS import 会在 Node 抛 `ERR_UNKNOWN_FILE_EXTENSION`。公开子路径 `./styles/global.css` 与 `./styles/engineering-blueprint.css` 分别指向原样拷贝的 `dist/styles/global.css` 与 `dist/styles/themes/engineering-blueprint.css`。core 自身 `sourceMap` 为 external `.map` 文件，不内联进消费方交付 HTML。
- 修改仓库内 `packages/core/src` 后，运行根 `npm run build:packages`（或带 `pre*` 钩子的标准根脚本会自动按内容 hash 新鲜度重建）刷新 `dist`；`file:` 消费方不会自动编译 `src`。包内构建脚本为 `packages/core/scripts/build.mjs`，产物只包含在 `dist/` 中，发布 `files` 为 `dist`、`README.md`、`MIGRATION.md`、`CHANGELOG.md`。
- QA 工具已抽离为独立的 Node 包 [`@slidecraft/qa`](../qa/README.md)（`slidecraft-qa` CLI）；core 本身不依赖、也不 import `@slidecraft/qa` 或 `playwright`，只保留少量稳定 DOM 契约属性：`data-slidecraft-canvas`、`data-theme`、`data-scale` 在 `packages/core/src/core/SlideViewport.vue`（画布与外层缩放容器），`data-slide-id` 在 `packages/core/src/runtime/DeckSlide.vue`（透传到页组件根元素），`data-locales`、`data-default-locale`、`data-deck-id`、`data-slide-count` 与按钮 `data-action` 在 `packages/core/src/App.vue`（`.app-shell` 与工具/导航按钮，`data-deck-id` 为当前 `deck.id`），`data-locale` 在 `packages/core/src/components/LanguagePicker.vue`。

## 安装与最小入口

外部独立课件在本地联调时通过 `file:` 依赖安装（也可安装发布后的 `.tgz` tarball 或 registry `0.2.0`）：

```json
{
  "dependencies": {
    "@slidecraft/core": "file:../../packages/core",
    "vue": "^3.5.13",
    "@lucide/vue": "^1.70.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^5.2.1",
    "vite": "^6.0.5",
    "vite-plugin-singlefile": "^2.2.0",
    "typescript": "~5.7.2",
    "vue-tsc": "^3.3.14"
  }
}
```

tarball 安装方式（在临时或独立课件目录）：`npm install /path/to/slidecraft-core-0.2.0.tgz /path/to/slidecraft-qa-0.2.0.tgz vue @lucide/vue`，再把 `vite` 等构建 devDependencies 装上即可；tarball 装进 `node_modules/@slidecraft/core` 的是真实目录而非 symlink。版本变更记录见 [`CHANGELOG.md`](./CHANGELOG.md)。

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
| `@slidecraft/core` | `types: ./dist/index.d.ts`，`default: ./dist/index.js` | 运行时、组件、类型、i18n API 公共入口（自动加载 `dist/style.css`） |
| `@slidecraft/core/styles/global.css` | `./dist/styles/global.css` | 原样拷贝的默认主题与全局样式（`createSlideCraftApp` 已通过汇总 CSS 自动加载） |
| `@slidecraft/core/styles/engineering-blueprint.css` | `./dist/styles/themes/engineering-blueprint.css` | 原样拷贝的工程蓝图主题样式（`createSlideCraftApp` 已通过汇总 CSS 自动加载） |
| `@slidecraft/core/vite` | `types: ./dist/vite.d.ts`，`default: ./dist/vite.js` | Node/Vite 构建辅助导出（`attachmentLimits`），纯 ESM JS，无 `.ts` 残留，不进浏览器运行时 |
| `@slidecraft/core/package.json` | `./package.json` | 包元数据（供工具定位包根，如 QA `findCoreRoot`） |

`./vite` 由 `tsconfig.vite.json`（`tsc` + `rewriteRelativeImportExtensions`）单独编译，与浏览器入口完全分离。包要求 `Node.js >=22.18`（主要用于 `./vite` 的 Node 工具链兼容性约定；运行时代码本身是纯 ESM JS）。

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

- 应用与定义：`createSlideCraftApp`、`defineDeck`、`defineSlide`、`DeckSlide`（渲染 `deck.slides[i]` 并提供 `useSlideI18n` 上下文的页面包装器；自定义 `rootComponent` 外壳渲染课件页时应使用它，而不要用视觉排版容器 `Slide` 或裸 `<component>` 替代后在子页面里调用 `useSlideI18n`）。
- 核心页面组件：`Slide`、`SlideViewport`、`LanguagePicker`。
- 布局组件：`TwoColumn`、`Grid`、`Stack`、`TitleLayout`、`SectionLayout`、`ComparisonLayout`、`ProcessLayout`、`TabPanel`。
- 内容与图形组件：`AttachmentDownload`、`BulletList`、`Callout`、`Card`、`ArchitectureDiagram`、`CodeBlock`、`CodeDiff`、`ConfigBlock`、`CycleDiagram`、`DataHighlight`、`DataTable`、`ExampleFlow`、`FlowDiagram`、`ImageFigure`、`Metric`、`RequestResponse`、`SequenceDiagram`、`StepReveal`、`TagList`、`TerminalBlock`、`Timeline`、`TypewriterText`。
- 组合式与 i18n API：`useSlideI18n`（返回 `{ t, tm }`；`t` 与 `tm` 都在当前 locale 与课件 `defaultLocale` 全缺对应类型值时返回兜底并在 DEV 下输出实例内去重的 `[SlideCraft]` 警告：`t` 全缺字符串返回 `path`，`tm` 在两处均为 `null`/`undefined` 时返回该 nullish 值并告警，命中任意非 null 值静默）、`useI18n`、`useDeckContent`、`useReducedMotion`、`registerDeckMessages`、`registerMessages`、`getDeckDefaultLocale`、`getDeckLocales`、`getDeckMessageRoot`。
- 公共类型：定义与多语言基础类型 `DeckDefinition`、`DeckMessages`、`DeckTheme`、`Locale`、`LocaleMessages`、`MessageValue`、`SlideContent`、`SlideDefinition`、`SlideDensity`、`CreateSlideCraftAppOptions`、`SlideInput`、`MessageTree`；以及组件相关的**数据项、事件载荷与字段联合类型**（不导出 `XxxProps` 接口），如 `StepItem`、`SemanticTone`、`ArchitectureNode`、`ArchitectureNodeIcon`、`ArchitectureNodeKind`、`ArchitectureEdge`、`CodeHighlightRange`、`DiffLine`、`DiffLineType`、`ConfigEntry`、`CycleStep`、`FlowItem`、`HttpRequest`、`HttpResponse`、`SequenceParticipant`、`SequenceMessage`、`StepRevealStep`、`StepRevealChange`、`TerminalEntry`、`TimelineItem`、`ComparisonMetric`、`ProcessStep`、`TabPanelItem` 等。
- `CreateSlideCraftAppOptions` 支持可选 `rootComponent?: Component` 供开发组装层挂载自定义根组件（例如 `app` 的组件展示站 `ShowcaseApp`）；普通课件只传 `{ deck, mount? }` 即可。core 内部**不导入** `ShowcaseApp` 或任何具体 `decks/*`，初始 i18n 消息树也只有框架 `app` 与运行时注册的 `decks`（不含展示站 `showcase`）。


## 核心内容与图形组件契约速览

- **`CodeDiff`**：`lines: string | DiffLine[]`。直接传代码字符串时按 `replace(/\r\n/g, '\n').split('\n')` 拆行，每行归一化为 `{ content }`（默认 `context`，字符串模式不推断增删类型；要表达增删行请传 `{ type: 'added' | 'removed' | 'context', content }[]`）。空字符串 `''` 固定归一化为 `[]`（0 行）。数组元素容错接受字符串并转为 `{ content: item }`。传非字符串/非数组（如 `42`）或非法元素会抛出带 `[SlideCraft] CodeDiff lines` 诊断信息的 `TypeError`（`content` SSR 烟测报 `slide-render-failed`）。`DiffLine`、`DiffLineType` 已从 `@slidecraft/core` 导出。蓝图下代码正文 22px，caption 18px、versions 16px（两者在蓝图 typography 例外内）。

  ```vue
  <CodeDiff lines="const a = 1\nconst b = 2" language="ts" caption="a.ts" />
  <CodeDiff :lines="[{ type: 'added', content: 'const b = 2' }]" language="ts" caption="a.ts" />
  ```

- **`Card` / `Callout` `tone`**：合法值与 TS 类型不变（`Card`: `'default' | 'accent' | 'warning' | 'success'`；`Callout`: `'accent' | 'warning' | 'success'`），组件 props 增加 Vue `validator`，非法运行时值触发 Vue prop 校验警告；颜色约定蓝用 `'accent'`、绿用 `'success'`。
- **`CycleDiagram`**：建议 3–5 步。`<3` 降级横向布局并写 `data-cycle-degraded="linear"`（DEV 警告保留）；`>5` 仍只渲染前 5 节点，但根节点写 `data-cycle-truncated="true"` 和 `data-item-count="<实际数>"`，并在 figure 内渲染**生产构建可见**的本地化提示 `.cycle-diagram__truncation`（内置字典 `app.cycleDiagram.truncated` 已同步 `zh-CN`/`ja`/`en`）。
- **`SequenceDiagram`**：布局由纯模块 `sequenceLayout.ts` 统一产出。`messageGap` 默认 76，最小有效值 56（小于 56 收敛并 DEV 警告）；游标起点 `y = 128`，普通槽位 `slot = effectiveGap`，自调用槽位 `max(effectiveGap, 72)`；普通标签基线 `y - 11`、自调用标签基线 `y + 22`（自调用紧跟普通消息时行盒净距 ≥16px）；总高 `164 + Σ slot`（无有效消息 164）。`from`/`to` 不匹配参与者 `id` 的消息被过滤且不占高度，根节点写 `data-sequence-dropped-messages="<丢弃条数>"` 并 DEV 警告。参与者标题 22px、副标题 14px。
- **`TabPanel` 受控页签**：新增 `activeId?: string`（支持 `v-model:active-id`）与可选 `tabGroupKey?: string`。未传 `activeId` 时保持原默认激活逻辑；传入无效 `activeId`（不在 `items` 中）时忽略并保留当前激活项。组键规范为 `<slideId>:<tabGroupKey>`（未传 `tabGroupKey` 时用 `DeckSlide` 子树内独立分配的 `'0'`、`'1'`… 序号，跨窗口确定一致）。
- **`StepReveal` 受控与 store 步进**：沿用并明确 `activeStep?: number`（支持 `v-model:active-step`）受控语义——外部 `activeStep` 变化优先跟随且不循环 emit；点击/键盘步进同步本地、`update:activeStep` 事件与按 `slideId` 键控的交互 store。`prefers-reduced-motion: reduce` 下仍全展开并隐藏步进控件（显式/同步数值保留在 store，恢复非 RM 时生效）。在 `DeckSlide` 外无 provider 时自动回退纯本地状态。
- **`ImageFigure` 预览同步**：本地点击打开、按钮/背景/Esc 关闭逻辑不变；在 `DeckSlide` 内接入交互 store 后由演讲者预览指令驱动对应 `slideId` + `src` 的实例打开或关闭。观众端本地按 `Esc` 关闭只影响本端，直到演讲者下一次改变预览序号 `previewSeq` 才再次应用。
- **双屏演讲者交互同步（W8）**：`state` 消息在原有 `slideIndex`、`locale` 基础上新增可选 `steps`（`slideId -> number`）、`activeTabs`（`<slideId>:<tabGroupKey>` -> activeId）、`preview`（`{ slideId, src } | null`）与顶层 `previewSeq`（单调递增非负整数），hash 格式仍为 `#/n`。方向保持演讲者 → 观众单向权威；`steps`/`activeTabs` 按值比较去重下发，`preview` 只在 `previewSeq` 变化且携带 `preview` 字段时应用（因此观众本地 Esc 不会被周期重发重开，`null` 关闭也带新序号可靠触发）。协议向后兼容只带旧字段的发送方（解析后新字段为 `undefined`，不覆盖本地状态）；未知字段继续剥离，新字段类型非法整帧返回 `null`。
- **交互 store 位置与隔离**：内部响应式 store 在 `App.vue` 创建并 `provide`，普通窗口、观众窗口、演讲者视图 `PresenterView`（含当前页与下一页两个 `DeckSlide`）共享同一棵组件树注入，同时 `usePresenterSession` 直接引用该 store 组装/解析 `state`。按 `slideId` 键控保证当前页步进不写下一页 key；`DeckSlide` 为每个子树提供独立的 `TabPanel` 自动组序号分配器。`BroadcastChannel` 发送前拷贝为普通对象快照，深 watch 仅在本端为 `presenter` 角色时推送 `state`；观众只消费不回发，避免回声循环。
- **多屏验收分层**：自动化 Playwright 测试覆盖 Window Management / 跨屏全屏参数 mock 下的授权调用顺序、同步、权限/全屏失败回退、刷新重连与缩短计时心跳失联恢复，结论统一为“多屏逻辑与同步仿真通过”；真实 Window Management 权限弹窗、跨屏全屏落屏与 OS 扩展模式仍须按上游 `docs/deployment.md` 实机人工验收并填写验收记录表（`hardware-verified`）。
- **`ArchitectureDiagram`**：新增 `wrap?: boolean`（默认 `true`）。按 `node.width`（默认 190）估算文字宽度做 `<tspan>` 折行（拉丁词优先、CJK 按字），`title`/`description` 各最多 2 行，超出末行加 `…` 并在根节点写 `data-node-text-truncated="<逗号分隔 node ids>"`（无截断省略属性）。**不自动改默认节点高度**（带图标 112、无图标 86 不变）；多行基线统一协调避免行内叠字，文字块高度大于可用区域时 DEV 提示调大 `node.height` 或 `node.width`。加宽文字空间改 `node.width`，顶层 `width` 只是 viewBox 宽度。组件三个内置 SVG 的 `<text>` 均显式 `letter-spacing: 0`，避免继承标题字距造成标签虚宽。
- **蓝图 typography 预设**：`engineeringBlueprintTypographyProfile`（QA 侧）已覆盖官方组件的元信息与 SVG 标签例外（37 项）；正文/代码正文保持 ≥20px（CodeBlock/CodeDiff 代码 22px）。core 所有显式 `font-weight` 收敛到 `400/600/700/800`。

## 目录结构与导入路径

- `src/core/`：`define.ts`（`defineDeck`/`defineSlide`/`SlideInput`）、`Slide.vue`、`SlideViewport.vue`、`locales.ts`（`locales` 与 `Locale` 定义处，`core/types.ts` 转发 `Locale`）以及导航、演讲者会话与测量模块。
- `src/i18n/`：只含框架 i18n 引擎与 `app` 字典（`index.ts`）及纯函数工具（`messageUtils.ts`），不再有 `showcase.ts`；展示站字典在仓库 `app/src/showcase/messages.ts`，由展示站入口用 `registerMessages('showcase', ...)` 注册。
- `src/components/`：布局与内容 SFC（props 用内联 `defineProps`/`withDefaults` 或带 `PropType` 的 runtime 声明，类型不单独生成 `XxxProps` 导出），共享字段类型在 `src/components/types.ts`（`StepItem`、`SemanticTone`）；纯布局/折行模块 `content/sequenceLayout.ts`、`content/architectureText.ts` 不依赖 Vue/DOM，可被 Node `.mjs` 单测直接 import（SFC 中以显式 `.ts` 后缀值导入）。
- 对外消费入口统一使用 `@slidecraft/core`、`@slidecraft/core/vite` 和 `@slidecraft/core/styles/...`；`src/core/define` 等内部源码路径不属于公共导入路径，请勿深引。

## 包边界规则

- `packages/core/src/**` 不得 import 具体课件（`decks/*`）、`app/` 源码、`ShowcaseApp`、`packages/qa` 或 Playwright。
- `vue` 声明在 `peerDependencies`（`^3.5.13`），`@lucide/vue` 声明在 `dependencies`。
- 在 `packages/core` 运行 `npm run typecheck`（`vue-tsc --noEmit -p tsconfig.json`）检查包内全部 `.ts` 与 `.vue` 源码；运行 `npm run build`（或根 `npm run build:packages`）生成 `dist`。`npm pack` 会通过 `prepack` 自动执行 `build`。
