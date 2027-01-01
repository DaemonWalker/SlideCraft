# SlideCraft

基于 Vue 3、TypeScript 和 Vite 的组件化 HTML 幻灯片框架。页面用 Vue SFC 编写、多语言内容用按页聚合的 TypeScript 对象维护，构建后交付一个无需服务器、可直接离线打开的 `index.html`。

## 主要特性

- 固定 1920 × 1080 逻辑画布，小窗口等比缩小，大窗口保持原始尺寸并居中。
- 按钮、键盘、触屏翻页，以及 `#/页码` 定位。
- 幻灯片总览、讲师备注、快捷键帮助和全屏演示。
- Chrome／Edge 多屏演讲者模式：主屏显示当前页、下一页、备注与计时，副屏同步；权限或自动跨屏全屏失败时回退到兼容双窗口模式。
- 可复用运行时与组件包 `@slidecraft/core`：8 个布局组件、22 个内容组件、`Slide` / `SlideViewport` / `LanguagePicker` 与 `useSlideI18n`。
- 内置 9 页默认主题示例课件 `decks/demo` 与 9 页工程蓝图主题示例课件 `decks/blueprint`。
- 课件级主题 `DeckDefinition.theme` 与 `Slide` 的 `density`。
- 中文、日文、英文框架界面与课件内容切换；课件通过 `defaultLocale` 回退、可选 `locales` 声明启用语言，不强制三语言齐全。
- 按页面聚合的 Vue SFC + TS `content` 组织，附 7 个可复制的公共页面模板 `templates/slides/`。
- 图片点击放大、`?attachment` 本地附件离线内嵌下载、开发环境内容溢出警告。
- CSS、JavaScript、本地图片和附件全部内嵌的单文件离线构建。

## 快速开始

环境要求：**Node.js 22.18 及以上（推荐 Node.js 24）**。自 `0.2.0` 起 `@slidecraft/core` 与 `@slidecraft/qa` 以预构建 `dist` 分发（消费方无需 `allowImportingTsExtensions`）；npm 使用根目录 workspaces 统一管理依赖，首次安装或更新 lockfile 都在根目录执行 `npm install`。首次克隆后若直接运行消费 `dist` 的子脚本，可先跑一次 `npm run build:packages`（根标准脚本的 `pre*` 钩子也会按内容 hash 自动检查/重建新鲜度）。

```bash
npm install
npm run build:packages # 预构建 @slidecraft/core 与 @slidecraft/qa 的 dist（强制全量；pre 钩子平时自动增量跳过）
npm run dev            # 默认示例 demoDeck，默认端口 7100（占用时顺延）；加 ?deck=blueprint 预览蓝图示例
npm run build          # prebuild 确保包 dist 新鲜 + typecheck + 普通课件单文件构建，输出 app/dist/index.html
```

`app/dist/index.html` 可直接双击用现代 Chrome／Edge 离线打开。常用检查命令：

```bash
npm run check          # typecheck（core + app/templates + qa）+ check:content（demo + blueprint）
npm run test:unit      # core 全部 node:test 纯单测 + QA 的 *-unit.test.mjs（约 10 秒，无 Edge／无外网）
npm test               # core + app + QA 全部测试（含本机 Edge、进程生命周期与联网干净 npm install）
npm run check:visual   # 截图、溢出、异常、图片与 reduced-motion 检查
npm run check:smoke    # 框架交互冒烟
npm run check:offline  # 普通构建后执行 file:// 断网检查
```

QA 自动使用系统分配端口的临时 server 和本机 Edge，无需预启 `npm run dev`。`slidecraft.qa.config.ts` 可用 `preset: 'strict'` 把 `console-error`/`dom-overflow`/`settle-timeout`/`slidecraft-warning`/`message-key-invalid` 升为 `error`（仍允许 `rules` 单项覆盖），用 `expectedSlides`/`expectedDeckId` 锁定外部期望页数与课件 ID，用 `requireNotes` 强制各语言非空备注；普通 `app` 预览对 `?deck=blueprint` 挂载蓝图，未知非空 `?deck=<值>` 渲染明确提示页而不再静默回退 demo。完整 `npm test` 中的 QA 测试以 `--test-concurrency=1` 串行运行，不要同时并行跑两套完整 QA 测试；联网安装测试包括 `production-install.test.mjs`（临时目录 `file:` 干净 `npm install`）与 `tarball-install.test.mjs`（仓库外 tarball 干净安装 + 类型编译 + content/visual/offline，超时上限 900s），访问公网 npm registry。完整命令与参数见 [`@slidecraft/qa`](packages/qa/README.md)。

