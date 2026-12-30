# SlideCraft

基于 Vue 3、TypeScript 和 Vite 的组件化 HTML 幻灯片框架。页面用 Vue SFC 编写、多语言内容用按页聚合的 TypeScript 对象维护，构建后交付一个无需服务器、可直接离线打开的 `index.html`。

## 主要特性

- 固定 1920 × 1080 逻辑画布，小窗口等比缩小，大窗口保持原始尺寸并居中。
- 按钮、键盘、触屏翻页，以及 `#/页码` 定位。
- 幻灯片总览、讲师备注、快捷键帮助和全屏演示。
- Chrome／Edge 多屏演讲者模式：主屏显示当前页、下一页、备注、本地当前时间、总用时和按页累计的讲述时间，副屏同步；权限或自动跨屏全屏失败时回退到手动布置的兼容双窗口模式。
- 可复用运行时与组件包 `@slidecraft/core`：8 个布局组件、22 个内容组件、`Slide` / `SlideViewport` / `LanguagePicker` 与 `useSlideI18n`。
- 内置 9 页默认主题示例课件 `decks/demo` 与 9 页工程蓝图主题示例课件 `decks/blueprint`。
- 课件级主题 `DeckDefinition.theme` 与 `Slide` 的 `density?: 'auto' | 'low' | 'regular' | 'full'`。
- 中文、日文、英文框架界面与课件内容切换；课件通过 `defaultLocale` 回退、可选 `locales` 声明启用语言，不强制三语言齐全。
- 按页面聚合的 Vue SFC + TS `content` 组织，附 7 个可复制的公共页面模板 `templates/slides/`。
- 图片点击放大、`?attachment` 本地附件离线内嵌下载、开发环境内容溢出警告。
- CSS、JavaScript、本地图片和附件全部内嵌的单文件离线构建。

## 快速开始

环境要求：**Node.js 22.18 及以上（推荐 Node.js 24；仓库在 Node 24.21 及本阶段 Windows 实测的 Node v26.15.0 验证）**。`check:content` 和 `@slidecraft/core/vite` 的 Node 原生加载依赖类型擦除；npm 使用根目录 workspaces 统一管理依赖。

在**仓库根目录**安装依赖并启动开发预览：

```bash
npm install
npm run dev            # 等价于 npm run dev --workspace slidecraft-vue，默认端口 7100（占用时顺延）
```

打开终端输出的地址即可预览默认示例 `demoDeck`；访问 `?deck=blueprint`（如 `http://localhost:7100/?deck=blueprint`）预览工程蓝图示例课件。

生成离线单文件版本：

```bash
npm run build          # 根目录脚本，转发到 app 的 typecheck + vite build
```

交付文件为 `app/dist/index.html`，可直接双击用现代 Chrome／Edge 打开；蓝图示例可加查询参数 `dist/index.html?deck=blueprint`。

也可以在 `app/` 目录直接运行脚本（npm 会自动使用根 workspaces 依赖与提升的 bin）：

```bash
cd app
npm run typecheck      # vue-tsc --noEmit（同时覆盖 ../templates/slides）
npm run check:content  # 默认同时检查 demo 与 blueprint 内容
npm test               # node:test 内容检查、包边界、模块图与模板渲染测试
npm run check          # typecheck + check:content
npm run build          # typecheck + 普通课件单文件构建
```

检查自定义课件入口：

```bash
cd app
npm run check:content -- --entry ../decks/demo/index.ts --entry ../examples/external-minimal/src/deck/index.ts
```

core 包自身的类型检查：

```bash
npm run typecheck:core                            # 单独检查 packages/core；根目录 npm run typecheck 会同时检查 core 与 app
cd packages/core && npm run typecheck               # 直接检查包自身
```

## 在线组件库

