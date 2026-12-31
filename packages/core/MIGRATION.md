# `@slidecraft/core` 版本升级与迁移说明

本文件记录 `@slidecraft/core` 公共 API 的升级策略与破坏性变更迁移说明，供通过 `file:`、Git 标签或私有 registry 消费框架的独立课件升级时查阅。

## 版本与兼容性约定

- 遵循语义化版本（SemVer）意识管理公共 API：
  - **PATCH（如 0.1.0 → 0.1.1）**：向后兼容的缺陷修复、样式微调、文档与类型内部修正；不应删除或改名已有公共导出、Props、Slots 或 `theme` / `density` 取值。
  - **MINOR（如 0.1.0 → 0.2.0）**：向后兼容的新增组件、可选 Props/Slots 或新导出；新增可选字段默认值不得改变已有课件默认渲染语义。`0.x` 阶段的小版本如确需调整行为，必须在本文件提前列出影响面。
  - **MAJOR（如 1.0.0 → 2.0.0，或 0.x 期间的显著破坏性调整）**：删除/改名公共导出、收紧 Props 类型、改变 `DeckDefinition`/`SlideDefinition` 结构、调整默认主题视觉契约等。
- **不承诺“升级后课件代码完全不用改”**。破坏性变更会优先保留兼容层或给出迁移路径；不能兼容时，在本文件“按版本迁移记录”一节按版本号倒序列出：变更点、受影响 API/组件、报错表现、最小迁移示例与验证要求。
- 框架通过 `@slidecraft/core` 公共入口导出类型，使用 TypeScript 源码导出；升级后 `npm run typecheck` 是发现 Props/类型不兼容的第一道关口，随后必须运行 `check:content`、`build`、`check:visual`、`check:offline` 与 `check:smoke`。

## 标准升级流程（`file:` 本地依赖）

1. 阅读本文件的迁移记录与 [`README.md`](README.md) 的 exports/公共导出契约。
2. 若升级来自本地源码路径或版本号变更，在外部课件目录执行 `npm install`（刷新 `package-lock.json` 与 `file:` 链接），确认 `package.json` 中 `"@slidecraft/core"` / `"@slidecraft/qa"` 指向预期位置。
3. 依次运行：
   ```bash
   npm run typecheck
   npm run check:content
   npm run build
   npm run check:visual
   npm run check:smoke
   npm run check:offline
   ```
4. 若视觉或测量基线（`probes`）因上游样式修复发生预期变化，**先打开截图确认新视觉正确**，再显式运行 `npx slidecraft-qa probes --update-baseline` 更新基线；不要在不看图的情况下机械刷新基线。
5. 检查 `git diff`，确认变更只落在 `package.json`、锁文件、按迁移说明调整的课件代码以及确认过的基线/快照文件。

## 按版本迁移记录

### 当前工作区变更（0.1.x 源码演进）

以下为 `0.1.0` 基线之后合入源码主线的向后兼容增量与行为修正（当前版本号未变，仍按 `0.1.0` 包版本分发源码）。多数改动对正确使用的课件透明，但以下几处依赖旧内部行为的地方需要升级时确认：

**公共导出增量与路径收敛（无删除根导出）**

