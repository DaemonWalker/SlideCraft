# 项目架构

## 总体结构

SlideCraft 是无后端的前端单页应用，仓库通过根 `package.json` 的 npm workspaces（`app`、`packages/*`、`decks/*`）统一管理依赖与 `package-lock.json`。运行时、组件、主题和 i18n 引擎属于 `@slidecraft/core`（`packages/core`，源码导出 `.ts` 与 `.vue`）；Node 侧官方 QA CLI 属于独立的 `@slidecraft/qa`（`packages/qa`）；具体课件位于 `decks/*` 或独立外部目录；`app/` 只保留开发组装入口和组件展示站。

依赖方向严格单向：

```text
decks/demo、decks/blueprint、templates/slides、外部课件、app/src/showcase
  └─ 只 import @slidecraft/core（公共入口）与 vue（构建辅助用 @slidecraft/core/vite）

app/src/main.ts（开发组装层）
  ├─ 普通模式：按 ?deck=blueprint 选择 demoDeck / blueprintDeck -> createSlideCraftApp({ deck })
  └─ showcase 模式：动态 import('./showcase/ShowcaseApp.vue') -> createSlideCraftApp({ rootComponent: ShowcaseApp })

@slidecraft/qa（Node-only，dependencies 含 playwright-core 与 sharp，bin: slidecraft-qa）
  ├─ 内容与快照加载（content / snapshot / verify-snapshot）：Vite createServer + ssrLoadModule 加载解析后 deck（临时 server finally 关闭，不进浏览器 bundle）
  ├─ 浏览器检查（visual[reduced-motion/typography/probes] / smoke / offline / probes）：chromium.launch 驱动本机 Edge，只通过 http:// / file:// URL 操作课件
  ├─ 图像拼图（sheets）：sharp 直接拼接已有 visual 单页 PNG 与 SVG 标签图层到 .slidecraft-qa/sheets/，有缓存图时不启动浏览器
  └─ moduleGraphGuard（@slidecraft/qa/module-graph）：仅被 vite.config.ts 在 Node 构建期引用

@slidecraft/core ──X──> 不 import 任何 decks/*、app/、ShowcaseApp、packages/qa、@slidecraft/qa 或 Playwright
生产 dist/index.html ──X──> 模块图与 HTML 特征字符串双重禁止 QA / Playwright / slidecraft.qa.config
```

QA 与运行时的边界不依赖脆弱的“Tree Shaking 兜底”：QA 代码在浏览器产物模块图中直接不存在（`moduleGraphGuard` 在 `generateBundle` 读取 `this.getModuleIds()` 和 chunk `modules` 硬失败拦截），课件入口也不引用 `slidecraft.qa.config.ts`；core 仅输出少量静态 `data-*`/`data-action` 属性作为公开 DOM 契约。

```text
DeckDefinition（id / theme? / defaultLocale? / locales? / messages / slides）
  └─ SlideDefinition[] ──> 每页 { id, component, content: LocaleMessages<SlideContent> }

createSlideCraftApp({ deck })
  ├─ registerDeckMessages(deck)：写入响应式字典 decks.<deck.id>
  └─ App.vue（仅接收 deck prop，不导入任何 decks/*）
      ├─ useDeck：当前页、进度、Hash 与浏览器标题
      ├─ useDeckContent(deck)：课件标题、页面标题／章节／时长／备注（defaultLocale 回退）
      ├─ useI18n()：框架界面 app.* 文案与共享语言状态
      └─ SlideViewport + DeckSlide（普通／演讲者当前页与下一页／观众视图共用）
          └─ 页面 Vue SFC ──> useSlideI18n()（t / tm 相对本页 content 取词）
```

## 模块职责

