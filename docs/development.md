# 开发规范

## 仓库布局与依赖安装

- 根 `package.json` 为 `private: true`，`workspaces` 为 `["app", "packages/*", "decks/*"]`；根 `package-lock.json` 是唯一锁文件。首次安装或 lockfile 更新一律在根目录执行 `npm install`（CI 执行 `npm ci`），不要在 `app/` 单独生成 lockfile。
- Node 要求 **`>=22.18`**（`core` 与 `qa` 的 `engines.node` 均保持 `>=22.18`）。自 `0.2.0` 起 `@slidecraft/core` 与 `@slidecraft/qa` **以预构建 `dist` 分发**：包入口、`bin` 与 `./vite` 均加载编译后的 ESM JS 和 `.d.ts`，消费方无需原生类型擦除运行 `node_modules` 内的 `.ts`，也不需要 `allowImportingTsExtensions`。仓库内部分 `.mjs` 单测仍由 Node 原生 strip-only 直接 import `packages/qa/src/*.ts` 与 core 纯 `.ts` 模块，因此源码仍保留可擦除 TS 约定。QA 使用 `playwright-core` 驱动本机 Microsoft Edge。
- `examples/external-minimal` 和 `examples/external-blueprint` **故意不加入根 workspaces**，在各自目录独立 `npm install`，通过 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，验证真实外部消费方式。`external-blueprint` 还启用了蓝图 `typography`、`probes` 基线和 `snapshot`。

## 工作目录与命令

### 根目录脚本

| script | 实际作用 |
| --- | --- |
| `npm run build:packages` | **强制串行重建** `packages/core/dist` 与 `packages/qa/dist`（`node scripts/build-packages.mjs --force`）；修改 core/QA `src` 后或 tarball 打包前使用 |
| `npm run dev` / `npm run dev:showcase` | 人工预览默认课件（默认 7100，占用顺延）／展示站；QA 不依赖它（`pre*` 先确保包 `dist` 新鲜） |
| `npm run typecheck` | core `vue-tsc`（源码 `tsconfig.json`）+ `app`（含 `templates/slides`，类型解析到 core `dist/index.d.ts`）`vue-tsc` + QA `tsc --noEmit`（`tsconfig.json`） |
| `npm run typecheck:core` | 仅对 `packages/core` 源码执行 `vue-tsc --noEmit`（无 `pre` 钩子，用于纯源码类型检查） |
| `npm run check:content` | `slidecraft-qa content`（bin → `dist/cli.js`），默认检查 demo 与 blueprint |
| `npm run check:visual` | `slidecraft-qa visual`（截图、溢出、异常、图片与默认 `reduced-motion` pass） |
| `npm run check:smoke` | `slidecraft-qa smoke`（框架交互冒烟） |
| `npm run check:offline` | 先普通 `npm run build`，再对 `app/dist/index.html` 执行 `slidecraft-qa offline` |
| `npm run test:unit` | core `test:unit`（全部 `tests/*.test.mjs`）+ QA `test:unit`（仅 `tests/*-unit.test.mjs`），纯 Node／Vite SSR，不用本机 Edge、不访问外网 |
| `npm test` | 依次执行 core `npm test` + app `npm test` + QA `npm test` 的全部测试 |
| `npm run check` | `typecheck` + `check:content`（内部两步各自经 hash-skip 确保 dist 一次） |
| `npm run build` / `npm run build:pages` | 普通课件构建／展示站构建（各自内部先跑一次 typecheck），均写 `app/dist/index.html`；最后需要课件时务必再跑一次 `npm run build` |

**包构建与新鲜度编排**：

