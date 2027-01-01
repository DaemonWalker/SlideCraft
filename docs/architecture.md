# 项目架构

## 总体结构

SlideCraft 是无后端的前端单页应用，仓库通过根 `package.json` 的 npm workspaces（`app`、`packages/*`、`decks/*`）统一管理依赖与 `package-lock.json`。运行时、组件、主题和 i18n 引擎属于 `@slidecraft/core`（`packages/core`，源码在 `src/`，自 `0.2.0` 起预构建为 ESM `dist/index.js` + `dist/style.css` + 分层 `.d.ts`，Node 构建辅助单独编译到 `dist/vite.js`）；Node 侧官方 QA CLI 属于独立的 `@slidecraft/qa`（`packages/qa`，`tsc` 预编译到 `dist/**/*.js` + `.d.ts`）；具体课件位于 `decks/*` 或独立外部目录；`app/` 只保留开发组装入口和组件展示站。根 `scripts/build-packages.mjs` 按输入内容 hash 增量确保两包 `dist` 新鲜，根命令与包测试的 `pre*` 钩子及 CI 均使用它。

依赖方向严格单向：

```text
decks/*、templates/slides、外部课件、app/src/showcase
  └─ 浏览器代码只 import @slidecraft/core 公共入口（或 package.json exports 声明的公开样式子路径）、vue 与 @lucide/vue
     （构建配置中的 Node 构建辅助才用 @slidecraft/core/vite 与 @slidecraft/qa/module-graph）

app/src（开发组装层）
  ├─ app/src/main.ts 普通模式：按 ?deck=blueprint 相对导入 demoDeck / blueprintDeck -> createSlideCraftApp({ deck })
  ├─ app/src/main.ts showcase 模式：动态 import('./showcase/ShowcaseApp.vue') 与 './showcase/messages'
  │    -> registerMessages('showcase', showcaseMessages) -> createSlideCraftApp({ rootComponent: ShowcaseApp })
  └─ 展示站源码链接指向 packages/core/src/components/...；蓝图预览引用真实 decks/blueprint

@slidecraft/qa（Node-only，dependencies 含 playwright-core 与 sharp，bin: slidecraft-qa）
  ├─ 内容与快照加载（content / snapshot / verify-snapshot）：Vite createServer + ssrLoadModule 加载解析后 deck（临时 server finally 关闭，不进浏览器 bundle）
  ├─ 浏览器检查（visual[reduced-motion/typography/probes] / smoke / offline / probes）：chromium.launch 驱动本机 Edge，只通过 http:// / file:// URL 操作课件
  ├─ 图像拼图（sheets）：sharp 直接拼接已有 visual 单页 PNG 与 SVG 标签图层到 .slidecraft-qa/sheets/，有缓存图时不启动浏览器
  ├─ 公共子路径：`.`（QA API）、`./content`（content 检查 API）、`./module-graph`（moduleGraphGuard）与 `./package.json`
  └─ 直接由 app/vite.config.ts 导入 moduleGraphGuard；仓库已无 app/scripts/ 兼容包装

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
      ├─ useDeck（配 deckNavigation.ts 纯函数）：当前页、进度、Hash 与浏览器标题
      ├─ useDeckContent(deck) / useI18n()：外壳元数据与框架 app.* 文案、共享语言状态
      ├─ src/core/ 内部 composables：useToast / useOverlayDialog / useFullscreen / useDeckShortcuts / useSwipeNavigation / usePresenterSession
      └─ 普通外壳或自定义 rootComponent 外壳：SlideViewport + DeckSlide（PresenterView / AudienceView 内部亦用 DeckSlide）
          └─ DeckSlide 渲染 slide.component 并提供上下文 ──> 页面 Vue SFC 用 useSlideI18n() 取词
```

## 模块职责