| 路径／模块组 | 职责 |
| --- | --- |
| 根 `package.json` / `package-lock.json` | private npm workspaces 根与统一依赖锁定 |
| `packages/core/package.json` / `src/index.ts` / `src/vite.ts` | `@slidecraft/core` 清单、公共 API 唯一汇总出口、`attachmentLimits` 构建辅助导出 |
| `packages/core/src/createSlideCraftApp.ts` / `App.vue` | 加载全局与蓝图样式、注册课件字典并挂载外壳；`rootComponent` 可覆盖根组件供展示站使用；`App.vue` 只接收 `deck` prop |
| `packages/core/src/core/types.ts` / `define.ts` | 课件、页面、语言与 `theme`/`density` 类型，及 `defineSlide` / `defineDeck` 辅助函数 |
| `packages/core/src/core/useDeck.ts` / `SlideViewport.vue` / `Slide.vue` | 页码与 Hash 状态、1920×1080 缩放居中、标准页面结构与 `density`/溢出检测 |
| `packages/core/src/runtime/` | `DeckSlide` 统一页面包装器与上下文提供，以及 `useSlideI18n` 页面内取词 |
| `packages/core/src/i18n/` | 框架字典（`app`、`showcase`）、运行时 `decks` 注册根、`useI18n` / `useDeckContent` 与回退 |
| `packages/core/src/core/presenter.ts` / `PresenterView.vue` / `AudienceView.vue` | 多屏检测与会话协议、演讲者视图（当前页/下一页/备注/计时）与观众视图 |
| `packages/core/src/components/` | 布局、内容组件与 `LanguagePicker`，经 `components/index.ts` 和根入口导出 |
| `packages/core/src/styles/` | `global.css` 默认主题变量与基础样式、`engineering-blueprint.css` 可选主题作用域样式 |
| `decks/demo/` / `decks/blueprint/` | 默认示例与工程蓝图示例课件（`messages.ts` + `slides/<id>/{Slide.vue,index.ts}`） |
| `templates/slides/` | 7 个可复制页面模板与同名内容示例，纳入 `app` 类型检查与编译渲染测试 |
| `examples/external-minimal/` / `examples/external-blueprint/` | 独立于根 workspaces 的外部课件；前者验证最小消费，后者验证蓝图 QA 基线/快照与 `file:` 升级 |
| `app/src/main.ts` / `app/src/showcase/` | 开发组装层选择课件或动态挂载展示站；展示站组件目录、示例与自用资源 |
| `packages/qa/src/`（`commands/`、`lifecycle.ts`、`server.ts`、`browser.ts`、`reporter.ts`、`settle.ts`、`metrics.ts`、`typography.ts`、`probes.ts`、`snapshot.ts`、`config.ts`、`module-graph.ts`） | Node-only QA 各子命令、会话与资源清理、Edge/Vite 启动、报告与稳定等待、测量/字阶/快照和构建模块图守卫；文件级契约见 [`packages/qa/README.md`](../packages/qa/README.md) |
| `packages/qa/fixtures/` / `templates/AGENTS.md` | `zh-only` 与 `partial-en` 测试夹具；11 条独立课件 AI 协作规则模板 |
| `app/scripts/` | `content-check.mjs`、`check-content.mjs`、`module-graph-guard.ts` 等指向 `@slidecraft/qa` 的兼容包装 |
| `app/vite.config.ts` | `base: './'`、Vue 单实例 dedupe、单文件内嵌插件链与 `moduleGraphGuard()` |
| `app/tests/` / `packages/qa/tests/` | 内容/边界/模块图/模板测试，以及 QA 正负向、进程与干净安装测试 |

core 迁移记录固定在 [`packages/core/MIGRATION.md`](../packages/core/MIGRATION.md)。

## 课件数据与渲染

`DeckDefinition` 包含 `id`、`theme?`、`defaultLocale?`、`locales?`、`messages` 和 `slides`。`theme` 类型为 `DeckTheme`（`'default' | 'engineering-blueprint'`，省略即 `'default'`），只控制视觉表现。每个 `SlideDefinition` 只维护一份：

- `id`：在当前课件内唯一、非空、不含 `.`。
- `component`：实际渲染的 Vue 组件（`defineSlide` 中从 `./Slide.vue` 导入）。
- `content`：`LocaleMessages<SlideContent>`，每个已提供语言的对象都包含 `title`、`section`，可选 `duration`、`notes` 及页面自定义结构化字段。

旧的 `DeckDefinition.title/subtitle` 顶层字段和 `SlideDefinition.title/section/duration/notes` 平铺字段已移除，不作为第二份数据源；课件标题在 `messages`，页面元数据在各语言的 `content` 中。

课件选择发生在开发组装层 `app/src/main.ts`：默认传 `demoDeck`，URL 带 `?deck=blueprint` 时传 `blueprintDeck` 给 `createSlideCraftApp({ deck })`。`createSlideCraftApp()` 在挂载前调用 `registerDeckMessages(deck)`，把 `deck.messages[locale]` 展开注册到 `decks.<deck.id>` 根，把各页 `slide.content[locale]` 注册到 `decks.<deck.id>.slides.<slide.id>`。消息容器是 Vue `reactive` 对象，注册后读取自动获得响应式跟踪。演讲者弹窗通过 `buildPresenterUrl()` 基于当前 `location.href` 构造，因此保留 `?deck=blueprint` 查询参数。

`App.vue` 将 `deck` 传给 `useDeck`、普通画布、`PresenterView` 和 `AudienceView`，并把 `deck.theme` 传入三条渲染路径的 `SlideViewport`。三条路径内部都使用同一个 `<DeckSlide :deck :slide />` 渲染页面：