- 新增公开导出：函数 `registerMessages`、类型 `MessageTree`、`StepItem`、`SemanticTone`。根入口导出符号集合未删（只去掉了一行重复的 `LanguagePicker` 显式导出，`export * from './components'` 仍导出它，`LanguagePicker` 导入不受影响）。组件相关导出类型仍是数据项、事件载荷和字段联合类型，没有 `XxxProps` 接口。
- 深引路径 `src/core/define` 不再额外 re-export `DeckMessages`、`Locale`、`LocaleMessages`、`SlideContent` 这 4 个类型：若外部曾从 `@slidecraft/core/src/core/define`（或相对深路径）导入它们，请改为 `import type { ... } from '@slidecraft/core'`；公共入口这 4 个类型一直正常导出。
- `Locale` 定义移至 `src/core/locales.ts`（`locales = ['zh-CN', 'ja', 'en'] as const` 推导），`src/core/types.ts` 与 `src/i18n/index.ts` 转发导出，从 `@slidecraft/core` 导入 `Locale` 不变。`LocaleMessages<T>` 仍为 `Partial<Record<Locale, T>>`。
- core 初始 i18n 消息树不再内置 `showcase` 命名空间（原 `src/i18n/showcase.ts` 已删除，迁移至仓库 `app/src/showcase/messages.ts`）。core 公共 `t('app.*')` 不受影响；若外部代码曾依赖内置 `t('showcase.*')` 读取展示站文案，需自行导入或提供字典并调用 `registerMessages('showcase', messages)`。

**i18n 行为修正**

- **`t` 只接受字符串候选**：`useI18n().t` 在 `[当前 locale, 'zh-CN']` 中找第一个字符串值，全缺返回 `path`（无 `console.warn`）；`useSlideI18n().t` 在 `[当前 locale, defaultLocale]` 中找第一个字符串，全缺返回 `path` 并输出 `[SlideCraft]` DEV 警告（实例内按 `locale:path` 去重）。修复了当前语言字段是数字/对象等非字符串时 `??` 不触发回退的问题。各家族最终缺失返回值保持不变：`useI18n().t` / `useSlideI18n().t` 返回 `path`，`useDeckContent` 的 `deckT`/`slideText` 返回 `''`（空字符串，不返回 key path）。`tm<T>` 仍为 nullish（`??`）回退、不插值、返回类型 `T`。
- **`registerDeckMessages` 不再预填 `defaultLocale`**：旧版会把 `defaultLocale` 内容拷进缺失语言的 `decks.<deck.id>`；现在只写入各语言实际提供的课件 `messages` 与页面 `content`，并整体替换 `decks.<deck.id>`（该语言两者皆无时删除旧条目，不残留旧字段）。运行时缺字段由 `useSlideI18n` / `useDeckContent` 沿路径回退到课件 `defaultLocale`。若外部直接读 `readMessage('decks.<id>...', lang)` 期待预填好的 `defaultLocale` 字段，改为通过 `t`/`deckT` 或自行回退。
- **`getDeckLocales` 保证非空返回**：对省略 `locales` 或显式传 `locales: []` 空数组均返回 `[defaultLocale]`。注意 `locales: []` 在 QA `content-check` 中仍不合法（报 `invalid-locales` / `locales-missing-default`）。
- **locale 持久化 watcher 惰性启动**：模块 import 时不再立即写 `localStorage` 或改 `<html lang>`；改为首次调用 `useI18n()` 时幂等启动（detached `effectScope(true)` + 立即同步一次），脱离单个组件生命周期。存储键 `slidecraft-locale` 不变；SSR 无 `window`/`document` 时不启动。
- 新公开 API `registerMessages(namespace, namespaceMessages)` 按语言整体写入/替换普通对象字典，未提供或值非普通对象时删除该语言同名 namespace；命名空间禁止空串、含 `.` 及 `app`/`decks`/`__proto__`/`constructor`/`prototype`（违反抛 `Error`）。

**组件 Props 与行为（向后兼容扩展）**