- `packages/core` `npm run build`（`packages/core/scripts/build.mjs`）：先 `vue-tsc -p tsconfig.build.json` 产出声明到临时目录 `.d.ts-tmp`（用完删除），再用 Vite library mode（`@vitejs/plugin-vue`）产出 ESM `dist/index.js` 与汇总 CSS `dist/style.css`（external `vue`、`@lucide/vue`），在 `dist/index.js` 顶部补带浏览器环境守卫（`window`/`document`/`matchMedia`）的动态 `import('./style.css')`（不能写顶层静态 CSS import：tarball 安装后 Vite SSR 会把 core external 成 Node 原生 ESM import，Node 无法加载 `.css` 扩展名；动态导入在 Node/SSR 模块加载期不执行，而在消费方 Vite 构建时仍被静态解析并内联/预加载 CSS）；把 `global.css` 与 `themes/engineering-blueprint.css` 原样拷到 `dist/styles/...`；把声明整理到 `dist` 并将 `.d.ts` 中 `.ts` 相对说明符改写为 `.js`、无后缀相对说明符补 `.js`；最后用 `tsc -p tsconfig.vite.json` 编译 `dist/vite.js` + `dist/vite.d.ts` 并再次扫描确认 JS/`.d.ts` 无 `.ts` 模块说明符残留。`prepack` 调 `npm run build`。
- `packages/qa` `npm run build`（`tsc -p tsconfig.build.json && node scripts/postbuild.mjs`）：输出 `dist/**/*.js` + `.d.ts` + `.map`。TS 5.7 的 `rewriteRelativeImportExtensions` 只改写 `.js` 不改写 `.d.ts`，因此 `postbuild.mjs` 统一改写 `.d.ts` 中 `.ts` 说明符并校验 JS/`.d.ts` 无残留。`typecheck` 仍走 `tsconfig.json`（`noEmit: true`）。
- 根 `scripts/build-packages.mjs` 默认模式计算各包 `src`/`scripts`/`package.json`/`tsconfig*` 的内容 SHA-256，与 `node_modules/.cache/slidecraft-packages/` 中的戳记比对并检查关键产物存在，**未变化且产物齐全时直接跳过**（几十毫秒）；变化时依次 `npm run build --workspace ...`。根脚本在 `dev`、`typecheck`、`check:content`、`check:visual`、`check:smoke`、`check:offline`、`test`、`test:unit`、`build`、`build:pages` 上挂了幂等 `pre*` 钩子（`check` 内部两步各命中一次缓存跳过，不会重复全量构建）；`packages/core`、`packages/qa`、`app` 自身也配了 `pretest`（QA/core 另有 `pretest:unit`），因此 `cd packages/qa && npm test` 单独跑也不会缺 `dist`。`dist/` 已在根 `.gitignore` 忽略，不进 git 追踪。CI 在 `npm ci` 后显式执行一次 `npm run build:packages`。

各包内部脚本见 `app/package.json`、`packages/core/package.json` 和 `packages/qa/package.json`：

- **core 测试分层**：`packages/core` 的 `test` 与 `test:unit` 都是 `node --test tests/*.test.mjs`，全部是纯 Node／Vite middleware SSR 测试（i18n 引擎与回退、组件内置 label/aria、快捷键、触屏、导航、presenter 协议／计时／会话状态机、自动密度、SVG 几何、代码／JSON 高亮、props 契约），无浏览器、无网络。
- **app 测试**：`node --test tests/*.test.mjs`，覆盖 content 检查 API 与正式 CLI、AST 包边界与真实 Vite 构建模块图守卫、`DeckSlide` 模板编译渲染；直接 import `@slidecraft/qa/content`、`@slidecraft/qa/module-graph`，CLI 测试 spawn `packages/qa/bin/slidecraft-qa.mjs content`。
- **QA 测试分层**：`test:unit` 为 `node --test --test-concurrency=1 tests/*-unit.test.mjs`；新增纯单测必须命名为 `tests/*-unit.test.mjs` 才会进入该快测集合（`test:unit` 不执行 tarball 安装测试）。完整 `test` 为 `node --test --test-concurrency=1 tests/*.test.mjs`：按 glob 串行跑全部测试文件（每个文件一次），覆盖纯单测、本机 Microsoft Edge 浏览器测试、`process-lifecycle.test.mjs`（全系统无头 Edge 计数与固定端口预占，因此串行且**不要同时并行跑两套完整 QA 测试**）、`production-install.test.mjs`（临时目录 `file:` 干净安装，访问公网 npm registry，安装超时 240s／整测 600s）以及 `tarball-install.test.mjs`（仓库外 `.tgz` tarball 干净安装，安装超时 600s、整测超时 900s，含 content/visual/offline/vite build 与非 `noEmit` 类型编译）。`npm test` 不是轻量离线命令。
- **已删除的 `app/scripts/`**：`app/scripts/content-check.mjs`、`check-content.mjs`、`module-graph-guard.ts` 及整个目录已删除，`app/tsconfig.json` 也不再 include `scripts/**/*.ts`。`app/vite.config.ts` 直接从 `@slidecraft/qa/module-graph` 导入 `moduleGraphGuard`。
- **content 检查入口**：正式 CLI 统一为 `slidecraft-qa content`（`runCli(['content', ...])`，bin 包装加载 `../dist/cli.js`）。`runContentCli` 仍从 `content-cli.ts` 经 `@slidecraft/qa/content` 导出但已标 `@deprecated`，只是转调 `runCli` 的薄包装（`--help` 输出主帮助并以 0 退出，非法参数退出码为 2）。
- **`checkDeckContent` 的 root 与 fs.allow**：`cwd` 取 `options.cwd ?? process.cwd()`；Vite `root` 在显式传 `options.root` 时按 `cwd` 解析，否则等于 `cwd`（**不是**默认 `REPO_ROOT`）。临时 Vite server 的 `server.fs.allow` 包含 root、`cwd`、entry 所在目录、`os.tmpdir()` 与 `findCoreRoot()`（解析 `@slidecraft/core/package.json` 所在真实目录，不依赖目录名 `'core'`）的精确目录（含 realpath 变体），不再默认放整个上游仓库根。`createContentCheckServer` 与 `startQaServer` 的 `vite`、`@vitejs/plugin-vue`、`@slidecraft/core/vite` 及 `loadQaConfig` 的 `loadConfigFromFile` 均经 `src/resolve-peer.ts` 优先从消费工程 `cwd` 解析 ESM 入口（失败回退 QA 上下文，仍失败报 `qa-peer-missing`；`createRequire` 仅允许出现在 `resolve-peer.ts`，单测已断言）。CLI `content` 无 `--entry` 时默认入口解析见 `packages/qa/src/commands/content.ts`：优先 `<cwd>/src/deck/index.ts` 或 `<cwd>/index.ts` + `slides/`，仅 `<cwd>` 的 `package.json` `name === 'slidecraft-workspace'` 时回退 demo + blueprint，其他目录回退 `[<cwd>/src/deck/index.ts]` 让缺失模块明确报错。公开 `REPO_ROOT` 等常量保留导出兼容（向上找 `slidecraft-workspace` 包根，找不到时取 QA 包目录）。

