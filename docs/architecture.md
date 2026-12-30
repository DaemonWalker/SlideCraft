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

| 路径 | 职责 |
| --- | --- |
| `package.json`（根） | private npm workspaces 根（`app`、`packages/*`、`decks/*`）与便捷脚本；根 `package-lock.json` 统一锁定依赖版本 |
| `packages/core/package.json` | `@slidecraft/core`（0.1.0）清单：`peerDependencies.vue`，`dependencies["@lucide/vue"]`，exports 映射 |
| `packages/core/src/index.ts` | core 公共 API 汇总出口（课件、模板、展示站唯一入口） |
| `packages/core/src/vite.ts` | 子路径 `@slidecraft/core/vite` 导出：`attachmentLimits` 与 `AttachmentLimitsOptions`（Node/Vite 构建辅助） |
| `packages/core/src/createSlideCraftApp.ts` | 加载 `global.css` 与 `engineering-blueprint.css`；传 `rootComponent` 时挂载自定义根组件，否则校验并 `registerDeckMessages(deck)` 后挂载 `App.vue`；不含 showcase 静态 import |
| `packages/core/src/App.vue` | 组合演示外壳、导航、弹层和快捷键；只接收 `deck: DeckDefinition` prop；外壳输出 `data-locales`、`data-default-locale`、`data-slide-count` 与按钮 `data-action` |
| `packages/core/src/core/types.ts` | 定义 `Locale`、`MessageValue`、`LocaleMessages`、`SlideContent`、`SlideDefinition`、`DeckDefinition`、`DeckTheme`、`SlideDensity` |
| `packages/core/src/core/define.ts` | `defineSlide()`、`defineDeck()` 泛型辅助函数（保留 `content` 字面类型推导） |
| `packages/core/src/core/useDeck.ts` | 当前页状态、边界约束、Hash 和文档标题（标题由调用方传入 getter） |
| `packages/core/src/core/useReducedMotion.ts` | 响应式跟踪 `prefers-reduced-motion`，供动效组件降级使用 |
| `packages/core/src/core/SlideViewport.vue` | 1920 × 1080 画布测量、缩放与居中；接收 `theme` 并在 `.slide-canvas` 上输出 `data-theme` 和 `data-slidecraft-canvas` |
| `packages/core/src/runtime/DeckSlide.vue` | 统一页面包装器，props 为 `{ deck, slide }`；`provide` 当前 `deckId`、`slideId`、`defaultLocale`，输出 `data-slide-id` 且不增加额外 DOM 包裹层 |
| `packages/core/src/runtime/slideContext.ts` | `DeckSlide` 与 `useSlideI18n` 共享的 `InjectionKey` 与上下文类型 |
| `packages/core/src/runtime/useSlideI18n.ts` | 页面内取词 API，返回 `{ t, tm }`，路径相对当前页 `content`，按当前语言 → `defaultLocale` 回退 |
| `packages/core/src/core/presenter.ts` | 多屏能力检测、全屏目标、演讲者会话和同步消息类型 |
| `packages/core/src/core/PresenterView.vue` | 当前页、下一页（均经 `DeckSlide`）、讲师备注、计时和演讲者控制 |
| `packages/core/src/core/AudienceView.vue` | 副屏只读幻灯片（经 `DeckSlide`）、兼容模式操作条与普通全屏控制；接收 `deck`、`slide` |
| `packages/core/src/core/Slide.vue` | 标准页面结构、`density` 解析和内容溢出检测 |
| `packages/core/src/components/` | 可复用布局、内容组件和语言选择器 `LanguagePicker.vue`（语言选项带 `data-locale`），经 `components/index.ts` 与根入口导出 |
| `packages/core/src/i18n/index.ts` | 仅含框架字典（`app`、`showcase`）与 `decks` 注册根；响应式消息容器、`registerDeckMessages`、`useDeckContent`、`useI18n` 与 SSR `window`/`document` 守卫 |
| `packages/core/src/i18n/showcase.ts` | 展示站三语言字典（被框架 i18n 容器引用） |
| `packages/core/src/styles/global.css` | 默认主题变量、基础样式和语言排版差异 |
| `packages/core/src/styles/themes/engineering-blueprint.css` | 可选“工程蓝图”主题变量与组件样式覆盖，仅匹配 `[data-theme='engineering-blueprint']` 作用域 |
| `decks/demo/` | 默认示例课件 workspace 包 `slidecraft-deck-demo`：`package.json`、`index.ts`、`messages.ts`、`assets/` 与 `slides/<id>/{Slide.vue,index.ts}`，只从 `@slidecraft/core` 导入框架 |
| `decks/blueprint/` | 工程蓝图可选主题示例课件（`slidecraft-deck-blueprint`，`theme: 'engineering-blueprint'`，同样只从 `@slidecraft/core` 导入） |
| `templates/slides/` | 7 个可复制公共 Vue SFC 模板、同名 `.ts` `defineSlide` 示例及 `index.ts`（`templateExampleDeck`）；纳入 `app/tsconfig.json` 类型检查并由 `templates.test.mjs` 编译渲染 |
| `examples/external-minimal/` | 独立于根 workspaces 的外部最小课件，通过 `file:../../packages/core` 与 `file:../../packages/qa` 真实安装，含全套 `check*` npm scripts、`moduleGraphGuard()`、独立 `AGENTS.md` 与 README |
| `examples/external-blueprint/` | 独立于根 workspaces 的 9 页三语言蓝图外置课件（内容复制自 `decks/blueprint` 并自动核对一致），自带 `package-lock.json`、`slidecraft.qa.config.ts`（启用蓝图 typography profile、probes 与 snapshot）、提交的 `qa-baseline.json` 与 `qa-snapshot.json`、独立 AGENTS/README，用于 `file:` 安装与上游版本升级演练 |
| `packages/core/MIGRATION.md` | `@slidecraft/core` SemVer 约定与破坏性变更迁移记录固定位置（并记录在 `external-blueprint` 实测的升级/回退演练数据） |
| `app/src/main.ts` | 开发组装层：按 `import.meta.env.MODE` 选择展示站（动态导入）或按 `?deck=blueprint` 选择 `demoDeck`／`blueprintDeck` |
| `app/src/showcase/` | 组件目录、真实示例（导入 `@slidecraft/core`）、搜索、API 与 Pages 展示界面，及展示站自用资源 `assets/` |
| `packages/qa/package.json` / `bin/slidecraft-qa.mjs` | `@slidecraft/qa` 清单（`dependencies` 含 `playwright-core` 与 `sharp`、optional peers、exports `./content` / `./module-graph`、`files` 覆盖 `bin`/`src`/`templates`）与可直接 Node 执行的 bin（无需预编译 dist） |
| `packages/qa/src/lifecycle.ts` / `server.ts` / `browser.ts` | 统一会话与 `finally` 资源清理、可重复幂等 `cleanup()`、`SIGINT`/`SIGTERM` 信号处理与超时非零兜底；Vite `createServer`（系统分配端口、`hmr:false`、摘除 Vite 自带 `process.exit` 信号/stdin 钩子）；Edge `msedge` channel / 显式路径启动（关闭 Playwright 自带 `handleSIG*`）与 `--base-url` 可达性探测 |
| `packages/qa/src/reporter.ts` / `settle.ts` / `metrics.ts` | `QaReporter`（error/warning/info、规则 severity 映射、通过/失败/异常均写 `report.json` 与精简终端摘要）；共用 `settlePage()`；逻辑坐标 `toLogicalRect` 与去重 DOM 越界测量 |
| `packages/qa/src/content-check.ts` / `module-graph.ts` | 迁移后的 `checkDeckContent` / `validateDeckDefinition`（经 Vite SSR 加载与校验）；`findForbiddenModules` / `moduleGraphGuard` / `findForbiddenHtmlMarkers` |
| `packages/qa/src/commands/` | `content`、`visual`（含独立 `reduced-motion` pass，及配置开启的 `typography` pass 和 `probes` 比较）、`smoke`（语义断言弹层/语言选择器、图片预览 Escape+按钮+焦点归还、CDP 触屏滑动）、`offline`（`file://` + `offline:true` 零 TCP 监听）、`sheets`（sharp 缩略拼图 + `sheets.json`，默认不随 visual 运行）、`probes`（测量基线比较/显式更新）、`snapshot` / `verify-snapshot`（内容与页序保真） |
| `packages/qa/src/typography.ts` | `collectTypographyFindingsInBrowser`（可见元素直属文本字重/逻辑字号扫描、异常与相同文本去重）与可选 `engineeringBlueprintTypographyProfile`（允许字重 400/600/700/800、minFontSize 20、18px 语义标签/页脚/编号 exceptions） |
| `packages/qa/src/probes.ts` | 声明式探针测量（`toLogicalRect` 同公式逻辑坐标、`spacing` 间距计算）、JSON 基线原子读写与容差比较；只有 `--update-baseline` 写文件且测量失败时拒绝写入 |
| `packages/qa/src/snapshot.ts` | 快照数据结构构建（页 ID 顺序、`content`、`messages`、`__file` 组件标识）、结构化递归 diff 与 `allowChanges` dot-path（`*`/`**` + 前缀段匹配）匹配器 |
| `packages/qa/src/config.ts` | 用 Vite `loadConfigFromFile` 在 Node 侧加载 `slidecraft.qa.config.ts`（`locales`、`rules`、`reducedMotion`/`domOverflow`、`typography`、`probes`/`baselineFile`/`probeTolerancePx`、`snapshot`、`sheets`、`edgePath`、`settleTimeoutMs`） |
| `packages/qa/fixtures/` / `templates/AGENTS.md` | `zh-only`（中文单语＋固定英文＋负向 `?case=` 探针）与 `partial-en`（英文可选字段回退）两个最小课件夹具；§12 11 条独立课件 AI 协作规则模板 |
| `app/scripts/content-check.mjs` | 兼容包装：`export * from '@slidecraft/qa/content'` |
| `app/scripts/check-content.mjs` | 兼容 CLI：委托 `@slidecraft/qa/content` 的 `runContentCli`（保留 `--entry` 可重复与非零退出） |
| `app/scripts/module-graph-guard.ts` | 兼容再导出 `@slidecraft/qa/module-graph` 的 `findForbiddenModules` 与 `moduleGraphGuard` |
| `app/vite.config.ts` | `base: './'`、`resolve.dedupe: ['vue', '@lucide/vue']`（workspace 内部根目录 hoisting 保证）、单文件内嵌和 `moduleGraphGuard()` |
| `app/tests/` | `node:test` 内容检查/回退、包边界与真实构建模块图、模板编译渲染自动化测试 |