## 在线组件库

GitHub Pages 展示站：[https://daemonwalker.github.io/SlideCraft/](https://daemonwalker.github.io/SlideCraft/)。可浏览全部布局与内容组件的预览、Props、Slots 和示例代码，并切换中、日、英界面。左侧顶部切换到 **Blueprint 主题**（深链接 `#/blueprint` 或 `#/blueprint/<slideId>`）可预览工程蓝图骨架。

本地启动展示站或生成 Pages 构建：

```bash
npm run dev:showcase
npm run build:pages
```

`build:pages` 和普通 `build` 都写入 `app/dist/index.html`；`build:pages` 后如需离线课件文件，请再执行 `npm run build`。Pages CI 说明见[构建与交付](docs/deployment.md#本地预览与-github-pages)。

## 目录结构与包边界

```text
.
├─ packages/
│  ├─ core/                      # @slidecraft/core：运行时、组件、主题、i18n（预构建 dist ESM + .d.ts + CSS）
│  │  └─ src/                    # index.ts（源码出口）、vite.ts（构建辅助）、App.vue、core/、components/、runtime/、i18n/、styles/（构建脚本在 scripts/build.mjs）
│  └─ qa/                        # @slidecraft/qa：Node-only QA CLI（dist 预编译 + bin/slidecraft-qa.mjs 薄包装），content/module-graph 导出
├─ decks/
│  ├─ demo/                      # 默认示例课件（slides/<id>/{Slide.vue,index.ts} + messages.ts + assets/）
│  └─ blueprint/                 # 工程蓝图主题示例课件（theme: 'engineering-blueprint'）
├─ templates/slides/             # 7 个可复制的普通 Vue SFC 模板及同名 .ts 内容示例
├─ app/
│  ├─ src/main.ts                # 开发组装层：showcase 模式动态挂载展示站；普通模式按 ?deck=blueprint 选课件
│  ├─ src/showcase/              # 组件展示站
│  └─ tests/                     # 内容、包边界、模块图与模板测试
├─ examples/
│  ├─ external-minimal/          # 独立于根 workspaces 的最小外部课件（file: 安装 core 与 QA）
│  └─ external-blueprint/        # 外置 9 页三语言蓝图课件（含 QA 基线、快照与升级演练记录）
└─ docs/                         # 使用、开发与主题文档
```

依赖方向严格单向：

```text
decks/*、templates、外部课件 ──> @slidecraft/core 公共入口／公开样式子路径 + vue + @lucide/vue
app/src/showcase（属 app/src）──> @slidecraft/core 公共入口／公开样式子路径、vue、@lucide/vue；app/src 内相对导入仅允许落在 app/src 或 decks/<课件>
app/src/main.ts（开发组装层）──> decks/demo、decks/blueprint、@slidecraft/core，showcase 模式动态加载 showcase/ShowcaseApp.vue 与 messages
@slidecraft/qa（Node-only）──> 只通过 http:// / file:// URL 或 Vite SSR 操作课件，不 import core 运行时
@slidecraft/core ──X──> 不依赖 decks、app、ShowcaseApp、@slidecraft/qa 或 Playwright
```

浏览器代码禁止 `@slidecraft/core/src/...`、`@slidecraft/core/components/...` 等深路径及 `@slidecraft/core/vite`（后者仅供 Node 构建配置导入 `attachmentLimits`）。生产隔离由 `@slidecraft/qa/module-graph` 的 `moduleGraphGuard()`（`app/vite.config.ts` 直接导入）、真实构建测试和 AST 包边界扫描保证；展示站全部模块位于 `app/src/showcase/` 内（守卫按 `/src/showcase/` 与 `ShowcaseApp.vue` 识别），普通构建不包含展示站或 QA 代码。架构原理见[项目架构](docs/architecture.md)，包契约分别见 [core README](packages/core/README.md) 与 [QA README](packages/qa/README.md)。

## 制作或修改课件

- 内置课件：编辑 `decks/demo` 或 `decks/blueprint` 中现有的 `slides/<id>/Slide.vue` 与同目录 `index.ts` 的 `content`；新建页面首选 `slides/<id>/<PageName>Slide.vue` 命名（若用 `Slide.vue` 须显式 import 外壳 `Slide` 或用 `Slide as SlideLayout`）。
- 新建仓库内课件：参考 `decks/demo/` 结构，在 `app/src/main.ts` 中传给 `createSlideCraftApp({ deck })`；无需也不应修改 `App.vue`。
- 复制公共模板：从 `templates/slides/` 复制对应 `*Slide.vue`（保持 `<PageName>Slide.vue` 命名）与同名 `.ts` 示例。
- 独立外部课件：参考 [examples/external-minimal/](examples/external-minimal/README.md) 或 [examples/external-blueprint/](examples/external-blueprint/README.md)，用 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，复制 `packages/qa/templates/AGENTS.md` 作为项目 AI 规则。

详见[课件制作](docs/authoring.md)。

## 演示操作

| 操作 | 方式 |
| --- | --- |
| 下一页 / 上一页 | `→` / `←`（亦支持 `PageDown`/`PageUp`、`Space` 或底部按钮） |
| 首页 / 末页 | `Home` / `End` |
| 总览 / 讲师备注 / 全屏 / 帮助 | `O` / `N` / `F` / `?` |
| 关闭弹层 / 退出全屏 | `Esc` |
| 触屏翻页 / 页面定位 | 单指水平滑动（`|deltaX| > 60` 且大于纵向位移 1.3 倍）/ `#/1`、`#/2` |

快捷键忽略带 `Ctrl`／`Meta`／`Alt` 的组合键（保留浏览器 `Ctrl+F` 等快捷键，`Shift+/` 的 `?` 正常开帮助），语言下拉菜单展开时快捷键不穿透。多指触摸或 `touchcancel` 取消滑动手势。空课件页数组时索引与进度安全为 `0`；观众视图不响应本地翻页快捷键，外部 `hashchange` 会被拉回当前页 Hash，页码与语言以演讲者 `state` 消息为准。

### 演讲者模式同步与退出要点

- **同步范围（presenter → audience 单向权威）**：观众以演讲者 `state` 消息为准同步页码（`slideIndex`）与语言（`locale`），并同步当前页 `StepReveal` 步进（`steps`，键为 `slideId`）、页签选择（`activeTabs`，键为 `<slideId>:<tabGroupKey>`，未传 `tabGroupKey` 时用每个 `DeckSlide` 子树内自动分配的 `'0'`、`'1'`… 组序号）与图片预览（`preview` `{ slideId, src } | null` 配合顶层单调递增 `previewSeq`）。协议向后兼容只发 `slideIndex`/`locale` 的旧发送方；hash 格式仍为 `#/n`。观众本地改 hash 或按翻页键不反向驱动演讲者；观众本地点击 tab 在演讲者未改该项时不会被周期重发覆盖。
- **图片预览与 `previewSeq` 去重**：`preview` 只在 `previewSeq` 变化时应用（包括带新 `previewSeq` 的 `preview: null` 关闭）。因此观众本地按 Esc 关闭预览只影响本端，后续心跳或相同 `previewSeq` 的周期状态重发不会把预览重开；演讲者下次开新图、关预览或重开预览使 `previewSeq` 递增后才重新同步给观众。
- **多屏验收分层**：自动化测试覆盖 mock Window Management/全屏 API 下的“多屏逻辑与同步仿真”（结论只能写“多屏逻辑与同步仿真通过”），真实 Window Management 权限、跨屏全屏落屏与 OS 扩展模式仍须按 [`docs/deployment.md`](docs/deployment.md#多屏验收分层口径与实机验收记录表模板) 实机人工勾选并填写验收记录表（`hardware-verified`）；未完成实机表时汇报只能写“未做实机多屏验收”或 `hardware-verified: no`。
- 会话期间演讲者弹窗 URL 保留 `presenter=1&session=<id>`；页面隐藏或刷新不会广播 `exit`（无 `beforeunload` 退出广播）。心跳为演讲者 → 观众 1.5s、观众 → 演讲者 2s，存活轮询 1s，初始握手超时 8s。
- **刷新演讲者弹窗**：URL 参数仍在，重新加载后用同一 `sessionId` 重建 channel 并重新握手同步状态；观众保持 audience 与全屏，不弹启动失败提示。
- **刷新观众主窗口**：观众 URL 本身无 `presenter` 参数，刷新后回到 `normal` 普通演示；残留的演讲者弹窗在超过 8s 收不到观众消息后仅熄灭连接指示灯，可继续单机演讲。
- **主动退出**：点演讲者“退出”会先通过 `history.replaceState` 清除自身 URL 的 `presenter`/`session`（保留 `deck` 等其他 query 与 `#/n` hash），通知观众并调用 `window.close()`；即使浏览器拦截 `window.close()`，刷新也不会恢复 presenter 角色。观众点退出按钮或全屏时按 `Esc` 会发送 `exit` 并清理本端会话、退出全屏。
- **异常失联**：观众检测到演讲者弹窗 `closed === true` 时立即在本端恢复普通演示并退出全屏；已连接后超过 9s 无演讲者消息但弹窗未确认关闭时，只在观众本端退出会话（不强行关闭残留弹窗）。观众手动关闭演讲者弹窗或弹窗自行关闭属于上述弹窗关闭路径，具体时延取决于 1s 轮询。

演讲者模式准备步骤、兼容双窗口、会话状态机细节与故障排查见[快速开始](docs/getting-started.md#4-使用演讲者模式)和[项目架构](docs/architecture.md#演讲者模式与多屏同步)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [core 包说明](packages/core/README.md) | 预构建 `dist` 导出契约、exports 映射、公共导出与 Vite 配置（迁移记录见 [MIGRATION.md](packages/core/MIGRATION.md)，变更记录见 `CHANGELOG.md`） |
| [QA 包说明](packages/qa/README.md) | `slidecraft-qa` 命令、配置、报告、进程与生命周期契约 |
| [快速开始](docs/getting-started.md) | 安装、预览、演示操作、演讲者模式与首次修改 |
| [课件制作](docs/authoring.md) | 新建课件、公共模板、主题、资源与外部 `file:` 课件 |
| [工程蓝图主题](docs/engineering-blueprint.md) | 可选主题启用方式、色彩字阶、密度、组件映射与页面骨架 |
| [组件参考](docs/components.md) | 组件索引，以及核心/布局、内容/媒体、图形/动效三组 Props 参考 |
| [多语言](docs/internationalization.md) | 字典边界、`t()`/`tm()`、语言策略与回退规则 |
| [项目架构](docs/architecture.md) | 依赖方向、渲染路径、缩放、导航、演讲者同步与单文件构建 |
| [构建与交付](docs/deployment.md) | 离线构建、`file:` 交付、CI、附件限制与验收清单 |
| [开发规范](docs/development.md) | 工作区命令、任务验证矩阵、代码风格与常见修改入口 |

推荐路径：

- 第一次使用：快速开始 → 课件制作 → 构建与交付。
- 修改框架或组件：项目架构 → 组件参考 → 开发规范（改公共导出再查 core README）。
- 修改文案或增加语言：多语言 → 课件制作 → 开发规范中的任务验证矩阵。

## 当前边界

- 面向固定 16:9 逻辑画布，不是响应式网页排版框架；不包含 PDF/PPTX 导出或可视化编辑器。
- 一次应用实例加载一套课件；`App.vue` 只接收 `deck` prop。
- `@slidecraft/core` 与 `@slidecraft/qa` 自 `0.2.0` 起分发预构建 `dist`（`file:` 安装仍软链上游目录，修改上游 `src` 后须先 `npm run build:packages`；tarball 安装为 `node_modules` 内真实目录）；升级约定见 [`packages/core/MIGRATION.md`](packages/core/MIGRATION.md) 与两包 `CHANGELOG.md`。
- 仓库已跟踪的 HTML 是 `app/index.html` 与 `examples/external-minimal/index.html` 源码入口模板；不要未经用户明确要求覆盖根目录或其他位置放置的独立交付 HTML，也不要把 `app/dist/` 复制到根目录。

## 第三方资源

图标来自 `@lucide/vue`（ISC 许可证）。示例示意图与外部示例使用本地 SVG，不依赖外部图片服务。