CI 与 Pages 工作流（均为 `ubuntu-latest`、Node 24，先 `npm ci` 再 `npm run build:packages`）：

- `.github/workflows/ci.yml`（`pull_request` / `push`）：`npm ci` → `npm run build:packages` → `npm run typecheck` → `npm run test:unit` → `npm run check:content` → `npm run build` → `node scripts/verify-tarball-consumer.mjs --no-browser`（非 Edge tarball 冒烟：仓库外临时目录 `npm pack` + 安装 `.tgz`、非 symlink、非 `allowImportingTsExtensions` 且非 `noEmit` 的 `vue-tsc`/`tsc`、`content` SSR 烟测、`vite build`、LF 与 `.d.ts` 校验；CI 的 ubuntu 无本机 Edge，不在该 job 跑 `visual`，完整含 Edge 的 tarball 测试由本地/带 Edge 环境 `npm test` 的 `tarball-install.test.mjs` 执行）。
- `.github/workflows/pages.yml`：`npm ci` → `npm run build:packages` → `npm run typecheck` → `npm run test:unit` → `npm run check:content` → `npm run build:pages --workspace slidecraft-vue` → 上传 `app/dist`（每个 job 独立 `app/dist`，Pages 产物不混作普通离线课件交付）。

**SemVer、CHANGELOG 与行尾纪律**：`@slidecraft/core` 与 `@slidecraft/qa` 联动 bump 版本（QA 的 peer `@slidecraft/core` range 同步 `^X.Y.0`），每次公共契约或 QA 契约变更的 PR 同步更新两包 `CHANGELOG.md`；0.x 阶段破坏性调整放在 minor 位并在 `packages/core/MIGRATION.md` 单列迁移步骤。发布时由维护者在合入后单独打 `git tag vX.Y.Z`（如 `v0.2.0`），功能 PR 内不执行 commit/tag。根 `.gitattributes` 规定 `* text=auto eol=lf` 及图片/字体 `binary`；维护者首次提交时用独立格式化提交执行 `git add --renormalize .`（`npm pack` 从工作区打包，仓库源码当前全部为 LF）。

### QA CLI 与配置

`slidecraft-qa` 支持 `content`、`visual`、`smoke`、`offline`、`sheets`、`probes`、`snapshot` 和 `verify-snapshot`：