## 课件数据与渲染

`DeckDefinition` 包含 `id`、`theme?`、`defaultLocale?`、`locales?`、`messages` 和 `slides`。`theme` 类型为 `DeckTheme`（`'default' | 'engineering-blueprint'`，省略即 `'default'`），只控制视觉表现。每个 `SlideDefinition` 只维护一份：

- `id`：在当前课件内唯一、非空、不含 `.`。
- `component`：实际渲染的 Vue 组件（`defineSlide` 中从 `./Slide.vue` 导入）。
- `content`：`LocaleMessages<SlideContent>`，每个已提供语言的对象都包含 `title`、`section`，可选 `duration`、`notes` 及页面自定义结构化字段。

旧的 `DeckDefinition.title/subtitle` 顶层字段和 `SlideDefinition.title/section/duration/notes` 平铺字段已移除，不作为第二份数据源；课件标题在 `messages`，页面元数据在各语言的 `content` 中。

课件选择发生在开发组装层 `app/src/main.ts`（位于 `@slidecraft/core` 包外）：默认传 `demoDeck`，URL 带 `?deck=blueprint` 时传 `blueprintDeck` 给 `createSlideCraftApp({ deck })`。`createSlideCraftApp()` 在挂载前调用 `registerDeckMessages(deck)`，把每个语言下的 `deck.messages[locale]` 展开注册到 `decks.<deck.id>` 根，把各页 `slide.content[locale]` 注册到 `decks.<deck.id>.slides.<slide.id>`。消息容器是 Vue `reactive` 对象，注册后读取自动获得响应式跟踪。演讲者弹窗通过 `buildPresenterUrl()` 基于当前 `location.href` 构造，因此保留 `?deck=blueprint` 查询参数。