| 路径／模块组 | 职责 |
| --- | --- |
| 根 `package.json` / `package-lock.json` | private npm workspaces 根与统一依赖锁定 |
| `packages/core/package.json` / `scripts/build.mjs` / `dist/` | `@slidecraft/core` 清单（`exports` 指向 `dist` 的 `types`+`default`、公开样式子路径、`./package.json`，`files` 仅 `dist` 与文档/CHANGELOG）、预构建脚本（Vite lib + plugin-vue 打 ESM 与 `style.css`，`dist/index.js` 带浏览器守卫动态副作用 `import('./style.css')`（Node SSR 不执行、消费方 Vite 构建内联/预加载）；`vue-tsc` 产声明并改写后缀；`tsc` 单独产 `dist/vite.js`）。`src/index.ts` 为源码汇总出口，`src/vite.ts` 为构建辅助源码出口 |
| `packages/core/src/createSlideCraftApp.ts` / `App.vue` | 加载全局与蓝图样式、注册课件字典并挂载外壳；`rootComponent` 可覆盖根组件供展示站使用。`App.vue` 只接收 `deck` prop，脚本仅做组装与模板绑定，逻辑拆到 `src/core/` 的内部 composables（未从 `src/index.ts` 导出）：`useToast.ts`、`useOverlayDialog.ts`、`useFullscreen.ts`（`setAudienceExitHandler` 钩子解耦全屏退出与观众会话）、`useDeckShortcuts.ts`（纯映射 `deckShortcuts.ts`）、`useSwipeNavigation.ts`（纯判定 `swipe.ts`）、`usePresenterSession.ts`（会话状态机，纯存活/重连判定在 `presenterSessionMachine.ts`）、`src/runtime/slideInteraction.ts`（按 `slideId` 键控的响应式交互 store、context key 与观众端纯 reducer，由 `App.vue` 创建并 `provide`） |
| `packages/core/src/core/types.ts` / `define.ts` | 课件、页面、语言与 `theme`/`density` 类型，及 `defineSlide` / `defineDeck` 辅助函数 |
| `packages/core/src/core/useDeck.ts` / `deckNavigation.ts` / `SlideViewport.vue` / `Slide.vue` | 页码与 Hash 状态（`deckNavigation.ts` 纯函数负责 clamp/hash/进度）、1920×1080 缩放居中；`Slide.vue` 是视觉排版容器（`data-density`/溢出检测，测量纯逻辑在 `slideMeasurement.ts`），不渲染 `deck.slides[i]` 也不提供页面 i18n 上下文 |
| `packages/core/src/runtime/` | `DeckSlide.vue` 渲染 `deck.slides[i]`（`<component :is="slide.component">`）并提供当前页上下文，配合 `useSlideI18n.ts` 页面内取词；自定义 `rootComponent` 外壳渲染课件页必须用 `DeckSlide`，不能拿 `Slide` 或裸 `<component>` 替代后直接调 `useSlideI18n` |
| `packages/core/src/i18n/` | 框架内置字典 `app.*`、运行时 `decks` 注册根、通用 `registerMessages(namespace, ...)` 命名空间注册、`useI18n` / `useDeckContent` 与回退（展示站 `showcase` 字典在 `app/src/showcase/messages.ts`） |
| `packages/core/src/core/presenter.ts` / `presenterProtocol.ts` / `presenterSessionMachine.ts` / `presenterTimer.ts` / `PresenterView.vue` / `AudienceView.vue` | 多屏检测与 URL/channel 构造、消息校验与 query 参数清理、纯会话存活状态机与常量、纯计时函数（`formatDuration` / 按 `slide.id` 累计、时钟回拨差值钳 0、小时位 `HH:MM:SS` 否则 `MM:SS`），以及演讲者视图（当前页/下一页/备注/计时）与观众视图 |
| `packages/core/src/components/` | 布局、内容组件与 `LanguagePicker`，经 `components/index.ts` 和根入口导出；`LanguagePicker` 展开时处理并拦截未消费普通按键冒泡 |
| `packages/core/src/styles/` | `global.css` 默认主题变量与基础样式、`styles/themes/engineering-blueprint.css` 可选主题作用域样式（均通过公开样式子路径导出） |
| `decks/demo/` / `decks/blueprint/` | 默认示例与工程蓝图示例课件（`messages.ts` + `slides/<id>/{Slide.vue,index.ts}`） |
| `templates/slides/` | 7 个可复制页面模板与同名内容示例，纳入 `app` 类型检查与编译渲染测试 |
| `examples/external-minimal/` / `examples/external-blueprint/` | 独立于根 workspaces 的外部课件；前者验证最小消费，后者验证蓝图 QA 基线/快照与 `file:` 升级 |
| `app/src/main.ts` / `app/src/showcase/` | 开发组装层选择课件或动态挂载展示站。展示站全部模块在 `src/showcase/` 内：`ShowcaseApp.vue`（组装外壳+模板）、`ComponentExample.vue`（唯一外层 `<Slide>` + 30 个内联 `v-else-if` 分支，`componentId: CatalogId`）、`catalog.ts`（`CatalogId` 30 字面量联合、`componentCatalog`）、`exampleFixtures.ts`（`supportedComponentIds` 的 `satisfies Record<CatalogId, true>` 与 fixture/代码样例）、`messages.ts`（三语展示站字典）、`composables/`（`useShowcaseRoute`、`useCopyFeedback`、`useExampleFlowPreview`）与 `assets/` |
| `packages/qa/src/` → `dist/`（`tsconfig.build.json` + `scripts/postbuild.mjs`） | Node-only QA 预编译产物由包 `exports`（`./dist/index.js`、`./dist/content-entry.js`、`./dist/module-graph.js`）与薄 `bin/slidecraft-qa.mjs`（`../dist/cli.js`）暴露，`files` 分发 `dist`/`bin`/`templates`/`docs`/README/CHANGELOG。源码（全部相对 import 带 `.ts` 后缀，`tsc` 改写为 `.js`，postbuild 同步改写 `.d.ts`）：`commands/`（7 个子命令 `content`/`offline`/`probes`/`sheets`/`smoke`/`snapshot`/`visual`）、`content-check/`（`constants.ts`/`types.ts`/`static.ts`/`rules.ts`/`server.ts`/`format.ts`/`check.ts`）与 `probes/`（`config.ts`/`measure.ts`/`baseline.ts`/`baseline-io.ts`/`evaluate.ts`）。顶层 `content-check.ts` 与 `probes.ts` 是保持原公共导出集合不变的薄 facade；`page-visitor.ts`（页面遍历 context 会话骨架、导航失败恢复协调、离线 route guard、懒截图缓存，不 import `commands/*`、不碰 server/TCP）、`page-signals.ts`（页面异常/console/溢出警告收集与原子游标 `drain`）、`navigation-recovery.ts`、`content-cli.ts`（deprecated `runContentCli`）、`errors.ts`（`QaPeerMissingError`）与 `lifecycle.ts`/`server.ts`/`browser.ts`/`module-graph.ts` 等基础设施协作 |
| `packages/qa/fixtures/` / `templates/AGENTS.md` | `zh-only` 与 `partial-en` 测试夹具；11 条独立课件 AI 协作规则模板 |
| `packages/qa/src/module-graph.ts` / `content-entry.ts` / `resolve-peer.ts` | `moduleGraphGuard` / `findForbiddenModules`（公开子路径 `@slidecraft/qa/module-graph` → `dist/module-graph.js`）与 content 检查公开导出（`@slidecraft/qa/content` → `dist/content-entry.js`，含 `checkDeckContent` 与 `@deprecated` 的 `runContentCli`）；`resolve-peer.ts` 集中承担消费方优先的 ESM peer 解析（唯一 `createRequire` 使用点）；`app/scripts/` 已整体删除，无兼容包装 |
| `app/vite.config.ts` | `base: './'`、`dedupe: ['vue', '@lucide/vue']`、单文件内嵌插件链与直接从 `@slidecraft/qa/module-graph` 导入的 `moduleGraphGuard()` |
| `app/tests/` / `packages/qa/tests/` | 内容/AST 包边界/真实模块图/模板测试；QA `*-unit.test.mjs` 纯单测（进 `test:unit`）与其余浏览器、串行进程生命周期、联网干净安装测试 |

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

