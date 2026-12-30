# 项目架构

## 总体结构

SlideCraft 是无后端的前端单页应用。课件由 Vue 组件组成，框架负责画布缩放、翻页、演示工具、多语言和单文件构建。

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

| 路径 | 职责 |
| --- | --- |
| `app/src/main.ts` | 开发组装层：选择 `demoDeck`／`blueprintDeck`（`?deck=blueprint`）或 `showcase` 分支，调用 `createSlideCraftApp({ deck })` |
| `app/src/index.ts` | 当前公共 API 汇总导出（供后续抽取 `packages/core` 入口复用） |
| `app/src/createSlideCraftApp.ts` | 加载 `global.css` 与可选主题样式；`showcase` 模式挂载 `ShowcaseApp`，其余模式先调用 `registerDeckMessages(deck)` 再挂载只传 `deck` 的 `App.vue`；不接受 `messageRoot` |
| `app/src/App.vue` | 组合演示外壳、课件、导航、弹层和快捷键；只接收 `deck: DeckDefinition` prop，不导入具体课件 |
| `app/src/showcase/` | 组件目录、真实示例、搜索、API 与 Pages 展示界面 |
| `app/src/core/types.ts` | 定义 `Locale`、`MessageValue`、`LocaleMessages`、`SlideContent`、`SlideDefinition`、`DeckDefinition`、`DeckTheme`、`SlideDensity` |
| `app/src/core/define.ts` | `defineSlide()`、`defineDeck()` 泛型辅助函数（保留 `content` 字面类型推导） |
| `app/src/core/useDeck.ts` | 当前页状态、边界约束、Hash 和文档标题（标题由调用方传入的 getter 提供） |
| `app/src/core/useReducedMotion.ts` | 响应式跟踪 `prefers-reduced-motion`，供动效组件降级使用 |
| `app/src/core/SlideViewport.vue` | 1920 × 1080 画布测量、缩放与居中；接收 `theme` 并在 `.slide-canvas` 上输出 `data-theme` 和 `data-slidecraft-canvas` |
| `app/src/runtime/DeckSlide.vue` | 统一页面包装器，props 为 `{ deck, slide }`；`provide` 当前 `deckId`、`slideId`、`defaultLocale`，渲染页面组件并输出 `data-slide-id`，不增加额外 DOM 包裹层 |
| `app/src/runtime/slideContext.ts` | `DeckSlide` 与 `useSlideI18n` 共享的 `InjectionKey` 与上下文类型 |
| `app/src/runtime/useSlideI18n.ts` | 页面内取词 API，返回 `{ t, tm }`，路径相对当前页 `content`，按当前语言 → `defaultLocale` 回退 |
| `app/src/core/presenter.ts` | 多屏能力检测、全屏目标、演讲者会话和同步消息类型 |
| `app/src/core/PresenterView.vue` | 当前页、下一页（均经 `DeckSlide`）、讲师备注、计时和演讲者控制；无 `messageRoot` |
| `app/src/core/AudienceView.vue` | 副屏只读幻灯片（经 `DeckSlide`）、兼容模式操作条与普通全屏控制；接收 `deck`、`slide` |
| `app/src/core/Slide.vue` | 标准页面结构、`density` 解析和内容溢出检测 |
| `app/src/components/` | 可复用布局、内容组件和语言选择器（语言选项带 `data-locale`） |
| `app/src/decks/demo/` | 默认示例课件：`index.ts`、`messages.ts` 与 `slides/<id>/{Slide.vue,index.ts}` |
| `app/src/decks/blueprint/` | 工程蓝图可选主题示例课件（同样按页聚合，保留 `theme: 'engineering-blueprint'`，通过 `?deck=blueprint` 预览） |
| `app/src/i18n/index.ts` | 仅含框架字典（`app`、`showcase`）与 `decks` 注册根；响应式消息容器、`registerDeckMessages`、`useDeckContent`、`useI18n` 和持久化 |
| `app/scripts/content-check.mjs` | `check:content` 可复用核心模块（Vite `ssrLoadModule` 加载入口＋纯数据校验） |
| `app/scripts/check-content.mjs` | `check:content` CLI（`--entry` 参数与非零退出码） |
| `app/tests/content-check.test.mjs` | 基于 `node:test` 的内容检查与回退自动化测试 |
| `app/src/styles/global.css` | 默认主题变量、基础样式和语言排版差异 |
| `app/src/styles/themes/engineering-blueprint.css` | 可选“工程蓝图”主题变量与组件样式覆盖，仅匹配 `[data-theme='engineering-blueprint']` 作用域 |
| `app/vite.config.ts` | 相对路径和资源内嵌的单文件构建 |
| `app/attachment-limits.ts` | 将 `?attachment` 文件转换为 Data URL，并校验单文件与总体积 |

