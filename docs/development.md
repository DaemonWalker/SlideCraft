# 开发规范

## 仓库布局与依赖安装

- 根 `package.json` 为 `private: true`，`workspaces` 为 `["app", "packages/*", "decks/*"]`；根 `package-lock.json` 是唯一锁文件。首次安装或 lockfile 更新一律在根目录执行 `npm install`（CI 执行 `npm ci`），不要在 `app/` 单独生成 lockfile。
- Node 要求 **`>=22.18`**（原生类型擦除直接运行 `packages/qa/src/*.ts` 与 `@slidecraft/core/vite`，无需预编译 `dist`）。QA 使用 `playwright-core` 驱动本机 Microsoft Edge。
- `examples/external-minimal` 和 `examples/external-blueprint` **故意不加入根 workspaces**，在各自目录独立 `npm install`，通过 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，验证真实外部消费方式。`external-blueprint` 还启用了蓝图 `typography`、`probes` 基线和 `snapshot`。

## 工作目录与命令

### 根目录脚本

| script | 实际作用 |
| --- | --- |
| `npm run dev` / `npm run dev:showcase` | 人工预览默认课件（默认 7100，占用顺延）／展示站；QA 不依赖它 |
| `npm run typecheck` | core `vue-tsc` + `app`（含 `templates/slides`）`vue-tsc` + QA `tsc --noEmit` |
| `npm run typecheck:core` | 仅对 `packages/core` 执行 `vue-tsc --noEmit` |
| `npm run check:content` | `slidecraft-qa content`，默认检查 demo 与 blueprint |
| `npm run check:visual` | `slidecraft-qa visual`（截图、溢出、异常、图片与默认 `reduced-motion` pass） |
| `npm run check:smoke` | `slidecraft-qa smoke`（框架交互冒烟） |
| `npm run check:offline` | 先普通 `npm run build`，再对 `app/dist/index.html` 执行 `slidecraft-qa offline` |
| `npm run test:unit` | core `test:unit`（全部 `tests/*.test.mjs`）+ QA `test:unit`（仅 `tests/*-unit.test.mjs`），纯 Node／Vite SSR，约 10 秒，不用本机 Edge、不访问外网 |
| `npm test` | 依次执行 core `npm test` + app `npm test` + QA `npm test` 的全部测试 |
| `npm run check` | `typecheck` + `check:content` |
| `npm run build` / `npm run build:pages` | 普通课件构建／展示站构建（各自内部先跑一次 typecheck），均写 `app/dist/index.html`；最后需要课件时务必再跑一次 `npm run build` |

各包内部脚本见 `app/package.json`、`packages/core/package.json` 和 `packages/qa/package.json`：