- 新增可选 Prop（默认值不变或回退字典）：
  - `TagList` 新增 `ariaLabel?: string`（默认 `''`，空时回退 `app.tagList.ariaLabel`：zh `标签`/ja `タグ`/en `Tags`），`items` 改可选 `string[]`（默认 `[]`）。
  - `ConfigBlock` 新增 `secretLabel?: string`（默认 `''`，空或显式 `''` 均回退字典 `app.configBlock.secretLabel`：zh/en `secret`、ja `シークレット`，替代原硬编码英文）。
  - `RequestResponse` 新增 `headersLabel?`、`bodyLabel?`（省略时取字典 `Headers`/`Body`，ja `ヘッダー`/`ボディ`）；`requestLabel`/`responseLabel` 省略时改为字典回退（zh/en `Request`/`Response`，ja `リクエスト`/`レスポンス`）。四个 label 均用 `??` 解析，显式传 `''` 得到空文本；根 `aria-label` 未传 `caption` 时为解析后 `` `${requestLabel} / ${responseLabel}` ``。
  - `ArchitectureDiagram`、`CycleDiagram`、`SequenceDiagram` 各新增 `ariaLabel?: string`（默认 `''`），SVG `role="img"` 的 `aria-label` 按 `ariaLabel || caption || t('app.<name>.ariaLabel')` 保证非空。
- **`items` 由 TS 必填改可选**：`TagList`、`FlowDiagram`、`Timeline` 的 `items` 类型从 `items: ...[]` 改为 `items?: ...[]`（默认 `() => []`，向后兼容）。`FlowDiagram`、`Timeline` 列表 key 改为 `` `${item.title}-${index}` ``，标题重复也能正常渲染。
- **类型别名收敛（值域与字段不变）**：`CycleStep`、`FlowItem`、`StepRevealStep`、`ProcessStep` 改为 `extends StepItem`（原接口名仍导出）；`Card.tone`、`SequenceParticipant.tone` 类型写为 `SemanticTone`，`Callout.tone` 为 `Exclude<SemanticTone, 'default'>`（不含 `'default'`，默认值不变）。注意 `activeStep` 同名不同义：`CycleDiagram`/`ProcessLayout` 是 1 起始高亮序号（`0` 不高亮），`StepReveal` 是已显现步骤数量。
- **`TypewriterText`**：`update:progress` 只是事件，不支持 `v-model:progress`（无 `progress` prop）。`tokens` 变化时 `autoPlay: true` 重置重播，`autoPlay: false` 保持全量静态显示（修复切语言后空白）；动态切 `autoPlay` 为 `false` 停止计时器并立即补满显示，切回 `true` 播放；`reset()` 仍回 0（`autoPlay: true` 时重播）。
- **`StepReveal`**：`restartOnEnter: true` 在 KeepAlive 重新激活时重置回挂载时初始 `activeStep`；`restartOnEnter: false` 保留内部当前步进进度，不再强行回退旧 `props.activeStep`（父级后续显式改 `activeStep` 仍由 watch 同步）；`reset()` 统一回到挂载时初始 `activeStep`。
- `SectionLayout` 的 `description` 补 `withDefaults` 运行时默认值 `''`（与文档一致）；`ExampleFlow` 的 `showArrows` 仍只在 `variant="unified"` 生效。

**运行时交互与演讲者会话行为修正**