`Slide` 的 `density` Prop 通过 `resolvedDensity` 输出为 `<article data-density="...">`。纯判定在 `core/slideMeasurement.ts`（`resolveAutoDensity`），DOM 测量在 `Slide.vue`，挂载、更新和 `ResizeObserver` 触发时重算：

- 非 `auto` 直接返回指定值；`contentAlign === 'start'` 短路为 `regular`（DOM 侧也不再做测量）。
- 可用高度为 `.slide__content` 的 `clientHeight` 减去上下 padding；非有限值或 `<= 0` 返回 `regular`；无子元素时返回 `low`。
- 内容总高度为子元素自然高度之和再加上 `rowGap * max(0, 子元素数 - 1)`（`rowGap` 计入总高度）。`HTMLElement` 子元素取 `offsetHeight`；非 `HTMLElement`（如 SVG 图形元素）优先取不受 CSS scale 影响的 `getBBox().height`，失败时回退 `getBoundingClientRect().height / scale`（scale 从画布宽高比求得，异常时兜底 1）。
- 内容总高度 `<= availableHeight * 0.78` 解析为 `low`，否则为 `regular`。

蓝图样式对 `low` 仅设置 `justify-content: center`、对 `regular`/`full` 设置 `justify-content: flex-start`，不改变内容盒高度或 padding，因此测量结果幂等，不会来回翻转。默认主题不使用 `data-density` 控制布局，仍由 `contentAlign` 决定。