- **core 测试分层**：`packages/core` 的 `test` 与 `test:unit` 都是 `node --test tests/*.test.mjs`，全部是纯 Node／Vite middleware SSR 测试（i18n 引擎与回退、组件内置 label/aria、快捷键、触屏、导航、presenter 协议／计时／会话状态机、自动密度、SVG 几何、代码／JSON 高亮、props 契约），无浏览器、无网络。
- **app 测试**：`node --test tests/*.test.mjs`，覆盖 content 检查 API 与正式 CLI、AST 包边界与真实 Vite 构建模块图守卫、`DeckSlide` 模板编译渲染；直接 import `@slidecraft/qa/content`、`@slidecraft/qa/module-graph`，CLI 测试 spawn `packages/qa/bin/slidecraft-qa.mjs content`。
- **QA 测试分层**：`test:unit` 为 `node --test --test-concurrency=1 tests/*-unit.test.mjs`；新增纯单测必须命名为 `tests/*-unit.test.mjs` 才会进入该快测集合。完整 `test` 为 `node --test --test-concurrency=1 tests/*.test.mjs`：把各 `*-unit.test.mjs` 再各跑一次，外加本机 Microsoft Edge 浏览器测试、`process-lifecycle.test.mjs`（全系统无头 Edge 计数与固定端口预占，因此串行且**不要同时并行跑两套完整 QA 测试**），以及 `production-install.test.mjs` 对公网 registry 执行干净 `npm install`（超时上限 600s）。`npm test` 不是轻量离线命令。
- **已删除的 `app/scripts/`**：`app/scripts/content-check.mjs`、`check-content.mjs`、`module-graph-guard.ts` 及整个目录已删除，`app/tsconfig.json` 也不再 include `scripts/**/*.ts`。`app/vite.config.ts` 直接从 `@slidecraft/qa/module-graph` 导入 `moduleGraphGuard`。
- **content 检查入口**：正式 CLI 统一为 `slidecraft-qa content`（`runCli(['content', ...])`）。`runContentCli` 仍从 `content-cli.ts` 经 `@slidecraft/qa/content` 导出但已标 `@deprecated`，只是转调 `runCli` 的薄包装（`--help` 输出主帮助并以 0 退出，非法参数退出码为 2）。
- **`checkDeckContent` 的 root 与 fs.allow**：`cwd` 取 `options.cwd ?? process.cwd()`；Vite `root` 在显式传 `options.root` 时按 `cwd` 解析，否则等于 `cwd`（**不是**默认 `REPO_ROOT`）。临时 Vite server 的 `server.fs.allow` 包含 `REPO_ROOT`、root、entry 所在目录、`os.tmpdir()` 与 core 根目录。CLI `content` 无 `--entry` 时的默认入口解析见 `packages/qa/src/commands/content.ts`（优先 cwd 下本地课件入口，否则仓库 demo + blueprint）。

GitHub Pages CI（`.github/workflows/pages.yml`，`ubuntu-latest`、Node 24）在 `npm ci` 后依次运行 `npm run typecheck`、`npm run test:unit`、`npm run check:content`，再执行原有的 `npm run build:pages --workspace slidecraft-vue`（其内部会再跑一次 typecheck）并上传 `app/dist`。前三个验证步骤均不依赖本机 Microsoft Edge，也不跑需要公网干净安装的完整 `npm test`。

### QA CLI 与配置

`slidecraft-qa` 支持 `content`、`visual`、`smoke`、`offline`、`sheets`、`probes`、`snapshot` 和 `verify-snapshot`：

- 完整命令参数、报告字段与退出码见 [`packages/qa/README.md`](../packages/qa/README.md)。
- `sheets`、`typography`、`probes` 和 `snapshot` 的详细配置契约见 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md)。
- 基础与高级配置的汇总示例也在 QA README 中。`slidecraft.qa.config.ts` 只能由 QA CLI 在 Node 侧加载，课件入口、页面组件或 `index.html` 不得 import 它。

## 按任务类型选择验证

这是本仓库统一的最低验证标准；同一任务命中多行时合并执行对应检查。基线文件（`qa-baseline.json`、长期保真的 `qa-snapshot.json`）放在项目内可提交路径，不放 `.slidecraft-qa/`。