```vue
<SlideViewport :theme="deck.theme">
  <DeckSlide :deck="deck" :slide="currentSlide" />
</SlideViewport>
```

`DeckSlide` 通过 `provide` 提供当前页上下文（使用 getter 属性，页面 prop 变化时也能读到最新值），因此同一屏幕同时挂载“当前页”和“下一页”两个预览时各自拥有独立的 `slideId` 上下文，互不串词。`DeckSlide` 不渲染额外包裹元素，页面 `<article class="slide">` 仍直接位于 `.slide-canvas` 内，主题 CSS 作用域与布局保持不变。

外壳元数据由 `useDeckContent(deck)` 读取，页面正文由 `useSlideI18n()` 的 `{ t, tm }` 读取，回退顺序均为当前 `locale` → `deck.defaultLocale`（默认 `'zh-CN'`）；在 `DeckSlide` 外调用 `useSlideI18n()` 会抛出明确错误。完整规则见[多语言](internationalization.md)。

## 固定画布与缩放

所有页面按 1920 × 1080 的逻辑尺寸设计。`SlideViewport` 使用 `ResizeObserver` 和窗口 `resize` 事件测量可用空间：

```ts
scale = Math.max(0.01, Math.min(
  1,
  availableWidth / 1920,
  availableHeight / 1080,
))
```

外层 `slide-frame` 使用缩放后的实际宽高参与布局，内层 `slide-canvas` 保持 1920 × 1080，并通过 `transform: scale(...)` 从左上角缩放。这样可以同时满足：

- 小窗口完整等比缩小，不改变页面内部布局。
- 大窗口最多显示为 1:1，并居中留空。
- 可用空间已扣除工具栏、导航和舞台内边距。
- 全屏时隐藏工具栏、导航和进度条，并移除舞台内边距。

`Slide` 会比较内容的滚动尺寸和可见尺寸。检测到溢出时设置 `data-overflow` 并显示轮廓；开发环境还会输出 `[SlideCraft]` 警告。

## 可选主题作用域与密度计算

`SlideViewport` 把 `theme` Prop 输出到 `.slide-canvas` 的 `data-theme` 属性上。可选主题样式 `packages/core/src/styles/themes/engineering-blueprint.css` 的所有规则都以 `.slide-canvas[data-theme='engineering-blueprint']` 为前缀，优先级高于各组件 scoped 样式，因此不会污染默认主题，也能覆盖组件内写死的少量色值。

`Slide` 的 `density` Prop 通过 `resolvedDensity` 输出为 `<article data-density="...">`。`auto` 模式在挂载、更新和 `ResizeObserver` 触发时测量 `.slide__content` 直接子元素的自然高度之和与可用高度（扣除上下 padding）：比值不超过 `0.78` 解析为 `low`，否则为 `regular`。蓝图样式对 `low` 仅设置 `justify-content: center`、对 `regular`/`full` 设置 `justify-content: flex-start`，不改变内容盒高度或 padding，因此测量函数对结果幂等，不会出现密度来回翻转的递归更新。默认主题不使用 `data-density` 控制布局，仍由 `contentAlign` 决定。

## 导航状态

`useDeck` 将当前页保存为响应式索引，并提供 `goTo`、`next`、`previous`、`progress` 等状态和方法。

- Hash 格式为 `#/<从 1 开始的页码>`；无效或越界页码会被限制在有效范围内，无法识别的 Hash 从第一页开始。
- 翻页使用 `history.replaceState` 更新 Hash，同时监听 `hashchange` 支持外部修改 Hash 后同步。
- 浏览器标题由两位页码、当前页标题和课件标题组成，语言切换后会更新。

键盘、按钮、总览和触屏手势都复用同一组导航方法。`App.vue` 在 `<main class="deck-stage">` 上注册被动 `touchstart`/`touchend`：单指滑动满足 `|deltaX| > 60` 且 `|deltaX| > |deltaY| * 1.3` 时触发 `next()`/`previous()`；`smoke` 用 CDP `Input.dispatchTouchEvent` 做正反向验证。原生 `dialog` 打开时页面级快捷键让位于弹层；`ImageFigure` 关闭预览时焦点归还触发按钮，由 `smoke` 断言。

## 演讲者模式与多屏同步

`App.vue` 通过 `getScreenDetails` 和 `BroadcastChannel` 做能力检测；不支持这些能力的浏览器不显示演讲者入口，普通演示行为不变。

在 Chrome／Edge 中点击“演讲者”后，框架按以下顺序初始化：