## 导航、快捷键与触屏

`useDeck` 将当前页保存为响应式索引，并提供 `goTo`、`next`、`previous`、`progress` 等状态和方法；边界纯函数集中在 `core/deckNavigation.ts`。

- Hash 格式为 `#/<从 1 开始的页码>`；有效数字页码限制在 `[0, count-1]`，非有限索引（含 `goTo(NaN)`）落到第 0 页，无法识别的 Hash 从第 0 页开始。空 `slides`（`count <= 0`）时索引恒为 `0`、进度 `computeProgress` 为 `0`，不产生 `NaN`。
- 翻页和语言切换使用 `history.replaceState` 更新 Hash（只传 `#/n`，浏览器保留当前 query），并更新浏览器标题（两位页码、当前页标题、课件标题）。
- 监听 `hashchange` 时通过 `canSyncFromHash` 区分角色：`normal`／`presenter` 正常从 Hash 同步页码并回写规范 Hash；`audience` 不允许外部 Hash 改页，只调用 `updateLocation()` 用 `replaceState` 把地址栏拉回当前演讲者页 Hash。观众页码与语言只由 presenter `state` 消息更新；QA 在普通模式下仍可通过 Hash 导航。
- 快捷键由 `useDeckShortcuts` 在 `document` **冒泡阶段**注册 `keydown`（无 capture），纯映射在 `deckShortcuts.ts`：
  - 带 `Ctrl`／`Meta`／`Alt` 的按键一律忽略（不拦截浏览器 `Ctrl+F`、`Ctrl+O`、`Alt+方向键`；`Shift+/` 产生的 `?` 不带这三个修饰键，正常打开帮助）。
  - 语言下拉展开期间（`.language-picker__trigger[aria-expanded="true"]`）返回 `null` 不执行课件动作；`LanguagePicker` 自身在展开时对未消费的无修饰键普通按键调用 `stopPropagation()`，避免冒泡到 document。
  - `INPUT`/`TEXTAREA`/`SELECT`、可编辑元素、按钮内 `Space`、弹层打开期间均按上下文让位；`role === 'audience'` 不响应页面快捷键；`role === 'presenter'` 只响应翻页键（`ArrowLeft`/`ArrowRight`/`PageUp`/`PageDown`/`Space`/`Home`/`End`）。弹层打开时除备注弹层再按 `N` 关闭外不触发其他页面动作，弹层 Esc 关闭交给原生 `<dialog>`。
- 触屏手势由 `useSwipeNavigation` + 纯函数 `swipe.ts` 处理：`App.vue` 在 `<main class="deck-stage">` 上注册**被动** `touchstart`/`touchend`/`touchcancel`。按触点 `identifier` 追踪单指起点；`touchstart` 时触点不为 1、`touchend` 后仍有剩余触点或 identifier 不匹配、以及任何 `touchcancel` 都清空手势不翻页。结束位移满足 `|deltaX| > 60` 且 `|deltaX| > |deltaY| * 1.3` 时左滑 `next()`、右滑 `previous()`；`smoke` 用 CDP `Input.dispatchTouchEvent` 验证。`ImageFigure` 关闭预览时焦点归还触发按钮，亦由 `smoke` 断言。

## 演讲者模式与多屏同步

`canUsePresenter()` 检测 `getScreenDetails` 和 `BroadcastChannel`；不支持这些能力的浏览器不显示演讲者入口，普通演示行为不变。`App.vue` 只把状态与回调传给 `usePresenterSession` composable，并用 `setAudienceExitHandler` 把观众全屏退出事件接到 `endAudienceSession`（全屏状态与跨屏会话解耦）。

在 Chrome／Edge 中点击“演讲者”后，框架按以下顺序初始化：