`App.vue` 将 `deck` 传给 `useDeck`、普通画布、`PresenterView` 和 `AudienceView`，并把 `deck.theme` 传入三条渲染路径的 `SlideViewport`。三条路径内部都使用同一个 `<DeckSlide :deck :slide />` 渲染页面：

```vue
<SlideViewport :theme="deck.theme">
  <DeckSlide :deck="deck" :slide="currentSlide" />
</SlideViewport>
```

`DeckSlide` 通过 `provide` 提供当前页上下文（使用 getter 属性，页面 prop 变化时也能读到最新值），因此同一屏幕同时挂载“当前页”和“下一页”两个预览时各自拥有独立的 `slideId` 上下文，互不串词。`DeckSlide` 不渲染额外包裹元素，页面 `<article class="slide">` 仍直接位于 `.slide-canvas` 内，主题 CSS 作用域与布局保持不变。

外壳元数据（底部导航章节／时长、总览标题、备注、演讲者标题／章节／备注、浏览器标题）统一通过 `@slidecraft/core` 内部 `i18n/index.ts` 的 `useDeckContent(deck)` 读取，回退顺序为当前 `locale` → `deck.defaultLocale ?? 'zh-CN'`。页面正文通过 `useSlideI18n()` 的 `{ t, tm }` 取词（路径相对本页 `content`），回退顺序相同，不写死 `'zh-CN'`；在 `DeckSlide` 外调用 `useSlideI18n()` 会抛出明确错误。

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