- 完整命令参数、报告字段与退出码见 [`packages/qa/README.md`](../packages/qa/README.md)。
- `sheets`、`typography`、`probes` 和 `snapshot` 的详细配置契约见 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md)。
- 基础与高级配置的汇总示例也在 QA README 中。`slidecraft.qa.config.ts` 只能由 QA CLI 在 Node 侧加载，课件入口、页面组件或 `index.html` 不得 import 它。
- CLI 参数预检失败（退出码 `2`，`cli-args-invalid`）与配置文件加载/schema 失败（退出码 `1`，`qa-config-invalid`）都会在 session 前写本轮 `ok: false` 失败报告覆盖 `<outDir>/report.json`（command 合法时含 `<command>-report.json`），不会残留旧 PASS 报告；报告含每次 session 唯一的 `runId`，`visual` 另有 `coverage` 记录每语言实测/未测页码，`summary.pagesChecked` 保持原公式（排除 `reduced-motion`/`typography`/`sheets` 行）。
- `preset: 'strict'`（`strictRules` 从 `packages/qa/src/index.ts` 根 barrel 导出）把 `console-error`/`dom-overflow`/`settle-timeout`/`slidecraft-warning`/`message-key-invalid`/`text-clipped`/`svg-text-overlap` 共 7 项设为 `error`，合并优先级为 `config.rules` 单项 > `strict` > 子配置传入 severity > 默认，且不自动开启 `typography.enabled`。外部真值 `expectedSlides`/`expectedDeckId` 与 `requireNotes` 也已纳入 `validateQaConfig`；所有程序化 `run*Command` 都由 `runSession` 在 body 前统一执行 `validateQaConfig`，失败发 `bypassRules` 的 `qa-config-invalid`、写 `ok: false` 报告返回 `1`。`reducedMotion`/`domOverflow`/`typography`/`sheets` 子字段与 `rules` 取值同样受 schema 类型/值域约束；`sheets` 的 `columns`/`rows` 限 `1..8`、`perSheet` 限 `1..columns×rows`，CLI 对应 flag 越界在预检直接 exit `2` 写 `cli-args-invalid` 报告。
- `config.rules` 的键必须通过 `validateQaConfig` 的 `KNOWN_RULE_NAMES`（定义在 `packages/qa/src/config.ts`）校验，未知规则名报 schema 错误并给编辑距离最近的合法 rule 名建议。**新增任何 QA issue rule（含 `bypassRules` 规则、`QaSetupError.code` 或动态 rule 分支）时必须同步登记到 `KNOWN_RULE_NAMES`**，并在 `packages/qa/README.md` 规则表登记默认严重度与是否 `bypassRules`；`qa-exception` 为不可屏蔽的 `bypassRules` `error`，`phase` 取 session 当前 `setPhase` 的 phase。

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