1. 请求多屏窗口管理权限，选择当前屏幕作为演讲者屏幕、另一块屏幕作为观众屏幕。
2. 生成新 `sessionId`，观众主窗口切到 `role = 'audience'` 并建立 `slidecraft-presenter:<sessionId>` channel，通过 `requestFullscreen({ screen })` 在观众屏幕全屏。
3. 利用同一次用户激活，在原演讲者屏幕打开弹窗。URL 由 `buildPresenterUrl` 从当前 `location.href` 构造：保留 `deck` 等查询参数，写入 `presenter=1&session=<id>`，并带初始页 `#/n` Hash。
4. 弹窗加载时 `usePresenterSession` 从 URL 解析出 `sessionId`，初始角色即为 `presenter`；`onMounted` 建立同一 channel，主动发送 `presenter-ready` 与当前 `state`，观众收到后回发 `audience-ready` 与 `state`，完成握手。之后把演讲者 `state` 同步到观众窗口（`state` 由页码、语言、交互 store 深 watch 或会话交互变化驱动；观众不回写页码或交互状态给演讲者）。

**自动路径不要调换第 2、3 步。**Window Management 规范允许“指定屏幕全屏后紧接着打开另一屏弹窗”共享一次用户激活；提前调用 `window.open()` 可能消耗激活，导致后续全屏请求失败。授权成功后直接继续自动布局，不根据点击前缓存的 Permissions API 状态强制二次点击。

演讲者视图提供当前页、下一页、讲师备注、本地当前时间、总用时和按页累计讲述时间。计时纯函数在 `core/presenterTimer.ts`：`advanceSlideTimer` / `currentSlideElapsed` 按幻灯片 `id` 累计毫秒数（`Math.max(0, now - startedAt)` 钳制时钟回拨），`formatDuration` 对非有限值按 0 处理，小时数大于 0 输出 `HH:MM:SS`，否则 `MM:SS`。**交互状态同步（W8）**：`state` 在 `{ type: 'state', slideIndex, locale }` 上扩展可选字段 `steps?: Record<string, number>`（`slideId -> 非负整数已显现步数`）、`activeTabs?: Record<string, string>`（`<slideId>:<tabGroupKey>` -> `activeId`）、`preview?: { slideId: string, src: string } | null` 与 `previewSeq?: number`（非负整数单调序号）。`parsePresenterMessage` 显式校验并重建这些字段（`steps`/`activeTabs` 拷贝为新普通对象，`preview` 重建为 `{ slideId, src }` 剥离内部多余键），任一字段存在但类型非法整帧返回 `null`，顶层未知字段继续剥离；不带新字段的旧消息解析后新字段为 `undefined`。hash 仍为 `#/n`（`deckNavigation.ts` 与 QA 深链接契约不变）。

交互 store（`slideInteraction.ts` 的 `createSlideInteractionStore`）由 `App.vue` 创建并通过 `slideInteractionKey` `provide`——普通视图、观众 `AudienceView` 与演讲者 `PresenterView` 都在 `App.vue` 模板树下，因此 `PresenterView` 内当前页与下一页两个 `DeckSlide` 以及观众视图拿到的是同一个 store 引用（`usePresenterSession` 也通过 `deps.interactionStore` 直接引用同一 store）。store 内含 `steps`（按 `slideId` 键控，避免当前页步进污染下一页预览）、`activeTabs`（按 `<slideId>:<tabGroupKey>` 键控，`<tabGroupKey>` 为显式 prop 或 `DeckSlide` 子树内从 `'0'` 递增的自动序号，跨窗口渲染顺序确定一致）、`preview`、`previewSeq` 与内部 `previewRevision`（每次预览开关或远端应用预览自增，保证同值新序号也触发组件 watch）。`StepReveal`/`TabPanel`/`ImageFigure` 均 `inject(key, null)` 并在无 provider 时回退纯本地行为（保证 SSR 烟测与孤立挂载正常）；在 provider 下写本地变更进 store 并读 store 更新，均有值相等守卫防循环 emit。