GitHub Pages 展示站：[https://daemonwalker.github.io/SlideCraft/](https://daemonwalker.github.io/SlideCraft/)。可浏览全部布局与内容组件，查看真实画布预览、Props、Slots 和示例代码，并切换中文、日文和英文。左侧顶部切换到 **Blueprint 主题**（深链接 `#/blueprint` 或 `#/blueprint/<slideId>`）可直接预览内置 9 页工程蓝图骨架。

本地启动展示站或生成 Pages 构建：

```bash
npm run dev:showcase          # 根目录转发到 app：vite --mode showcase
npm run build:pages           # 根目录转发到 app：typecheck + vite build --mode showcase
# 也可：cd app && npm run dev:showcase / npm run build:pages
```

推送到 `main` 后，`.github/workflows/pages.yml` 在根目录执行 `npm ci` 与 `npm run build:pages --workspace slidecraft-vue`，发布 `app/dist/`（Node 24，锁文件为根 `package-lock.json`）。首次使用前需在仓库 **Settings → Pages** 中将 **Source** 设为 **GitHub Actions**，详见[构建与交付](docs/deployment.md)。

> 注意：`build:pages` 和普通 `build` 默认都写入 `app/dist/index.html`。`build:pages` 后如需保留课件离线文件，请再执行一次 `npm run build`。

## 目录结构与包边界

```text
.
├─ package.json                  # private npm workspaces 根（workspaces: app、packages/*、decks/*）与 package-lock.json
├─ packages/
│  ├─ core/                      # @slidecraft/core（0.1.0，源码导出）
│  │  ├─ package.json            # exports: "." -> ./src/index.ts；"./vite" -> ./src/vite.ts；两个样式子路径
│  │  └─ src/
│  │     ├─ index.ts             # 公共 API 唯一汇总出口
│  │     ├─ vite.ts              # attachmentLimits 构建辅助导出（Node/Vite 侧）
│  │     ├─ createSlideCraftApp.ts # 加载样式、注册课件消息并挂载 App.vue（支持可选 rootComponent）
│  │     ├─ App.vue              # 演示外壳（只接收 deck prop，不 import 课件或 showcase）
│  │     ├─ core/                # types、define、Slide、SlideViewport、presenter、演讲者/观众视图等
│  │     ├─ components/          # 布局、内容与 LanguagePicker
│  │     ├─ runtime/             # DeckSlide 包装器、useSlideI18n、页面上下文
│  │     ├─ i18n/                # 框架字典 app/showcase、decks 运行时注册根、回退与持久化（含 SSR 守卫）
│  │     └─ styles/              # global.css 与 themes/engineering-blueprint.css
│  └─ qa/                        # @slidecraft/qa（Node-only QA CLI，bin: slidecraft-qa；dependencies: playwright-core、sharp）
│     ├─ bin/slidecraft-qa.mjs   # 可直接 Node 执行入口（无需预编译 dist）
│     ├─ src/                    # 生命周期/报告器/settlePage、content/visual/smoke/offline + sheets/probes/snapshot/verify-snapshot、typography.ts、module-graph
│     ├─ fixtures/               # zh-only 与 partial-en 最小课件测试夹具
│     └─ templates/AGENTS.md     # 可复制到独立课件的 AGENTS.md 模板（§12 全部 11 条）
├─ decks/
│  ├─ demo/                      # slidecraft-deck-demo，默认示例（assets/ + messages.ts + slides/<id>/{Slide.vue,index.ts}）
│  └─ blueprint/                 # slidecraft-deck-blueprint，工程蓝图示例（theme: 'engineering-blueprint'）
├─ templates/
│  └─ slides/                    # 7 个可复制的普通 Vue SFC 模板 + 同名 .ts 内容定义示例 + index.ts
├─ app/                          # 框架开发外壳与组件展示站构建入口
│  ├─ src/
│  │  ├─ main.ts                 # 开发组装层：showcase 模式动态导入展示站；普通模式按 ?deck=blueprint 选课件
│  │  └─ showcase/               # ShowcaseApp、ComponentExample、catalog 与展示站自用资源
│  ├─ scripts/                   # content-check.mjs、check-content.mjs、module-graph-guard.ts（均为 @slidecraft/qa 兼容包装/再导出）
│  ├─ tests/                     # node:test 内容、边界、模块图与模板测试
│  └─ dist/                      # 构建输出（已 gitignore）
├─ examples/
│  ├─ external-minimal/          # 不加入根 workspaces 的独立最小外部课件示例，真实用 "file:../../packages/core" 安装
│  └─ external-blueprint/        # 不加入根 workspaces 的 9 页三语言蓝图外置独立工程（含 P1 profile/基线/快照与升级演练文档）
└─ docs/                         # 使用、开发与方案文档
```

依赖方向是单向的：

```text
decks/*、templates、外部课件 ──> @slidecraft/core（公共入口）
app/src/showcase（展示站） ──> @slidecraft/core（公共入口）、decks/blueprint（Blueprint 主题预览）
app/src/main.ts（开发组装层） ──> decks/demo、decks/blueprint、@slidecraft/core、showcase/ShowcaseApp.vue
@slidecraft/qa（Node-only） ──X──> 不 import core 运行时；只通过 http:// / file:// URL 在 Edge 中操作课件（仅模块图守卫供 vite.config.ts 使用）
@slidecraft/core ──X──> 禁止反向依赖 decks、app、ShowcaseApp、@slidecraft/qa、Playwright
```

### core 导出与消费约定

- `@slidecraft/core` 当前为**源码导出**（导出 `.ts` 与 `.vue` 源文件），修改源码即时生效，没有预构建 `dist`；`@slidecraft/qa` 同样直接执行 Node 原生可加载的 `.ts`/`.mjs` 源码，通过 `file:` 安装后即可运行，无需先构建 QA `dist`。
- 消费方 Vite 必须配置 `@vitejs/plugin-vue` 与 `resolve: { dedupe: ['vue'] }`，保证单 Vue 实例；独立 `file:` 外部课件只 dedupe `'vue'`，不强 dedupe `'@lucide/vue'`（详见 `examples/external-minimal/README.md`）。详见 [packages/core/README.md](packages/core/README.md)。
- 构建辅助函数 `attachmentLimits` 从子路径 `@slidecraft/core/vite` 导入，外部课件无需深引 `app/` 内部文件。
- `packages/qa`（`@slidecraft/qa`）与 Playwright 只在 Node 运行；`vite.config.ts` 通过 `moduleGraphGuard()`（来自 `@slidecraft/qa/module-graph`，`app/scripts/module-graph-guard.ts` 兼容再导出）禁止 QA、Playwright、QA 配置以及普通构建下的 `src/showcase/` 模块混入产物。

## 官方 QA（`@slidecraft/qa`）快速开始

QA 使用 `playwright-core` 驱动本机 **Microsoft Edge**（无需下载浏览器；支持 `--edge-path` 或 `SLIDECRAFT_EDGE_PATH` 指定路径），要求 Node 22.18+。安装根 workspaces 依赖后，无需手动预启 `npm run dev`（QA 在自身 Node 进程内用 Vite Node API 起临时服务器，系统分配空闲端口，结束后自动关闭）：

```bash
npm run check                 # typecheck（core+app+templates+qa）+ check:content（demo+blueprint）
npm run check:content         # slidecraft-qa content
npm run check:visual          # 1920×1080 画布截图 + 溢出/异常/图片检查 + reduced-motion pass
npm run check:smoke           # 框架交互冒烟（键盘/Hash、弹层、全屏、小视口、语言选择器、图片预览 Escape/按钮与焦点归还、CDP 触屏滑动）
npm run check:offline         # 先普通 build（app/dist/index.html），再 file:// + offline:true 断网检查
npm test                      # 原 app 测试 + packages/qa 全部正向/负向/进程/P1 测试

# 阶段 5 P1 命令（按需显式运行；sheets 不被 check:visual 默认调用）：
npx slidecraft-qa sheets                                   # 用已有 visual 截图生成按语言分组的六宫格与 sheets.json（sharp 纯 Node 拼图）
npx slidecraft-qa probes                                   # 比较 slidecraft.qa.config.ts 中 probes 与 qa-baseline.json（仅 --update-baseline 改写基线）
npx slidecraft-qa snapshot --entry src/deck/index.ts       # 写出内容/页序/组件引用保真快照（样式保真任务开工前确认基线）
npx slidecraft-qa verify-snapshot --entry src/deck/index.ts # 核对未允许的内容/页序变化（绝不改写快照文件）
```

可选 `typography` 配置默认关闭：普通主题不会被自动套用蓝图字阶；蓝图课件可在 `slidecraft.qa.config.ts` 显式设置 `typography: { enabled: true, preset: 'engineering-blueprint' }`（允许字重 400/600/700/800、正文最小 20px、18px 语义例外）。`probes`/`baselineFile` 测量统一使用 1920×1080 逻辑坐标与默认 2px 容差；`snapshot` 的 `allowChanges` 支持 `*`/`**` dot-path 模式放行特定字段。`smoke` 的触屏手势基于 core 在 `.deck-stage` 上真实的水平滑动处理器（阈值 `|dx| > 60` 且 `|dx| > |dy| * 1.3`）；多屏 Window Management、双屏同步与真实副屏弹窗仍保留有头/实机人工验收。

指定工程蓝图课件或局部复验：

```bash
npx slidecraft-qa visual --root app --query "?deck=blueprint" --locales zh-CN,en
npx slidecraft-qa offline --html app/dist/index.html --query "?deck=blueprint"
npx slidecraft-qa visual --slides 1,3 --locales zh-CN --out-dir .slidecraft-qa/recheck
npx slidecraft-qa smoke --base-url http://127.0.0.1:7100/   # 显式复用外部服务（不关闭它，不可达直接非零失败）
```

报告与截图默认写入 `.slidecraft-qa/`（`report.json` 与 `<command>-report.json`，截图在 `screenshots/` 下，JSON 只存相对路径），终端只打印精简摘要；`error` 级问题必定非零退出。独立外部课件（如 `examples/external-minimal`）在自身 `package.json` 通过 `"@slidecraft/qa": "file:..."` 引入并配置同名脚本；新独立课件可复制 `packages/qa/templates/AGENTS.md` 作为 AI 协作规则。详见 [`packages/qa/README.md`](packages/qa/README.md)、[开发规范](docs/development.md)。

### 展示站组装方式调整（阶段 3）

`createSlideCraftApp()` 已移入 `@slidecraft/core`，core 不再 import 或静态包含 `ShowcaseApp.vue`：

- `CreateSlideCraftAppOptions` 提供可选 `rootComponent?: Component` 覆盖根组件；普通课件传 `{ deck }` 即挂载标准 `App.vue`。
- `app/src/main.ts` 在 `import.meta.env.MODE === 'showcase'` 分支内通过动态 `import('./showcase/ShowcaseApp.vue')` 加载展示站并调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })`；普通构建中该分支被常量折叠消除。
- `npm test` 中的真实构建模块图测试和每次 `vite build` 的守卫插件共同验证：普通课件产物不包含任何 `ShowcaseApp.vue` 或 `app/src/showcase/` 模块，也不含 QA／Playwright 模块。

## 制作或修改课件

- 内置课件：在 `decks/demo` 或 `decks/blueprint` 内编辑 `slides/<id>/Slide.vue` 与同目录 `index.ts` 的 `content`。框架开发组装入口 `app/src/main.ts` 已支持 `?deck=blueprint` 预览切换。
- 新建框架内课件：复制 `decks/demo/` 结构，在 `app/src/main.ts` 中导入传给 `createSlideCraftApp({ deck })`；`App.vue` 无需也不应修改。
- 复制公共模板：从 `templates/slides/` 复制 `CoverSlide.vue`、`BulletSlide.vue`、`TwoColumnSlide.vue`、`CodeExplainSlide.vue`、`DataTableSlide.vue`、`ArchitectureSlide.vue` 或 `CustomSlide.vue` 到课件的 `slides/<id>/Slide.vue`，并参考同名 `.ts` 文件编写该目录的 `index.ts`（`defineSlide` + `content`）。
- 独立外部课件（自有仓库或独立目录）：最小示例参考 [examples/external-minimal/](examples/external-minimal/README.md)，完整 9 页三语言工程蓝图外置示例（含阶段 5 P1 配置与上游升级演练记录）参考 [examples/external-blueprint/](examples/external-blueprint/README.md)；用 `"@slidecraft/core": "file:.../SlideCraft/packages/core"` 安装，页面只从 `@slidecraft/core` 公共入口导入，构建辅助用 `@slidecraft/core/vite`。

详见[课件制作](docs/authoring.md)。

## 演示操作

| 操作 | 方式 |
| --- | --- |
| 下一页 | `→`、`PageDown`、`Space` 或底部下一页按钮 |
| 上一页 | `←`、`PageUp` 或底部上一页按钮 |
| 首页 / 末页 | `Home` / `End` |
| 总览 | `O` 或工具栏“总览” |
| 讲师备注 | `N` 或工具栏“备注” |
| 全屏 | `F` 或工具栏“全屏” |
| 多屏演讲者模式 | 在支持 Window Management API 的 Chrome／Edge 中点击工具栏“演讲者”；失败时回退兼容双窗口 |
| 快捷键帮助 | `?` 或工具栏帮助按钮 |
| 关闭弹层 / 退出全屏 | `Esc` |
| 触屏翻页 | 水平滑动 |

也可通过 `#/1`、`#/2` 等 Hash 直接定位页面。演讲者模式的准备步骤、兼容模式操作和故障排查见[快速开始](docs/getting-started.md#4-使用演讲者模式)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [core 包说明](packages/core/README.md) | `@slidecraft/core` 源码导出契约、exports 映射、公共导出与 Vite 配置（迁移说明见 [MIGRATION.md](packages/core/MIGRATION.md)） |
| [QA 包说明](packages/qa/README.md) | `@slidecraft/qa` CLI 命令与参数、`slidecraft.qa.config.ts`、报告/退出码、进程与生命周期契约 |
| [快速开始](docs/getting-started.md) | 安装、预览、演示操作与首次修改 |
| [课件制作](docs/authoring.md) | 新建课件、公共模板、主题、资源与外部 `file:` 课件 |
| [工程蓝图主题](docs/engineering-blueprint.md) | 可选主题 `engineering-blueprint` 的启用方式、字阶色彩、密度与页面骨架 |
| [组件参考](docs/components.md) | 页面、布局和内容组件的 Props、Slots 与用途 |
| [多语言](docs/internationalization.md) | 字典结构、翻译 API、语言持久化与默认语言回退 |
| [项目架构](docs/architecture.md) | 模块职责、依赖方向、缩放、导航和单文件构建原理 |
| [构建与交付](docs/deployment.md) | 离线构建、CI、附件限制、`file:` 课件构建和验收清单 |
| [开发规范](docs/development.md) | 公共 API、npm scripts、编码约定、验证要求 |