| 改动类型 | 最低自动验证 | 必须实看／补充 |
| --- | --- | --- |
| 纯文档或纯代码注释 | 检查 Markdown 相对链接与引用路径有效 | 无需跑浏览器 QA |
| 课件纯文案／翻译字段 | `npm run check`（独立课件按其 `package.json` 的 `check`） | 长文本或语言变更有溢出风险时追加 `npm run check:visual -- --slides <页码> --locales <语言>`；允许改文案时不要开未配置 `allowChanges` 的 `verify-snapshot` |
| 页面布局、样式、组件结构或动画 | `npm run check` + 相关课件的 `check:visual`（含 `reduced-motion`） | 必须打开失败项和代表页 PNG 实看；只改样式不改文案/页序时，开工确认基线快照，收尾跑 `verify-snapshot` |
| 框架交互、快捷键、语言选择器、弹层或主题外壳 | 上一行 + `npm run test:unit` + `npm run check:smoke` + `npm test` 中相关测试 | 多屏权限、跨屏同步、副屏全屏与用户激活仍需实机验收 |
| 纯函数、状态机、协议、导航、自动密度或 QA 纯逻辑（无 DOM 浏览器依赖） | `npm run test:unit`（新 QA 纯单测命名为 `tests/*-unit.test.mjs`）；合入前按影响面补 `npm run check` 或完整 `npm test` | 若同时触及组件接线或浏览器事件，追加对应 `check:smoke`／实机检查 |
| 静态资源、`?attachment`、外部 URL 或离线交付相关 | `npm run check` + `npm run check:offline`（必要时加 visual） | 确认构建产物为普通课件而非 `build:pages` 产物 |
| core 公共 API、包边界、QA、构建或工作区配置 | `npm run check` + `npm test` + `npm run build`（涉及 Pages 时先 `build:pages` 再 `build`）+ `check:visual` + `check:offline` | 完整 `npm test` 需本机 Edge 与公网 npm registry，且不可并行跑两套；涉及 `file:` 链路时验证对应外部示例；涉及公共导出时同步 `packages/core/README.md` 或 `packages/qa/README.md` |

走查顺序：终端摘要 → `.slidecraft-qa/report.json` → 单页 1920×1080 PNG → 需要整体走查时显式运行 `slidecraft-qa sheets` 查看六宫格并用 `sheets.json` 回查 → 局部 `--slides`/`--locales` 复验。只有确认变化符合预期且看过截图/差异后，才用 `probes --update-baseline` 或 `snapshot` 显式更新基线，并审查基线 diff。

## 端口、服务器与进程生命周期规则（硬性要求）

面向 AI 和贡献者的操作纪律：

- 直接运行项目 QA 脚本。QA 在自身 Node 进程内创建临时 Vite server（系统分配空闲端口）并统一 `finally` 清理；**禁止**预启长期 `npm run dev` 来跑默认 QA、禁止按端口查 PID、禁止 `taskkill` 或杀死“看起来像 Node/Edge”的进程、禁止 spawn 长期 Vite 子进程。
- 外部已有服务只在显式传 `--base-url <url>` 时复用；QA 先验证可达，结束后绝不关闭它，不可达直接非零退出且不 fallback。
- 不要向正在运行的 QA 进程外部发送强杀信号来“测试清理”。Windows 自动化测试通过子进程内 `process.emit('SIGINT')`／`process.emit('SIGTERM')` 触发信号监听。
- `offline` 全程使用 `file://` 与 `offline: true`，不监听 TCP/HTTP 端口；已有截图时的 `sheets` 纯 Node 拼图，`snapshot`/`verify-snapshot` 不开浏览器。