- **presenter 发送**：`postState()` 把 `{ ...store.steps }`、`{ ...store.activeTabs }`、`store.preview`（拷贝或 `null`）与 `store.previewSeq` 作为普通可结构化克隆对象快照随 `state` 发出；`watch([currentIndex, locale])` 与 store 深 watch 只在 `role === 'presenter'` 时触发 `postState()`。周期 `heartbeat` 仍只承载 `{ type: 'heartbeat' }`（不携带交互字段也不回发），中途加入/刷新通过握手 `presenter-ready`/`audience-ready` 立即互发完整 `state` 补齐最新步进、页签与预览。
- **audience 应用与回声/防抖抑制**：audience 收到 `state` 后照旧 `goTo`/`setLocale`，并用纯函数 `reduceAudienceInteractionState(tracker, message)` 计算增量补丁：未变化的 `steps`/`activeTabs` 键不进补丁（观众本地刚点改且演讲者未改的项不会被重发冲掉）；`preview` 只在 `previewSeq` 数字变化且消息带 `preview` 字段时进入补丁（`hasPreview: true`），应用进 store 时 `previewRevision` 自增驱动 `ImageFigure` 匹配 `slideId`+`src` 打开或关闭。观众本地 Esc 关闭预览只关本地 dialog（不触碰会话 tracker 的 `lastPreviewSeq`），因此后续同 `previewSeq` 心跳/state 重放不会重开；演讲者改变 `previewSeq`（开新图、`null` 关闭、重开）才再次生效。观众自身从不广播 `state` 或 store 变化，天然无回声循环；`BroadcastChannel` 发送全部使用展开后的普通对象快照，避免 reactive proxy 触发 `DataCloneError`。
- **RM 与键盘链路**：`StepReveal` 在 `prefers-reduced-motion: reduce` 下保持全展开（`isComplete` 真、控件隐藏），显式/同步数值仍保存在 store，非 RM 时生效；普通模式下键盘方向键由 `StepReveal` 捕获阶段消费步进（`stopPropagation`），完成后放行冒泡给 `useDeckShortcuts` 翻页，点击与键盘步进共用同一 store 写入链路。

权限或自动跨屏全屏失败时，`startManualPresenter` 清理未完成会话并创建新 `session` 进入兼容双窗口模式：当前窗口仍为 `AudienceView` 但不请求跨屏全屏，另开不指定屏幕坐标的演讲者弹窗；`presenterManual` 控制 `AudienceView` 显示兼容模式操作条，用户手动移动窗口后调用普通 `requestFullscreen()`，进入全屏后操作条隐藏。

### 会话 URL、心跳与失联处理

默认常量集中在 `core/presenterSessionMachine.ts`，纯函数判定不直接操作 DOM：

- **存活参数**：初始握手超时 `PRESENTER_HANDSHAKE_TIMEOUT_MS = 8000`（8s）；presenter → audience 心跳每 1.5s，audience → presenter 心跳每 2s，双方存活轮询每 1s。计时默认值经 `resolvePresenterSessionTiming()` 汇总在 `DEFAULT_PRESENTER_SESSION_TIMING`（常量导出值不变）；`usePresenterSession` 支持内部 `deps.timing` 参数或浏览器测试钩子 `window.__SLIDECRAFT_PRESENTER_TIMING__` 覆盖部分字段（只接受正有限数字覆盖），供编排层仿真测试在 1 秒内验证超时失联与恢复，默认行为零变化。收到 `heartbeat` 只更新本端 `lastSeen`，不回复消息（无心跳风暴）。协议消息类型为 `presenter-ready`、`audience-ready`、`state`、`heartbeat`、`exit`，经 `parsePresenterMessage` 严格校验。
- **观众判 presenter 失联**：每次轮询先读 `presenterWindow.closed === true`（读取异常按未关闭处理）。一旦确认弹窗关闭，立即在观众本端执行清理（`role` 回 `normal`、关闭本端 channel、退出全屏），不再向已关闭窗口发消息。若已连接过（`hasConnectedOnce`）但超过 9s（`PRESENTER_LIVENESS_GRACE_MS = 9000`）未收到任何 presenter 消息且弹窗未被确认关闭，也只在观众本端恢复普通演示、退出全屏并关闭本端 channel：**不发送 `exit`，不强行 `close()` 残留弹窗**（`closePopup` 仅对 `popup-closed` 原因开启）。
- **presenter 判 audience 失联**：presenter 的 1s 轮询发现已连接状态下超过 8s（`AUDIENCE_LIVENESS_GRACE_MS = 8000`）未收到任何 audience 消息（`state`/`heartbeat`/`audience-ready`），只把 `audienceConnected` 置为 `false`（连接指示灯熄灭），不关闭 presenter 窗口，可继续单机演讲；之后若再收到观众消息会恢复连接状态。

### 刷新与主动退出语义

框架**没有注册 `beforeunload` 广播 `exit`**，刷新页面本身不触发对端退出消息。`closePresenterSession()` 只清理本端计时器、channel 与内部连接状态；URL 参数清理由 `stripUrlSessionParams()`（`history.replaceState` + `stripPresenterQueryParams`）单独完成，只删除 `presenter` 和 `session`，保留 `deck` 等其他 query 与 `#/n` hash。