完整索引见 [docs/README.md](docs/README.md)。

## 当前边界

- 面向固定 16:9 逻辑画布，不是响应式网页排版框架；不包含 PDF/PPTX 导出或可视化编辑器。
- 一次应用实例加载一套课件；框架开发入口 `app/src/main.ts` 默认加载 `demoDeck`，URL 带 `?deck=blueprint` 时加载 `blueprintDeck`。`App.vue` 只接收 `deck` prop。
- `@slidecraft/core` 为源码导出，尚未提供预构建 `dist` 包；统一 QA CLI `@slidecraft/qa` 已覆盖内容、视觉（含 reduced-motion 与可选 typography/probes）、交互冒烟、离线断网、缩略拼图和内容保真快照，独立课件通过 `file:` 安装即可运行。上游升级迁移说明固定在 [`packages/core/MIGRATION.md`](packages/core/MIGRATION.md)（破坏性变更提供迁移记录，不承诺升级零代码改动）。
- 仓库当前已跟踪的 HTML 是 `app/index.html` 与 `examples/external-minimal/index.html` 源码入口模板；如根目录另有用户放置的独立交付 HTML，也不要未经用户明确要求覆盖它或把 `app/dist/` 产物复制到根目录。

## 第三方资源

图标来自 Lucide，通过 `@lucide/vue` 使用，许可证为 ISC。示例示意图与外部示例使用本地 SVG，不依赖外部图片服务。