## 课件数据与渲染

`DeckDefinition` 包含 `id`、`theme?`、`defaultLocale?`、`locales?`、`messages` 和 `slides`。`theme` 类型为 `DeckTheme`（`'default' | 'engineering-blueprint'`，省略即 `'default'`），只控制视觉表现。每个 `SlideDefinition` 只维护一份：

- `id`：在当前课件内唯一、非空、不含 `.`。
- `component`：实际渲染的 Vue 组件（`defineSlide` 中从 `./Slide.vue` 导入）。
- `content`：`LocaleMessages<SlideContent>`，每个已提供语言的对象都包含 `title`、`section`，可选 `duration`、`notes` 及页面自定义结构化字段。

旧的 `DeckDefinition.title/subtitle` 顶层字段和 `SlideDefinition.title/section/duration/notes` 平铺字段已移除，不作为第二份数据源；课件标题在 `messages`，页面元数据在各语言的 `content` 中。

课件选择发生在组装层 `app/src/main.ts`：默认传 `demoDeck`，URL 带 `?deck=blueprint` 时传 `blueprintDeck` 给 `createSlideCraftApp({ deck })`。`createSlideCraftApp()` 在挂载前调用 `registerDeckMessages(deck)`，把每个语言下的 `deck.messages[locale]` 展开注册到 `decks.<deck.id>` 根，把各页 `slide.content[locale]` 注册到 `decks.<deck.id>.slides.<slide.id>`。消息容器是 Vue `reactive` 对象，注册后读取自动获得响应式跟踪。演讲者弹窗通过 `buildPresenterUrl()` 基于当前 `location.href` 构造，因此保留 `?deck=blueprint` 查询参数。

`App.vue` 将 `deck` 传给 `useDeck`、普通画布、`PresenterView` 和 `AudienceView`，并把 `deck.theme` 传入三条渲染路径的 `SlideViewport`。三条路径内部都使用同一个 `<DeckSlide :deck :slide />` 渲染页面：

```vue
<SlideViewport :theme="deck.theme">
  <DeckSlide :deck="deck" :slide="currentSlide" />
</SlideViewport>
```

`DeckSlide` 通过 `provide` 提供当前页上下文（使用 getter 属性，页面 prop 变化时也能读到最新值），因此同一屏幕同时挂载“当前页”和“下一页”两个预览时各自拥有独立的 `slideId` 上下文，互不串词。`DeckSlide` 不渲染额外包裹元素，页面 `<article class="slide">` 仍直接位于 `.slide-canvas` 内，主题 CSS 作用域与布局保持不变。

外壳元数据（底部导航章节／时长、总览标题、备注、演讲者标题／章节／备注、浏览器标题）统一通过 `i18n/index.ts` 的 `useDeckContent(deck)` 读取，回退顺序为当前 `locale` → `deck.defaultLocale ?? 'zh-CN'`。页面正文通过 `useSlideI18n()` 的 `{ t, tm }` 取词（路径相对本页 `content`），回退顺序相同，不写死 `'zh-CN'`；在 `DeckSlide` 外调用 `useSlideI18n()` 会抛出明确错误。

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

`SlideViewport` 把 `theme` Prop 输出到 `.slide-canvas` 的 `data-theme` 属性上，并向下提供 CSS 变量继承环境。可选主题样式（`styles/themes/engineering-blueprint.css`）的所有规则都以 `.slide-canvas[data-theme='engineering-blueprint']` 为前缀，优先级高于各组件的 scoped 样式，因此不会污染默认主题，也能覆盖组件内写死的少量色值。

`Slide` 的 `density` Prop 通过 `resolvedDensity` 输出为 `<article data-density="...">`。`auto` 模式在挂载、更新和 `ResizeObserver` 触发时测量 `.slide__content` 直接子元素的自然高度之和与可用高度（扣除上下 padding）：比值不超过 `0.78` 解析为 `low`，否则为 `regular`。蓝图样式对 `low` 仅设置 `justify-content: center`、对 `regular`/`full` 设置 `justify-content: flex-start`，不改变内容盒高度或 padding，因此测量函数对结果幂等，不会出现密度来回翻转造成的递归更新。默认主题不使用 `data-density` 控制布局，仍由原 `contentAlign` 决定。

## 导航状态

`useDeck` 将当前页保存为响应式索引，并提供 `goTo`、`next`、`previous`、`progress` 等状态和方法。