- `@slidecraft/core` 预编译 `dist` 导出：`exports["."]` 为 `{ types: "./dist/index.d.ts", default: "./dist/index.js" }`，`"./vite"` 为 `dist/vite.d.ts` + `dist/vite.js`，公开样式子路径 `./styles/global.css` 与 `./styles/engineering-blueprint.css` 指向 `dist/styles/` 下原样 CSS，另导出 `./package.json`。`@slidecraft/qa` `exports` 同样指向 `dist`（`.`、`./content`、`./module-graph`），`bin` 为薄包装 `bin/slidecraft-qa.mjs`。消费方使用 `@vitejs/plugin-vue`（编译课件自身 SFC）并配置 `resolve.dedupe: ['vue']`（`file:` 软链仍必需；tarball 真实目录下同样安全）。独立外部 `file:` 课件**不要强 dedupe `'@lucide/vue'`**；原因与 Vite 示例见 [`packages/core/README.md`](../packages/core/README.md) 与 [`docs/deployment.md`](deployment.md)。
- **外部消费方 tsconfig**：core 与 QA 的 `dist` 产物（含 `.d.ts`）内部相对说明符已全部改写为 `.js` 或指向 `*.vue.d.ts` 的 `.vue`，外部消费工程**无需** `"allowImportingTsExtensions": true`（普通 `tsc` 非 `noEmit` 也可编译引用 core 类型的纯 `.ts` 文件，无 TS5097）。仓库根与 `app` 自身的 `tsconfig.json` 因直接包含仓库内源码保留原有设置；两个外部示例 `tsconfig.json` 已移除 `allowImportingTsExtensions`。
- **导入边界**：页面、模板和展示站的浏览器代码从 `@slidecraft/core` 公共入口（运行时/组件/类型/课件 API）或其公开样式子路径导入；`vue`（含 `vue/jsx-runtime`）与 `@lucide/vue` 允许直接裸导入。禁止 `@slidecraft/core/src/...`、`@slidecraft/core/components/...` 深路径及浏览器代码导入 `@slidecraft/core/vite`（`attachmentLimits` 与 `@slidecraft/qa/module-graph` 只在 `vite.config.ts` 等 Node 构建配置中使用）。`app/src` 相对导入只允许落在 `app/src` 或 `decks/<课件>`；展示站新增拆分模块必须放在 `app/src/showcase/` 内（`moduleGraphGuard` 依赖路径含 `/src/showcase/` 与 `ShowcaseApp.vue` 识别展示站模块）。
- `packages/core` 不依赖课件、`app/`、Showcase、QA 或 Playwright；QA 不静态 import core 运行时代码（content 检查通过 Vite `ssrLoadModule('@slidecraft/core')` 加载公共入口做 SSR 烟测，浏览器检查只通过 http/file URL 操作课件）。
- 生产隔离与边界测试：Vite `moduleGraphGuard()`（`app/vite.config.ts` 从 `@slidecraft/qa/module-graph` 直接导入，无 `app/scripts/` 包装）在 `generateBundle` 拒绝 QA／Playwright／QA 配置以及普通构建下的 showcase 模块，并检查 HTML 特征字符串（按模块 id 中的 `/packages/qa/`、`@slidecraft/qa`、`playwright` 等识别，与 core 是否为 `dist` 无关）。`app/tests/package-boundaries.test.mjs` 用 TypeScript AST 提取真实 import（忽略模板字符串代码示例与 SFC 非 `<script>` 文本），扫描 `packages/core/src`（源码反向依赖规则）、动态枚举含源码的 `decks/*` 与两个外部示例 `src`、`templates/slides`、`app/src`，并校验 core/QA `package.json` 的 `exports`/`bin` 目标存在（要求对应 `dist` 已构建）且 `files` 非空；真实 Vite 构建模块图测试断言包含预构建 core dist 入口与 `decks/demo`、不含 showcase/QA 且 Vue 运行时唯一。
- QA 读取的稳定 DOM 契约由 core 直接输出：`[data-slidecraft-canvas]`、页根 `data-slide-id`、`.app-shell` 的 `data-locales`/`data-default-locale`/`data-deck-id`/`data-slide-count`、按钮 `data-action`、`data-testid="slide-counter"` 与语言项 `data-locale`，无需任何运行时 QA Bridge。

## 代码风格

- Vue SFC 使用 `<script setup lang="ts">` 和 Composition API，TypeScript 严格模式。
- 2 空格缩进、单引号、不加分号。
- **`.ts` 后缀 import 规则（按目录区分）**：
  - `packages/qa/src`：保持 Node >=22.18 原生 strip-only 类型擦除可直接执行的 TS 子集（供仓库内 `.mjs` 单测直接 import `src/*.ts`），所有相对 import（含 `import type` 与动态 import）都带显式 `.ts` 后缀，禁用 `enum`、参数属性、`namespace` 等不可擦除语法，通过 `tsc --noEmit`（`verbatimModuleSyntax`）检查；构建时 `tsconfig.build.json` 以 `allowImportingTsExtensions: false` + `rewriteRelativeImportExtensions: true` 产出 `dist/*.js`（`.js` 与经 postbuild 后的 `.d.ts` 中说明符均为 `.js`）。新增消费方 peer 解析只允许放在 `resolve-peer.ts` 使用 `createRequire`。
  - `packages/core/src`：默认 Bundler 风格无后缀相对 import（如 `./core/types`、`../i18n`、`./slideContext`）。**只有**需要被 Node 原生 ESM 不加打包解析直接加载的相对**值** import 使用显式 `.ts` 后缀：一是被 Node `.mjs` 单测直接 import 的自包含纯 `.ts` 模块链（如 `deckNavigation.ts`、`deckShortcuts.ts`、`swipe.ts`、`presenterProtocol.ts`、`presenterSessionMachine.ts`、`presenterTimer.ts`、`slideMeasurement.ts`、`sequenceLayout.ts`、`architectureText.ts`，以及引用它们的模块中的对应依赖边），二是共享纯工具（如 `i18n/index.ts`、`i18n/messageUtils.ts`、`runtime/useSlideI18n.ts` 中的特定值 import）。这些纯模块严格只用可擦除 TS，类型导入用 `import type`，类型再导出用 `export type`。`packages/core` 经 Vite/`@vitejs/plugin-vue` 预编译到单文件 `dist/index.js`、经 `vue-tsc` + 后处理生成 `dist/**/*.d.ts`，因此源码里的 `.ts` 后缀不会泄漏给消费方。
  - 新增被 Node `.mjs` 测试直接 import 的 core 纯函数模块时，保持其整个运行时依赖链无 Vue/DOM 副作用且值 import 带 `.ts` 后缀，确保 `node --test` 无需 Vite 即可加载。
