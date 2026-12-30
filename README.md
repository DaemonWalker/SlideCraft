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

环境要求：**Node.js 22.18 及以上（推荐 Node.js 24）**。`check:content` 和 `@slidecraft/core/vite` 依赖 Node 原生类型擦除；npm 使用根目录 workspaces 统一管理依赖，首次安装或更新 lockfile 都在根目录执行 `npm install`。

```bash
npm install
npm run dev            # 默认示例 demoDeck，默认端口 7100（占用时顺延）；加 ?deck=blueprint 预览蓝图示例
npm run build          # typecheck + 普通课件单文件构建，输出 app/dist/index.html
```

`app/dist/index.html` 可直接双击用现代 Chrome／Edge 离线打开。常用检查命令：

```bash
npm run check          # typecheck（core + app/templates + qa）+ check:content（demo + blueprint）
npm test               # app 与 @slidecraft/qa 的 node:test 测试
npm run check:visual   # 截图、溢出、异常、图片与 reduced-motion 检查
npm run check:smoke    # 框架交互冒烟
npm run check:offline  # 普通构建后执行 file:// 断网检查
```

QA 自动使用系统分配端口的临时 server 和本机 Edge，无需预启 `npm run dev`。完整命令与参数见 [`@slidecraft/qa`](packages/qa/README.md)。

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
│  ├─ core/                      # @slidecraft/core：运行时、组件、主题、i18n（源码导出 .ts / .vue）
│  │  └─ src/                    # index.ts（公共出口）、vite.ts（attachmentLimits）、core/、components/、runtime/、i18n/、styles/
│  └─ qa/                        # @slidecraft/qa：Node-only QA CLI（bin: slidecraft-qa）与 moduleGraphGuard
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
decks/*、templates、外部课件、app/src/showcase ──> @slidecraft/core（公共入口）
app/src/main.ts（开发组装层）──> decks/demo、decks/blueprint、@slidecraft/core、showcase/ShowcaseApp.vue
@slidecraft/qa（Node-only）──> 只通过 http:// / file:// URL 或 Vite SSR 操作课件，不 import core 运行时
@slidecraft/core ──X──> 不依赖 decks、app、ShowcaseApp、@slidecraft/qa 或 Playwright
```

生产隔离由 `moduleGraphGuard()`、真实构建测试和 core 静态依赖扫描保证；展示站通过 `createSlideCraftApp({ rootComponent: ShowcaseApp })` 在 showcase 模式动态加载，普通构建不包含展示站或 QA 代码。架构原理见[项目架构](docs/architecture.md)，包契约分别见 [core README](packages/core/README.md) 与 [QA README](packages/qa/README.md)。

## 制作或修改课件

- 内置课件：编辑 `decks/demo` 或 `decks/blueprint` 中 `slides/<id>/Slide.vue` 与同目录 `index.ts` 的 `content`。
- 新建仓库内课件：参考 `decks/demo/` 结构，在 `app/src/main.ts` 中传给 `createSlideCraftApp({ deck })`；无需也不应修改 `App.vue`。
- 复制公共模板：从 `templates/slides/` 复制对应 `*Slide.vue` 与同名 `.ts` 示例。
- 独立外部课件：参考 [examples/external-minimal/](examples/external-minimal/README.md) 或 [examples/external-blueprint/](examples/external-blueprint/README.md)，用 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，复制 `packages/qa/templates/AGENTS.md` 作为项目 AI 规则。

详见[课件制作](docs/authoring.md)。

## 演示操作

| 操作 | 方式 |
| --- | --- |
| 下一页 / 上一页 | `→` / `←`（亦支持 `PageDown`/`PageUp`、`Space` 或底部按钮） |
| 首页 / 末页 | `Home` / `End` |
| 总览 / 讲师备注 / 全屏 / 帮助 | `O` / `N` / `F` / `?` |
| 关闭弹层 / 退出全屏 | `Esc` |
| 触屏翻页 / 页面定位 | 水平滑动 / `#/1`、`#/2` |

演讲者模式准备步骤、兼容双窗口与故障排查见[快速开始](docs/getting-started.md#4-使用演讲者模式)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [core 包说明](packages/core/README.md) | 源码导出契约、exports 映射、公共导出与 Vite 配置（迁移记录见 [MIGRATION.md](packages/core/MIGRATION.md)） |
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
- `@slidecraft/core` 为源码导出，尚无预构建 `dist`；升级约定见 [`packages/core/MIGRATION.md`](packages/core/MIGRATION.md)。
- 仓库已跟踪的 HTML 是 `app/index.html` 与 `examples/external-minimal/index.html` 源码入口模板；不要未经用户明确要求覆盖根目录或其他位置放置的独立交付 HTML，也不要把 `app/dist/` 复制到根目录。

## 第三方资源

图标来自 `@lucide/vue`（ISC 许可证）。示例示意图与外部示例使用本地 SVG，不依赖外部图片服务。