1. 请求多屏窗口管理权限，并选择当前屏幕作为演讲者屏幕、另一块屏幕作为观众屏幕。
2. 当前窗口切换为 `AudienceView`，通过 `requestFullscreen({ screen })` 在观众屏幕全屏。
3. 利用同一次用户激活，在原演讲者屏幕打开带独立 `session` 参数的 `PresenterView`。
4. 两个窗口通过会话专属的 `BroadcastChannel` 握手，之后以演讲者窗口的当前页和语言为准同步观众窗口。

**自动路径不要调换第 2、3 步。**Window Management 规范允许“指定屏幕全屏后紧接着打开另一屏弹窗”共享一次用户激活；提前调用 `window.open()` 可能消耗激活，导致后续全屏请求失败。授权成功后直接继续自动布局，不根据点击前缓存的 Permissions API 状态强制二次点击。

演讲者视图提供当前页、下一页、讲师备注、本地当前时间、总用时和按页累计讲述时间。页面切换时按幻灯片 `id` 累计毫秒数，返回该页后继续计时。当前只同步页码与语言，不同步页面组件内部的逐步显现、图片预览等局部状态。

权限或自动跨屏全屏失败时，`startManualPresenter` 清理未完成会话并创建新 `session` 进入兼容双窗口模式：当前窗口仍为 `AudienceView` 但不请求跨屏全屏，另开不指定屏幕坐标的演讲者弹窗；`presenterManual` 控制 `AudienceView` 显示兼容模式操作条，用户手动移动窗口后调用普通 `requestFullscreen()`，进入全屏后操作条隐藏。

没有可用副屏、弹窗被拦截或握手超时时，框架关闭本次创建的窗口、退出全屏、清理通道并用 `window.alert` 提示（未检测到副屏时提示检查“扩展”而非“复制／镜像”模式），再回到普通演示。退出演讲者模式或在观众窗口全屏时按 `Esc` 也会清理会话。

## 多语言状态

`packages/core/src/i18n/index.ts` 中的模块级 `ref` 在组件间共享当前语言。切换语言会更新 `<html lang>`、尝试写入 `localStorage` 的 `slidecraft-locale`、触发翻译组件重新渲染并更新浏览器标题。框架 `app.*` / `showcase.*` 回退到 `'zh-CN'`；课件正文与元数据回退到课件 `defaultLocale`。存储不可用不会阻止当次切换；详见[多语言](internationalization.md)。

## QA 读取的运行时最小 DOM 契约

`@slidecraft/qa` 不依赖任何运行时 Bridge 或注入式全局钩子，只读取 core 公开输出并模拟真实用户输入：

- 画布：`[data-slidecraft-canvas]`；页组件根上的 `data-slide-id` 由 `DeckSlide` 属性透传输出。
- 课件元数据：`.app-shell` 上的 `data-locales`（`deck.locales ?? [deck.defaultLocale]`，逗号分隔）、`data-default-locale`、`data-slide-count`；`.slide-counter[data-testid="slide-counter"]` 辅助确认目标页已渲染。
- 外壳按钮：`button[data-action="overview|notes|fullscreen|help|previous|next"]`（与语言无关）。
- 语言：`<html lang>`、`localStorage` 的 `slidecraft-locale` 与 `LanguagePicker` 的 `role="combobox"`、`aria-expanded`、`aria-activedescendant`、选项 `data-locale`。巡检优先在干净 `Context` 预置语言并核对 `<html lang>`，不一致时回退真实 `LanguagePicker` UI 点击。
- 视觉拍摄只注入运行时 `<style>` 覆盖外壳行布局与画布 `transform`，不修改 core 全局样式文件。

## 单文件构建

`app/vite.config.ts` 使用 `vite-plugin-singlefile`，并设置：

- `base: './'`：生成相对资源路径。
- `resolve.dedupe: ['vue', '@lucide/vue']`：仓库 workspace 内部保证单一 Vue 与图标包解析（外部独立 `file:` 课件只 dedupe `'vue'`）。
- `assetsInlineLimit: 100_000_000`、`cssCodeSplit: false`、`inlineDynamicImports: true`：内嵌构建资源并合并产物。
- 插件链 `[attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()]`：处理 `?attachment`、编译 core 与课件源码、内嵌单文件，并在 `generateBundle` 拒绝 QA／Playwright／QA 配置和普通构建下的 `src/showcase/` 模块，同时检查 HTML 特征字符串。

构建结果写入 `app/dist/index.html`。该交付方式要求课件资源在构建时导入，不能依赖运行时读取本地文件。详见[构建与交付](deployment.md)。