- QA 中传给 `page.evaluate` 的浏览器内 `*InBrowser` 函数必须完全自包含：不引用模块顶层常量、辅助函数或导入绑定（序列化进浏览器后这些引用不存在），所需参数通过函数入参传入。
- 页面独有样式放在 SFC `<style scoped>`；跨组件样式复用 `global.css` 主题变量；图标用 `@lucide/vue`，不引远程图标、字体或脚本。
- 弹层优先原生 `<dialog>`；语言选项保留 `data-locale`；交互动效尊重 `prefers-reduced-motion`（`data-qa-ignore` 仅限交互步骤有意隐藏的语义内容）。

## 常见修改入口

| 任务 | 主要文件 | 还需同步检查 |
| --- | --- | --- |
| 修改现有页面结构或文案 | 现存页面路径 `decks/<deck>/slides/<id>/Slide.vue`（新建页面首选 `<PageName>Slide.vue`）与同目录 `index.ts`（外部课件在 `src/deck/...`） | 各启用语言排版、`check:content` 与对应 visual |
| 新增或排序页面 | 新建 `slides/<id>/<PageName>Slide.vue` + 同目录 `index.ts` + 课件入口 `slides` 数组 | `id` 非空、唯一且不含 `.`；页序只改 `slides`；若坚持用 `Slide.vue` 须用 `import { Slide as SlideLayout }` 或显式 `import { Slide }` |
| 修改内容检查规则或 CLI | 实现在 `packages/qa/src/content-check/`（`rules.ts`/`static.ts`/`ssr-smoke.ts`/`server.ts`/`format.ts`/`check.ts`）与 `packages/qa/src/commands/content.ts`；顶层 `content-check.ts` 只是保持公共导出不变的薄 facade；CLI 统一走 `src/cli.ts` 的 `runCli` | `packages/qa/tests/`（纯单测命名 `*-unit.test.mjs`）、`app/tests/content-check.test.mjs`、`packages/qa/README.md` |
| 修改 probes、页面遍历或导航恢复 | `packages/qa/src/probes/`（顶层 `probes.ts` 为薄 facade）、`src/page-visitor.ts`、`src/page-signals.ts`、`src/navigation-recovery.ts` | `probes.ts` facade 导出集合不变；`page-visitor.ts` 不 import `commands/*` 或 server/TCP；`page.evaluate` 的 `*InBrowser` 函数保持自包含 |
| 修改 QA 生命周期或模块图守卫 | `packages/qa/src/lifecycle.ts`、`server.ts`、`browser.ts`、`module-graph.ts` | QA 进程/隔离测试、`app/vite.config.ts` 与 `@slidecraft/qa/module-graph` 导入契约、`packages/qa/README.md` |
| 新增 QA issue 规则或修改规则严重度/白名单 | `packages/qa/src/config.ts`（`KNOWN_RULE_NAMES`）、发出该 rule 的模块 | `validateQaConfig` 未知键校验（漏登记会导致用户 `rules` 配置报错）、`pr1-report-unit.test.mjs`、`packages/qa/README.md` 规则表 |
| 修改公共组件／core API | `packages/core/src/components/`、`packages/core/src/index.ts` | `packages/core/README.md`、`docs/components.md`（及对应子页）、`app/src/showcase/catalog.ts` 与展示站字典 |
| 修改构建或工作区配置 | 根 `package.json`、根 `package-lock.json`、`app/vite.config.ts`、`packages/qa/src/module-graph.ts`、`.github/workflows/pages.yml` | 根 lockfile 同步、普通构建不含 showcase/QA、离线打开 |

## 文档与交付纪律

修改公共 API、Props/Slots、CLI 参数、配置契约或目录职责后，更新受影响的 README、`docs/` 与本文件对应表；只有用户可见界面文案新增或变化时才改语言字典。仓库已跟踪的 HTML 只有 `app/index.html` 与 `examples/external-minimal/index.html` 源码入口模板；未经用户明确要求，不覆盖根目录或其他位置的独立交付 HTML，也不把 `app/dist/` 复制到根目录。