`SlideViewport` 把 `theme` Prop 输出到 `.slide-canvas` 的 `data-theme` 属性上，并向下提供 CSS 变量继承环境。可选主题样式（`packages/core/src/styles/themes/engineering-blueprint.css`）的所有规则都以 `.slide-canvas[data-theme='engineering-blueprint']` 为前缀，优先级高于各组件的 scoped 样式，因此不会污染默认主题，也能覆盖组件内写死的少量色值。

`Slide` 的 `density` Prop 通过 `resolvedDensity` 输出为 `<article data-density="...">`。`auto` 模式在挂载、更新和 `ResizeObserver` 触发时测量 `.slide__content` 直接子元素的自然高度之和与可用高度（扣除上下 padding）：比值不超过 `0.78` 解析为 `low`，否则为 `regular`。蓝图样式对 `low` 仅设置 `justify-content: center`、对 `regular`/`full` 设置 `justify-content: flex-start`，不改变内容盒高度或 padding，因此测量函数对结果幂等，不会出现密度来回翻转造成的递归更新。默认主题不使用 `data-density` 控制布局，仍由原 `contentAlign` 决定。

## 导航状态

`useDeck` 将当前页保存为响应式索引，并提供 `goTo`、`next`、`previous`、`progress` 等状态和方法。

- Hash 格式为 `#/<从 1 开始的页码>`。
- 无效或越界页码会被限制在有效范围内；无法识别的 Hash 从第一页开始。
- 翻页使用 `history.replaceState` 更新 Hash。
- 监听 `hashchange`，支持外部修改 Hash 后同步页面。
- 浏览器标题由两位页码、当前页标题和课件标题组成，语言切换后会更新。