- Hash 格式为 `#/<从 1 开始的页码>`。
- 无效或越界页码会被限制在有效范围内；无法识别的 Hash 从第一页开始。
- 翻页使用 `history.replaceState` 更新 Hash。
- 监听 `hashchange`，支持外部修改 Hash 后同步页面。
- 浏览器标题由两位页码、当前页标题和课件标题组成，语言切换后会更新。

键盘、按钮、总览和触屏手势都复用同一组导航方法。图片预览等原生 `dialog` 打开时，页面级快捷键会让位于弹层交互。

## 演讲者模式与多屏同步

`App.vue` 通过 `getScreenDetails` 和 `BroadcastChannel` 做能力检测；不支持这些能力的浏览器不显示演讲者入口，普通演示行为不变。

在 Chrome／Edge 中点击“演讲者”后，框架按以下顺序初始化：

1. 请求多屏窗口管理权限，并选择当前屏幕作为演讲者屏幕、另一块屏幕作为观众屏幕。
2. 当前窗口切换为 `AudienceView`，通过 `requestFullscreen({ screen })` 在观众屏幕全屏。
3. 利用同一次用户激活，在原演讲者屏幕打开带独立 `session` 参数的 `PresenterView`。
4. 两个窗口通过会话专属的 `BroadcastChannel` 握手，之后以演讲者窗口的当前页和语言为准同步观众窗口。

自动路径不要调换第 2、3 步。Window Management 规范允许“指定屏幕全屏后紧接着打开另一屏弹窗”共享一次用户激活；提前调用 `window.open()` 可能消耗激活，导致后续全屏请求失败。

每次启动都以 `getScreenDetails()` 的实际结果为准：授权成功后直接继续自动布局，不再根据点击前的 Permissions API 状态强制要求二次点击。这样即使浏览器未及时刷新权限状态，也不会重复进入“授权后重试”的循环；权限请求或自动跨屏全屏失败时仍使用兼容模式回退。

演讲者视图提供当前页、下一页、讲师备注、本地当前时间、总用时、按页累计的讲述时间、语言切换和翻页控制。三个时间复用同一个秒级更新源；当前时间通过 `Date.toLocaleTimeString` 按当前界面语言格式化。页面切换时将当前页实际经过的毫秒数累加到以幻灯片 `id` 为键的记录中，返回该页后继续计时。当前只同步页码与语言，不同步页面组件内部的逐步显现、图片预览等局部交互状态。

权限或自动跨屏全屏失败时，`startManualPresenter` 会清理本次未完成的会话，创建新 `session` 并尝试兼容双窗口模式：

1. 当前窗口仍切换为 `AudienceView`，但不请求跨屏全屏。
2. 打开不指定屏幕坐标的演讲者弹窗，并通过同样的 `BroadcastChannel` 协议握手。
3. `presenterManual` 控制 `AudienceView` 显示兼容模式操作条；用户手动移动窗口后调用普通 `requestFullscreen()`，进入全屏后操作条隐藏。

兼容模式仍依赖弹窗和 `BroadcastChannel`，只移除 Window Management 权限与自动跨屏定位要求。浏览器完全没有这些能力时，仍按能力检测结果隐藏入口或回退普通演示。

没有可用副屏、演讲者窗口被拦截或握手超时时，框架会关闭本次创建的窗口、退出全屏、清理通道并用 `window.alert` 提示，然后回到普通演示。未检测到副屏时，提示会要求检查系统是否使用“扩展”而非“复制／镜像”模式。退出演讲者模式，或在观众窗口处于全屏时按 `Esc`，也会执行会话清理。

## 多语言状态

`i18n/index.ts` 中的模块级 `ref` 在所有组件间共享当前语言。语言变化会：

1. 更新 `<html lang>`。
2. 尝试写入 `localStorage` 的 `slidecraft-locale`。
3. 触发使用翻译函数的组件重新渲染。
4. 通过 `App.vue` 中的监听器更新浏览器标题。

回退规则分两层：框架界面 `app.*` 与展示站 `showcase.*` 字符串缺失时回退到 `'zh-CN'`；课件正文（`useSlideI18n`）和课件元数据（`useDeckContent`）回退到当前课件的 `defaultLocale`（默认 `'zh-CN'`），而不是写死中文。本地存储不可用不会阻止语言切换。详见[多语言](internationalization.md)。

## 单文件构建

`vite.config.ts` 使用 `vite-plugin-singlefile`，并设置：

- `base: './'`：生成相对资源路径。
- `assetsInlineLimit: 100_000_000`：内嵌构建资源。
- `cssCodeSplit: false`：合并 CSS。
- `inlineDynamicImports: true`：内联动态导入。

构建结果写入 `app/dist/index.html`。该交付方式要求课件资源在构建时导入，不能依赖运行时读取本地文件。详见[构建与交付](deployment.md)。
