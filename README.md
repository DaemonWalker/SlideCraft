# SlideCraft

基于 Vue 3、TypeScript 和 Vite 的组件化 HTML 幻灯片框架。开发时按 Vue 组件维护课件，构建后交付一个无需服务器、可直接离线打开的 `index.html`。

## 主要特性

- 固定 1920 × 1080 设计画布，小窗口等比缩小，大窗口保持原始尺寸并居中。
- 按钮、键盘、触屏翻页，以及 `#/页码` 定位。
- 幻灯片总览、讲师备注、快捷键帮助和全屏演示。
- Chrome／Edge 多屏演讲者模式：主屏显示当前页、下一页、备注、本地当前时间、总用时和按页累计的讲述时间，副屏全屏同步；权限或自动跨屏全屏失败时可使用手动布置的兼容双窗口模式。
- 8 个布局组件、22 个内容组件和 9 页示例课件，另附 9 页可选“工程蓝图”主题示例课件。
- 可选课件级主题机制：通过 `DeckDefinition.theme` 启用内置“工程蓝图”主题，不影响默认主题。
- 中文、日文、英文界面与课件内容切换，自动保存语言选择。
- 按页面聚合的 TypeScript 内容（`defineSlide` 的 `content`）与 `useSlideI18n()`；课件不强制三语言齐全，通过 `defaultLocale` 回退、`locales` 声明启用语言。
- 图片点击放大、开发环境内容溢出警告。
- CSS、JavaScript 和本地图片内嵌的单文件离线构建。

## 快速开始

环境要求：构建与预览使用支持 Vite 6 的 Node 版本；`check:content` 与 `test` 还会直接加载 `.ts` 附件插件并调用 `server.ssrLoadModule()`，需 Node.js 22.18 及以上（推荐 Node.js 24；本仓库在 Node 24.21 验证）。

```bash
cd app
npm install
npm run dev
```

开发服务器默认使用 7100 端口；如果已被占用，会自动尝试下一个可用端口。打开终端输出的本地地址即可预览，Vite 参数可以继续追加在 `npm run dev --` 之后。

生成离线版本：

```bash
cd app
npm run build:offline
```

交付文件位于 `app/dist/index.html`，可用现代 Chrome 或 Edge 直接打开，无需启动服务。预览内置工程蓝图示例可加查询参数 `dist/index.html?deck=blueprint`（开发预览为 `npm run dev` 后访问 `?deck=blueprint`）。

构建前的类型与内容检查：

```bash
cd app
npm run check        # vue-tsc 类型检查 + demo 与 blueprint 的 check:content
npm test             # node:test 内容检查与回退自动化测试
npm run check:content -- --entry src/decks/<your-course>/index.ts
```

## 在线组件库