键盘、按钮、总览和触屏手势都复用同一组导航方法。`App.vue` 在 `<main class="deck-stage">` 上注册被动 `touchstart`/`touchend`：单指滑动满足 `|deltaX| > 60` 且 `|deltaX| > |deltaY| * 1.3` 时触发 `next()`/`previous()`；`smoke` 用独立 `hasTouch` Context 的 CDP `Input.dispatchTouchEvent` 对该处理器做正反向与阈值验证。图片预览等原生 `dialog` 打开时，页面级快捷键会让位于弹层交互；`ImageFigure` 的预览打开后焦点进入原生 `<dialog>`，关闭（Escape/关闭按钮/遮罩）时在 `close` 事件将焦点归还触发按钮，`smoke` 对此做真实语义断言。多屏 Window Management 权限、双屏同步、真实副屏弹窗和用户激活限制仍保留人工验收。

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

`packages/core/src/i18n/index.ts` 中的模块级 `ref` 在所有组件间共享当前语言。语言变化会：

1. 更新 `<html lang>`。
2. 尝试写入 `localStorage` 的 `slidecraft-locale`。
3. 触发使用翻译函数的组件重新渲染。
4. 通过 `App.vue` 中的监听器更新浏览器标题。

回退规则分两层：框架界面 `app.*` 与展示站 `showcase.*` 字符串缺失时回退到 `'zh-CN'`；课件正文（`useSlideI18n`）和课件元数据（`useDeckContent`）回退到当前课件的 `defaultLocale`（默认 `'zh-CN'`），而不是写死中文。本地存储不可用不会阻止语言切换。详见[多语言](internationalization.md)。

## QA 读取的运行时最小 DOM 契约

`@slidecraft/qa` 不依赖任何运行时 Bridge 或注入式全局钩子，只读取 core 公开输出并模拟真实用户输入：

- 画布：`[data-slidecraft-canvas]`；页组件根上的 `data-slide-id` 由 `DeckSlide` 属性透传输出。
- 课件元数据：`.app-shell` 上的 `data-locales`（`deck.locales ?? [deck.defaultLocale]`，逗号分隔）、`data-default-locale`、`data-slide-count`；页码计数器 `.slide-counter[data-testid="slide-counter"]` 辅助确认 Vue 已渲染目标页索引。
- 外壳按钮：`button[data-action="overview|notes|fullscreen|help|previous|next"]`（与语言无关，不依赖随语言变化的按钮文字定位）。
- 语言：`<html lang>`、`localStorage` 的 `slidecraft-locale`（`try/catch` 容错）以及 `LanguagePicker` 的 `role="combobox"` / `aria-expanded` / `aria-activedescendant` 和选项 `data-locale`。巡检优先为每个语言创建干净 `Context` 预置存储语言并校验 `<html lang>`，不一致时回退到真实 `LanguagePicker` UI 点击切换；不添加 QA Bridge。
- 视觉拍摄只注入运行时 `<style>` 覆盖外壳行布局与画布 `transform`，不修改 core 全局样式文件，也不进入源码。

## 单文件构建

`app/vite.config.ts` 使用 `vite-plugin-singlefile`，并设置：

- `base: './'`：生成相对资源路径。
- `resolve.dedupe: ['vue', '@lucide/vue']`：保证源码导出的 core 与消费方共享单一 Vue 运行时实例。
- `assetsInlineLimit: 100_000_000`、`cssCodeSplit: false`、`inlineDynamicImports: true`：内嵌构建资源并合并产物。
- 插件链 `[attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()]`：处理 `?attachment`、编译 core 与课件的 `.vue` 源码、内嵌单文件，并在 `generateBundle` 读取 `this.getModuleIds()` 与 chunk `modules` 拒绝 QA／Playwright／QA 配置和普通构建下的 `src/showcase/` 模块，同时检查 HTML 产物不含 QA Bridge／Playwright 特征字符串。

构建结果写入 `app/dist/index.html`。该交付方式要求课件资源在构建时导入，不能依赖运行时读取本地文件。详见[构建与交付](deployment.md)。