- 快捷键：忽略带 `Ctrl`/`Meta`/`Alt` 修饰键的翻页快捷键；语言菜单（`LanguagePicker`）展开时方向键、Home/End、Enter/Space、Escape 等在菜单内消费，不穿透触发翻页。
- 触摸与导航：多指触摸、`touchcancel` 不再误触发滑动翻页；观众角色（`role === 'audience'`）下外部 `hashchange` 会被拉回当前页（`canSyncHash` 在观众角色返回 `false`）；空课件（`slides` 为空）、`NaN` 页码做了防御（`clampSlideIndex`、空标题不崩）。
- 演讲者会话（详见 [`docs/architecture.md` 的「演讲者模式与多屏同步」](../../docs/architecture.md#演讲者模式与多屏同步)）：
  - 会话 URL 参数改为在会话期间保留，仅主动退出时 `stripPresenterQueryParams` 清理（刷新页面不再意外丢会话参数）。
  - 不再在 `beforeunload` 发送 `exit`（组件卸载清理会话也不发 `exit`）；只有显式退出演讲者窗口/结束观众会话才通知对端 `exit`。
  - 改为心跳＋活性宽限检测：心跳间隔 1.5s（演讲者发）/2s（观众发），演讲者判观众掉线宽限 8s，观众判演讲者掉线宽限 9s，并在每次巡检中检查 `presenterWindow.closed` 以立即发现对方关窗；握手超时 8s。

**样式接口与着色规则变化**

- 新增 40 个语义 CSS 变量接口 `--panel-*` / `--diagram-*`（默认主题在 `.slide-canvas` 与 `.slide-canvas .slide--dark` 声明，蓝图在对应主题作用域覆盖）。自定义主题优先改这些变量，不必写高特异性子元素 `fill`/`stroke` 覆盖；蓝图对内置图形只保留非颜色排版覆盖。详见[工程蓝图主题](../../docs/engineering-blueprint.md)的「2.4 面板与图形语义变量接口」一节。
- `SequenceDiagram` 在 `<Slide dark>` 与蓝图深色页改用 `--panel-*` 深底亮字可读配色；`CycleDiagram` 在蓝图深色下的 `figcaption` 背景/边框同步深色；连线与对应箭头 marker 共享变量保持同色（多色 `<marker>` 方案，不用 `context-stroke`）。
- `.code-token--keyword/string/comment/number/property/tag` 6 个 token 颜色类移入全局 `packages/core/src/styles/global.css`（非 scoped，单类选择器，通过 `--code-*` 变量着色）。若外部自定义样式曾手写同名 class 或依赖 scoped 样式特异性（如 `.parent .code-token--string`）覆盖 token 颜色，注意现在基础规则是全局单类，同特异性后加载规则会覆盖或需相应提高自定义规则特异性。数字高亮现在支持负数与科学计数法（`-12`、`1.5e-3`），不拆 `foo123` 与 `1.2.3`，CRLF 归一化为 `\n`；因此 `CodeBlock`/`DataHighlight` 内部 token span 切分位置可能与旧版略有差异（负数整体一个 token），若有基于字符偏移的自定义 `highlightRanges` 请在升级后核对截图。`DataHighlight` 的 `highlightPaths` 新增引号括号键名（如 `["a.b"]`）与根路径 `''`，非法/纯空白路径逐条静默忽略。

**源码分发 tsconfig 要求**

- 源码内部（含 `.vue` 与 `.ts`）使用了一批显式 `.ts` 后缀相对值 import（如 `./svgGeometry.ts`、`../core/locales.ts`、`./messageUtils.ts` 等）。消费方 `tsconfig.json` 需配置 `"allowImportingTsExtensions": true` 与 `"noEmit": true`（本仓库 `packages/core`、`app`、`examples/external-*` 均已配置，根 `npm run typecheck` 已覆盖）。Vite 构建与离线交付不受影响；仍只从 `@slidecraft/core`、`@slidecraft/core/vite` 与 `@slidecraft/core/styles/...` 公共子路径导入。

### 0.1.0（当前基线）

- 首个按包边界源码导出的 `@slidecraft/core` 版本：提供 `./`（`./src/index.ts`）、`./vite`（`attachmentLimits`）与两个样式子路径导出；不包含破坏性迁移项。
- 多屏演讲者模式、Window Management 权限、跨屏全屏和用户激活顺序相关能力，升级后仍需在有副屏的环境按[离线验收清单](../../docs/deployment.md#离线验收清单)做实机验收，不能仅靠无头自动化结论放行。

上述流程已在 `examples/external-blueprint` 执行过 `0.1.0 → 临时 0.1.1 → 恢复 0.1.0` 的升级与回退验证，确认锁文件刷新、完整回归和现场恢复可用；逐步骤记录见 [`examples/external-blueprint/README.md`](../../examples/external-blueprint/README.md#标准上游升级流程)。若未来升级为预构建 `dist` 或 tarball/Git 依赖，流程相同，但上游需先产出对应发布产物。