GitHub Pages 展示站：[https://daemonwalker.github.io/SlideCraft/](https://daemonwalker.github.io/SlideCraft/)。可浏览全部 30 个布局与内容组件，查看真实画布预览、Props、Slots 和示例代码，并切换中文、日文和英文。

本地启动展示站或生成 Pages 构建：

```bash
cd app
npm run dev:showcase -- --port 7100
npm run build:pages
```

推送到 `main` 后，`.github/workflows/pages.yml` 会自动构建并部署。首次使用前需在仓库 **Settings → Pages** 中将 **Source** 设为 **GitHub Actions**，详见[构建与交付](docs/deployment.md)。

## 演示操作

| 操作 | 方式 |
| --- | --- |
| 下一页 | `→`、`PageDown`、`Space` 或底部下一页按钮 |
| 上一页 | `←`、`PageUp` 或底部上一页按钮 |
| 首页 / 末页 | `Home` / `End` |
| 总览 | `O` 或工具栏“总览” |
| 讲师备注 | `N` 或工具栏“备注” |
| 全屏 | `F` 或工具栏“全屏” |
| 多屏演讲者模式 | 在支持 Window Management API 的 Chrome／Edge 中点击工具栏“演讲者”；权限或自动跨屏全屏失败时自动尝试兼容双窗口 |
| 快捷键帮助 | `?` 或工具栏帮助按钮 |
| 关闭弹层 / 退出全屏 | `Esc` |
| 触屏翻页 | 水平滑动 |

也可通过 `#/1`、`#/2` 等 Hash 直接定位页面。演讲者模式的准备步骤、兼容模式操作和故障排查见[快速开始](docs/getting-started.md#4-使用演讲者模式)。

## 项目结构

```text
.
├─ app/                              # SlideCraft 源码与构建配置
│  ├─ src/
│  │  ├─ core/                       # 页面容器、缩放、翻页、类型与 defineDeck/defineSlide
│  │  ├─ runtime/                    # DeckSlide 统一包装器、useSlideI18n 与页面上下文
│  │  ├─ components/                 # 布局、内容和语言选择组件
│  │  ├─ decks/demo/                 # 默认示例课件（messages.ts + slides/<id>/{Slide.vue,index.ts}）
│  │  ├─ decks/blueprint/            # 工程蓝图可选主题示例课件（?deck=blueprint 预览，同结构）
│  │  ├─ showcase/                   # GitHub Pages 组件展示站
│  │  ├─ i18n/                       # 框架界面字典、语言状态与课件消息注册/读取
│  │  ├─ styles/                     # 全局样式、主题变量与可选主题样式（themes/）
│  │  ├─ index.ts                    # 公共 API 汇总导出（为后续 @slidecraft/core 抽取准备）
│  │  ├─ App.vue                     # 演示工具栏、导航与弹层（只接收抽象 deck prop）
│  │  ├─ createSlideCraftApp.ts       # 注册课件字典并挂载应用（加载样式、处理 showcase 分支）
│  │  └─ main.ts                     # 开发组装入口（选择 demo／blueprint 或 showcase）
│  ├─ scripts/                       # check:content 核心模块与 CLI（Node/Vite SSR，不进产物）
│  ├─ tests/                         # node:test 内容检查与运行时回退测试
│  ├─ index.html
│  ├─ package.json
│  └─ vite.config.ts
├─ docs/                             # 使用与开发文档
├─ AGENTS.md                         # 协作者文档导航
└─ MuleSoft业务开发培训-单文件离线版.html # 根目录现有的独立离线课件
```

根目录的 MuleSoft HTML 是可直接打开的现成交付文件；SlideCraft 的源码修改和重新构建在 `app/` 中进行。

## 文档

| 文档 | 内容 |
| --- | --- |
| [快速开始](docs/getting-started.md) | 安装、预览、演示操作与首次修改 |
| [课件制作](docs/authoring.md) | 新建课件、选择主题、注册页面、添加文案与资源 |
| [工程蓝图主题](docs/engineering-blueprint.md) | 可选主题 `engineering-blueprint` 的启用方式、字阶色彩、密度与页面骨架 |
| [组件参考](docs/components.md) | 页面、布局和内容组件的 Props、Slots 与用途 |
| [多语言](docs/internationalization.md) | 字典结构、翻译 API、语言持久化与新增语言 |
| [项目架构](docs/architecture.md) | 模块职责、画布缩放、导航和单文件构建原理 |
| [构建与交付](docs/deployment.md) | 离线构建、验收清单、分发和限制 |
| [开发规范](docs/development.md) | 编码约定、修改流程与验证要求 |

完整索引见 [docs/README.md](docs/README.md)。

## 当前边界

- 面向固定 16:9 画布，不是响应式网页排版框架。
- 当前不包含 PDF、PPTX 导出或可视化编辑器。
- 当前一次加载一套课件；框架开发入口 `app/src/main.ts` 默认加载 `demoDeck`，URL 带 `?deck=blueprint` 时加载 `blueprintDeck` 并在 `createSlideCraftApp` 挂载前注册其字典（`decks.<deck.id>`），`App.vue` 不导入具体课件，也没有 `messageRoot`。
- 页面元数据统一来自各页 `content`，普通、演讲者当前页／下一页与观众视图都通过 `DeckSlide` 包装渲染，正文用 `useSlideI18n()` 取词并按当前语言 → `defaultLocale` 回退；框架界面 `app.*` 仍回退到 `zh-CN`。
- 项目已提供 `check:content` 和 `node:test` 内容检查测试，未配置 ESLint 或格式化脚本；视觉与双屏演讲者的人工/浏览器验收要求见[开发规范](docs/development.md)。

## 第三方资源

图标来自 Lucide，通过 `@lucide/vue` 使用，许可证为 ISC。项目内示例示意图使用本地 SVG，不依赖外部图片服务。