- **刷新 presenter 弹窗**：URL 中 `presenter=1&session=<id>` 仍在，刷新后重新以 `presenter` 角色挂载，用同一 `sessionId` 重建 channel，发送 `presenter-ready` 和 `state`，并与观众交换 `state`/`audience-ready` 重新握手同步。观众一直保持 `role = 'audience'` 和原有全屏状态，不弹启动失败 alert。
- **刷新观众主窗口**：观众 URL 本身不含 `presenter`/`session`，刷新后回到 `normal` 普通演示并重新加载初始 Hash。若原 presenter 弹窗未被一起关闭，它仍按 URL 保持 presenter，但在超过 8s 收不到观众心跳后仅把连接指示灯熄灭，继续单机运行（直到用户主动关闭它或收到新消息）。
- **主动终结路径**：
  - 演讲者点击“退出”（`closePresenterWindow(true)`）：先向 channel `post({ type: 'exit' })`，`role` 置为 `'normal'`，`history.replaceState` 清除 `presenter`/`session`，关闭本端会话并调用 `window.close()`。即使浏览器拦截 `window.close()`，页面 URL 已无 presenter 参数，刷新后也以普通角色打开。
  - 观众主动退出（兼容操作条退出按钮 `endAudienceSession()`、或全屏时按 `Esc`/界面按钮退出全屏触发 `audienceExitHandler`）：`teardownAudience({ notifyPeer: true, closePopup: true })` 先将本端 `role` 恢复为 `'normal'`，再发送 `exit`、尝试关闭演讲者弹窗、关闭 channel 并调用 `exitFullscreen()`。`role` 在退出全屏前已改好，随后 `fullscreenchange` 即使再次触发退出回调，也会被 `teardownAudience` 开头的 `role !== 'audience'` 守卫直接忽略，不会重复发送 `exit`。
  - 对端收到 `exit`：观众收到 `exit` 时本端清理、尝试关闭弹窗并退出全屏（不再回发 `exit`）；presenter 收到 `exit` 时调用 `closePresenterWindow(false)`（不再发 `exit`，先清 URL 参数再 `window.close()`）。
  - 启动回滚（无副屏、兼容回退也失败、弹窗被拦截、8s 初始握手超时 `rollbackPresenter`）或 presenter 挂载建连 channel 抛错：清理本端会话/弹窗/全屏并 `stripUrlSessionParams()`，回滚路径用 `window.alert` 提示对应失败原因（未检测到副屏提示检查“扩展”模式）后回到 `normal`；挂载建连失败路径在清理后同样尝试 `window.close()`。
- **直接关闭窗口（非按钮）**：用户直接点窗口 X 关闭 presenter 弹窗时不会先发 `exit`，观众端通过下一次 1s 轮询发现 `presenterWindow.closed === true` 后按上述弹窗关闭路径在本端恢复 `normal` 并退出全屏。`onUnmounted`（组件真正卸载时）才会关闭本端 channel、计时器和持有的弹窗引用，不作为页面刷新广播机制。

## 多语言状态

`packages/core/src/i18n/index.ts` 中的模块级 `ref` 在组件间共享当前语言。切换语言会更新 `<html lang>`、尝试写入 `localStorage` 的 `slidecraft-locale`、触发翻译组件重新渲染并更新浏览器标题。框架内置 `app.*` 与通过 `registerMessages` 注册的命名空间（如展示站 `showcase.*`）回退到 `'zh-CN'`；课件正文与元数据回退到课件 `defaultLocale`。存储不可用不会阻止当次切换；详见[多语言](internationalization.md)。

## QA 读取的运行时最小 DOM 契约

`@slidecraft/qa` 不依赖任何运行时 Bridge 或注入式全局钩子，只读取 core 公开输出并模拟真实用户输入：

- 画布：`[data-slidecraft-canvas]`；页组件根上的 `data-slide-id` 由 `DeckSlide` 属性透传输出。
- 课件元数据：`.app-shell` 上的 `data-locales`（`deck.locales ?? [deck.defaultLocale]`，逗号分隔）、`data-default-locale`、`data-deck-id`（当前 `deck.id`）、`data-slide-count`；`.slide-counter[data-testid="slide-counter"]` 辅助确认目标页已渲染。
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