Vite `port: 0` 回退规避、第三方信号钩子摘除、Edge 定位顺序与清理超时的实现细节统一见 [QA 生命周期契约](../packages/qa/README.md#进程端口与服务器生命周期硬性约束)。

## 包边界与公共 API

- `@slidecraft/core` 采用源码导出（`exports["."] -> ./src/index.ts`，公开样式子路径 `./styles/global.css`、`./styles/engineering-blueprint.css`，`./vite` 导出 `attachmentLimits`），消费方使用 `@vitejs/plugin-vue` 并配置 `resolve.dedupe: ['vue']`。独立外部 `file:` 课件**不要强 dedupe `'@lucide/vue'`**；原因与 Vite 示例见 [`packages/core/README.md`](../packages/core/README.md)。
- **外部消费方 tsconfig**：由于 core 直接分发 `.ts` 源码且部分内部值 import 带 `.ts` 后缀，使用 `tsc`/`vue-tsc` 的外部工程必须在 tsconfig 中开启 `"allowImportingTsExtensions": true` 与 `"noEmit": true`。否则会在 `.ts` 源文件上遇到 TS5097（`skipLibCheck: true` 不会跳过 `.ts` 源文件检查）。
- **导入边界**：页面、模板和展示站的浏览器代码从 `@slidecraft/core` 公共入口（运行时/组件/类型/课件 API）或其公开样式子路径导入；`vue`（含 `vue/jsx-runtime`）与 `@lucide/vue` 允许直接裸导入。禁止 `@slidecraft/core/src/...`、`@slidecraft/core/components/...` 深路径及浏览器代码导入 `@slidecraft/core/vite`（`attachmentLimits` 与 `@slidecraft/qa/module-graph` 只在 `vite.config.ts` 等 Node 构建配置中使用）。`app/src` 相对导入只允许落在 `app/src` 或 `decks/<课件>`；展示站新增拆分模块必须放在 `app/src/showcase/` 内（`moduleGraphGuard` 依赖路径含 `/src/showcase/` 与 `ShowcaseApp.vue` 识别展示站模块）。
- `packages/core` 不依赖课件、`app/`、Showcase、QA 或 Playwright；QA 不 import core 运行时代码，只通过 Vite SSR 或浏览器 URL 检查课件。
- 生产隔离与边界测试：Vite `moduleGraphGuard()`（`app/vite.config.ts` 从 `@slidecraft/qa/module-graph` 直接导入，无 `app/scripts/` 包装）在 `generateBundle` 拒绝 QA／Playwright／QA 配置以及普通构建下的 showcase 模块，并检查 HTML 特征字符串。`app/tests/package-boundaries.test.mjs` 用 TypeScript AST 提取真实 import（忽略模板字符串代码示例与 SFC 非 `<script>` 文本），扫描 `packages/core/src`、动态枚举含源码的 `decks/*` 与两个外部示例 `src`、`templates/slides`、`app/src`，并校验 core/QA `package.json` 的 `exports`/`bin` 目标存在且 `files` 非空；另有模块图策略测试与真实 Vite 构建模块图守卫测试。
- QA 读取的稳定 DOM 契约由 core 直接输出：`[data-slidecraft-canvas]`、页根 `data-slide-id`、`.app-shell` 的 `data-locales`/`data-default-locale`/`data-slide-count`、按钮 `data-action`、`data-testid="slide-counter"` 与语言项 `data-locale`，无需任何运行时 QA Bridge。

## 代码风格

- Vue SFC 使用 `<script setup lang="ts">` 和 Composition API，TypeScript 严格模式。
- 2 空格缩进、单引号、不加分号。
- **`.ts` 后缀 import 规则（按目录区分）**：
  - `packages/qa/src`：全部为 Node >=22.18 原生 strip-only 类型擦除可直接执行的 TS 子集，所有相对 import（含 `import type`）都带显式 `.ts` 后缀，禁用 `enum`、参数属性、`namespace` 等不可擦除语法，通过 `tsc --noEmit`（`verbatimModuleSyntax`）检查。
  - `packages/core/src`：默认仍是 Bundler 风格无后缀相对 import（如 `./core/types`、`../i18n`、`./slideContext`）。**只有**需要被 Node 原生 ESM 不加打包解析直接加载的相对**值** import 使用显式 `.ts` 后缀：一是被 Node `.mjs` 单测直接 import 的自包含纯 `.ts` 模块链（如 `deckNavigation.ts`、`deckShortcuts.ts`、`swipe.ts`、`presenterProtocol.ts`、`presenterSessionMachine.ts`、`presenterTimer.ts`、`slideMeasurement.ts`，以及引用它们的 `useDeck.ts`/`useDeckShortcuts.ts`/`useSwipeNavigation.ts`/`usePresenterSession.ts` 中的对应依赖边），二是共享纯工具（如 `i18n/index.ts`、`i18n/messageUtils.ts`、`runtime/useSlideI18n.ts` 中对 `locales.ts`/`messageUtils.ts`/`presenterProtocol.ts` 等的特定值 import）。这些纯模块严格只用可擦除 TS（禁 `enum`、参数属性、`namespace`），类型导入用 `import type`，类型再导出用 `export type`（不得裸写 `export { SomeInterface }`）。
  - 新增被 Node `.mjs` 测试直接 import 的 core 纯函数模块时，保持其整个运行时依赖链无 Vue/DOM 副作用且值 import 带 `.ts` 后缀，确保 `node --test` 无需 Vite 即可加载。
- QA 中传给 `page.evaluate` 的浏览器内 `*InBrowser` 函数必须完全自包含：不引用模块顶层常量、辅助函数或导入绑定（序列化进浏览器后这些引用不存在），所需参数通过函数入参传入。
- 页面独有样式放在 SFC `<style scoped>`；跨组件样式复用 `global.css` 主题变量；图标用 `@lucide/vue`，不引远程图标、字体或脚本。
- 弹层优先原生 `<dialog>`；语言选项保留 `data-locale`；交互动效尊重 `prefers-reduced-motion`（`data-qa-ignore` 仅限交互步骤有意隐藏的语义内容）。

## 常见修改入口

| 任务 | 主要文件 | 还需同步检查 |
| --- | --- | --- |
| 修改页面结构或文案 | `decks/<deck>/slides/<id>/Slide.vue` 与同目录 `index.ts`（外部课件在 `src/deck/...`） | 各启用语言排版、`check:content` 与对应 visual |
| 新增或排序页面 | 新建 `slides/<id>/` + 课件入口 `slides` 数组 | `id` 非空、唯一且不含 `.`；页序只改 `slides` |
| 修改内容检查规则或 CLI | 实现在 `packages/qa/src/content-check/`（`rules.ts`/`static.ts`/`server.ts`/`format.ts`/`check.ts`）与 `packages/qa/src/commands/content.ts`；顶层 `content-check.ts` 只是保持公共导出不变的薄 facade；CLI 统一走 `src/cli.ts` 的 `runCli` | `packages/qa/tests/`（纯单测命名 `*-unit.test.mjs`）、`app/tests/content-check.test.mjs`、`packages/qa/README.md` |
| 修改 probes、页面遍历或导航恢复 | `packages/qa/src/probes/`（顶层 `probes.ts` 为薄 facade）、`src/page-visitor.ts`、`src/page-signals.ts`、`src/navigation-recovery.ts` | `probes.ts` facade 导出集合不变；`page-visitor.ts` 不 import `commands/*` 或 server/TCP；`page.evaluate` 的 `*InBrowser` 函数保持自包含 |
| 修改 QA 生命周期或模块图守卫 | `packages/qa/src/lifecycle.ts`、`server.ts`、`browser.ts`、`module-graph.ts` | QA 进程/隔离测试、`app/vite.config.ts` 与 `@slidecraft/qa/module-graph` 导入契约、`packages/qa/README.md` |
| 修改公共组件／core API | `packages/core/src/components/`、`packages/core/src/index.ts` | `packages/core/README.md`、`docs/components.md`（及对应子页）、`app/src/showcase/catalog.ts` 与展示站字典 |
| 修改构建或工作区配置 | 根 `package.json`、根 `package-lock.json`、`app/vite.config.ts`、`packages/qa/src/module-graph.ts`、`.github/workflows/pages.yml` | 根 lockfile 同步、普通构建不含 showcase/QA、离线打开 |

## 文档与交付纪律

修改公共 API、Props/Slots、CLI 参数、配置契约或目录职责后，更新受影响的 README、`docs/` 与本文件对应表；只有用户可见界面文案新增或变化时才改语言字典。仓库已跟踪的 HTML 只有 `app/index.html` 与 `examples/external-minimal/index.html` 源码入口模板；未经用户明确要求，不覆盖根目录或其他位置的独立交付 HTML，也不把 `app/dist/` 复制到根目录。
