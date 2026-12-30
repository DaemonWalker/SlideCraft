# 开发规范

## 仓库布局与依赖安装

仓库采用根目录 **npm workspaces** 管理依赖与版本解析：

- 根 `package.json` 为 `private: true`，`workspaces` 为 `["app", "packages/*", "decks/*"]`；根 `package-lock.json` 是唯一锁文件。
- 根 `.npmrc` 指定 npm registry（`https://registry.npmjs.org`）。
- `@slidecraft/core` 位于 `packages/core`，`@slidecraft/qa` 位于 `packages/qa`（`packages/*` 自动纳入 workspaces），npm 将它们链接到根 `node_modules/@slidecraft/` 并在 `node_modules/.bin` 生成 `slidecraft-qa`（含 Windows `.cmd`/`.ps1` shim）。`vue` 在根 `node_modules` 只有一份提升安装。
- `examples/external-minimal` **故意不加入根 workspaces**，在自身目录独立 `npm install`（有自己的 `package-lock.json`），通过 `file:../../packages/core` 和 `file:../../packages/qa` 验证真实外部最小消费方式。
- `examples/external-blueprint` 同样**故意不加入根 workspaces**，是把 `decks/blueprint` 完整复制外置成的独立工程（9 页三语言、独立 `package-lock.json`、独立 `node_modules`），配置了蓝图 `typography` preset、`probes` 测量基线（可提交的 `qa-baseline.json`）与 `snapshot` 快照（`qa-snapshot.json`），用于真实课件形态、`file:` 安装与上游版本升级演练。仓库内 `decks/blueprint` 保留供 `?deck=blueprint` 内置预览。

**首次安装或 lockfile 更新一律在仓库根目录执行 `npm install`（CI 执行 `npm ci`）**，不要在 `app/` 单独生成子 lockfile。Node 版本要求 **`>=22.18`**（原生类型擦除直接运行 `packages/qa/src/*.ts` 与 `@slidecraft/core/vite`，无需预编译 `dist`），本机浏览器为 Microsoft Edge（QA 用 `playwright-core` 驱动）。

## 工作目录与命令

### 根目录脚本

| script | 实际命令与作用 |
| --- | --- |
| `npm run dev` / `npm run dev:showcase` | 交互预览默认示例／展示站（默认端口 7100，占用时顺延；仅人工预览使用，QA 不依赖它） |
| `npm run typecheck:core` | 对 `packages/core` 执行 `vue-tsc --noEmit -p tsconfig.json` |
| `npm run typecheck` | `typecheck:core` ＋ `app` 的 `typecheck`（含 `templates/slides`）＋ `@slidecraft/qa` 的 `tsc --noEmit` |
| `npm run check:content` | `slidecraft-qa content`（根目录默认检查 `decks/demo` 与 `decks/blueprint`） |
| `npm run check:visual` | `slidecraft-qa visual`（默认自动识别 `app/` 为 Vite root；截图 + 溢出/异常/图片 + `reduced-motion` pass） |
| `npm run check:smoke` | `slidecraft-qa smoke`（默认 `app/` 入口的框架交互冒烟） |
| `npm run check:offline` | 先 `npm run build`（普通单文件构建，非 `build:pages`），再 `slidecraft-qa offline --html app/dist/index.html` |
| `npm test` | 先跑 `app` 的 `node --test tests/*.test.mjs`（12 项原测试），再跑 `packages/qa` 的 `node --test --test-concurrency=1 tests/*.test.mjs`（40 项 QA 正/负向、进程、P1 与干净安装测试；合计 52 项） |
| `npm run check` | `npm run typecheck` ＋ `npm run check:content`（快速静态检查，不默认跑全量截图） |
| `npm run build` / `npm run build:pages` | 分别转发到 `app` 的普通课件构建和展示站构建（普通构建末尾保留 `app/dist/index.html` 为课件产物） |

### `app` 与 `packages/*` 脚本

- `app` `check:content` 为 `slidecraft-qa content`（在 `app/` 下运行默认仍检查 `../decks/demo` 和 `../decks/blueprint`；`--entry <path>` 可重复，相对路径以当前工作目录为基准）。兼容脚本 `app/scripts/content-check.mjs`、`app/scripts/check-content.mjs` 保留，分别再导出／调用 `@slidecraft/qa` 的实现。
- `app/scripts/module-graph-guard.ts` 兼容再导出 `@slidecraft/qa/module-graph` 的 `findForbiddenModules` / `moduleGraphGuard` / `findForbiddenHtmlMarkers`，`app/vite.config.ts` 插件用法不变。
- `packages/core` `typecheck`：`vue-tsc --noEmit -p tsconfig.json`。
- `packages/qa` `typecheck`：`tsc --noEmit -p tsconfig.json`；`packages/qa` `test`：`node --test --test-concurrency=1 tests/*.test.mjs`（串行文件执行以控制 Edge 并发与端口/进程断言稳定性）。

### `slidecraft-qa` 命令与参数

直接执行 `npx slidecraft-qa <command>`、`node packages/qa/bin/slidecraft-qa.mjs <command>`，或在课件 `npm scripts` 中调用 `slidecraft-qa`：

| 子命令 | 常用参数 | 说明 |
| --- | --- | --- |
| `content` | `--entry <path>`（可重复）、`--out-dir <dir>`、`--config <file>` | Vite `ssrLoadModule` 加载入口 + 结构校验（ID/语言/`defaultLocale` 必填 `title`/`section`/`messages.title`/字段类型/MessageValue/静态 `density`/资源与 `?attachment` 解析）；不要求三语言齐全或键集合一致 |
| `visual` | `--slides 1,3-5`、`--locales zh-CN,en`、`--no-reduced-motion`、`--typography`/`--no-typography`、`--no-probes`、`--update-baseline`、`--baseline-file <path>`、`--tolerance <px>`、`--root`、`--vite-config`、`--base-url`、`--query`、`--headed`、`--edge-path`、`--out-dir` | 1920×1080 视口 + 运行时注入 capture CSS 隐藏外壳工具栏并固定画布 1:1；只截 `[data-slidecraft-canvas]`；按公开 Hash `#/<n>` 跳页，页数/顺序读运行时 DOM；按 `deck.locales ?? [defaultLocale]` 巡检；默认含独立 `reduced-motion` pass；`typography.enabled`（或 `--typography`）时追加 `phase: 'typography'` pass；配置 `probes` 非空时自动做基线比较（或 `--update-baseline` 更新） |
| `smoke` | `--base-url`、`--root`、`--query`、`--headed`、`--edge-path`、`--out-dir` | 框架交互冒烟：键盘与 Hash 同步、总览/备注/帮助 `dialog[open]` 与 Escape、全屏原生与框架状态分别记录、1280×800 下 16:9 与零溢出、语言选择器键盘与 `data-locale` 切换、图片预览（基于 `button[aria-haspopup="dialog"]` 触发与可见 `dialog[open]`/`getByRole('dialog')` 断言，验证 Escape 与关闭按钮关闭及焦点精确归还触发按钮；无图记 skipped + `image-preview-skipped` info）、CDP 触屏水平滑动翻页与 60px/1.3 比例阈值负向、页序/页数/末页边界 |
| `offline` | `--html <path>`（默认 `dist/index.html`）、`--slides`、`--locales`、`--query`、`--out-dir`、`--edge-path`、`--headed` | **不启动 Vite server、不监听任何 TCP/HTTP 端口**；全新 context `offline: true`，route abort 所有 `http(s)://` 请求并记录 URL，`file://` 遍历全部目标页面×语言，共用 `settlePage()`，检查溢出、图片、异常、console error、外部请求、深链接/键盘与附件受控下载 |
| `sheets` | `--from-dir <dir>`、`--run-visual`、`--no-visual-fallback`、`--columns`（默认 3）、`--rows`（默认 2）、`--per-sheet`（默认 columns×rows）、`--thumb-width`（默认 640）、`--format jpeg\|png`、`--quality`、`--slides`、`--locales`、`--no-locale-group` | 用 QA 自身依赖 `sharp` 把已有 visual 单页 PNG 缩略拼成网格（默认 3×2 六宫格），按 locale 分组避免混语言；带页眉和每格 `#页码 页面ID (locale)` 标签；输出到 `<out-dir>/sheets/` 并生成 `sheets.json` 页码/ID/原图映射。**默认不被 `check:visual` 调用**。有截图时不启动浏览器/server；`--from-dir` 无图直接非零；默认目录无图时自动先跑 visual 兜底（`--no-visual-fallback` 关闭） |
| `probes` | `--slides`、`--locales`、`--root`、`--base-url`、`--query`、`--update-baseline`、`--baseline-file <path>`、`--tolerance <px>`、`--out-dir` | 声明式选择器测量（`toLogicalRect` 同公式转 1920×1080 逻辑坐标），支持 `fields`（top/bottom/left/width/height/right）与 `spacing`（`vertical` = `target.top - other.bottom`，`horizontal` = `target.left - other.right`）以及可选 `pages`（页码或页面 id）。与 JSON 基线按 `probeTolerancePx`（默认 2px）容差比较；超容差报 `probe-baseline-mismatch`（默认 `error` 非零，含 `baseline`/`current`/`delta`）。**只有 `--update-baseline` 改写基线**（失败测量拒绝写入）；选择器找不到报 `probe-selector-not-found` 非零 |
| `snapshot` | `--entry <path>`（单个）、`--file <path>`（默认 `config.snapshot.file` 或 `qa-snapshot.json`）、`--allow <paths>`、`--update` | 用 Vite `ssrLoadModule` 加载解析后的运行时 deck（不启动浏览器），写出 `slideIds` 顺序数组、每页各语言完整 `content`、`messages`、组件 `__file` 相对 cwd 稳定路径、`deck` 元数据与 `allowChanges`；`snapshot` 本身即写快照，`--update` 仅作显式写入标记可用 |
| `verify-snapshot` | `--entry <path>`、`--file <path>`、`--allow <paths>` | **绝不写快照文件**；对比当前 deck 与快照，未被 `allowChanges` 覆盖的页序/文案/`messages`/组件/`deck` 差异报对应 `snapshot-*-changed`（默认 `error` 非零），输出具体 dot-path（如 `content.cover.zh-CN.title`、`slideIds`）与前后摘要；允许路径内差异只写 info `snapshot-allowed-change`。传 `--update`/`--update-baseline` 返回参数错误退出码 2 |

跨命令规则：`--update-baseline` 仅限 `probes`/`visual`；`--update` 仅限 `snapshot`；误传均退出码 2。允许路径匹配器按 `.` 分段：`*` 匹配单段、`**` 匹配任意段数，模式匹配字段路径本身或其任意前缀段（如 `content.*.*.bullets` 命中 `content.cover.zh-CN.bullets.0`）。

通用退出码与报告：`0` 通过；`1` 检查失败或捕获异常（**通过、检查失败、捕获异常都会写报告**）；`2` 参数错误。报告在 `.slidecraft-qa/report.json`（另写 `<command>-report.json`），含 `ok`、`summary`、`issues[]`、`pages[]`、`locales`、`durationMs`、`serverPort` 等；每条 `issue` 含 `severity`（`error`/`warning`/`info`）、`rule`、`phase`（`content`/`visual`/`reduced-motion`/`typography`/`probes`/`smoke`/`offline`/`sheets`/`snapshot`）、`message` 及 `pageId`/`slideId`、`pageIndex`（从 1 开始）、`locale`、`screenshot`（相对路径，如有）、`file`/`path`/`selector`/`suggestion` 等。`error` 必使退出码非零，`warning` 默认不阻断但可由 `rules` 配置升级。终端只输出精简摘要与前几条错误，不刷完整 JSON 或 Base64。

### `slidecraft.qa.config.ts`（QA 专属配置）

放在课件目录根（或用 `--config` 指定），**只能由 QA CLI 在 Node 侧通过 Vite `loadConfigFromFile` 加载**，绝不能被 `src/main.ts`、`src/deck/index.ts` 或页面组件 import：

```ts
export default {
  locales: ['zh-CN'],
  rules: { 'dom-overflow': 'warning', 'reduced-motion-hidden-text': 'error' },
  reducedMotion: { enabled: true, excludeSelectors: [], excludeSlides: [] },
  domOverflow: { enabled: true, severity: 'warning' },
  // P1（全部默认不开启硬失败/不默认执行，除非按下方方式显式配置）：
  typography: {
    // enabled: true, preset: 'engineering-blueprint' // 蓝图可选字阶 profile（400/600/700/800，minFontSize 20，语义 exceptions）
    // 或自定义：enabled: true, allowedFontWeights: [400,600,700], minFontSize: 22, exceptions: ['[data-font-size-exception]'], severity: 'error'
  },
  // baselineFile: 'qa-baseline.json',   // 默认即 qa-baseline.json（放项目内可提交路径，勿放 gitignored 的 .slidecraft-qa）
  // probeTolerancePx: 2,
  // probes: [{ name: 'title-pos', selector: '.slide__title', pages: [2, 4], fields: ['top'], spacing: { selector: '.slide__header', axis: 'vertical' } }],
  // snapshot: { file: 'qa-snapshot.json', allowChanges: ['content.*.*.notes'] },
}
```

字重/字号扫描细节：只检查含直属文本节点的可见元素（跳过 `display:none`、`visibility:hidden`、祖先链 `opacity < 0.05`、零尺寸、`data-qa-ignore` 与 `aria-hidden`），computed `font-size` 即逻辑 CSS px（transform scale 不影响），嵌套相同文本去重只报最具体元素；`exceptions` 匹配元素及其后代豁免 `minFontSize`（除非另设 `exceptionMinFontSize`），但仍检查 `allowedFontWeights`。蓝图 profile 导出名 `engineeringBlueprintTypographyProfile`（`@slidecraft/qa` 根导出），其中 `.architecture-diagram__node-description`（组件内置 SVG 节点 14px 次级说明）作为明确的语义例外列入，并支持用 `data-font-size-exception` 属性标记自定义 18px 编号/短标签。`probes` 的 `pages` 只接受数字/数字字符串/页面 ID 数组（不支持 `'4-5'` 区间串），`spacing` 可传单个对象或数组；找不到目标或 `spacing` 选择器报 `probe-selector-not-found` / `probe-spacing-selector-not-found` 非零退出，`--update-baseline` 遇到测量失败不会改写已有基线。

## AI 自验证闭环：何时跑哪些检查

1. **纯文案／翻译字段修改**：至少 `npm run check`（`typecheck` + `check:content` + 构建由课件脚本约定，独立课件 `check` 已含 `build:offline`）；长文本有溢出风险时追加 `check:visual -- --slides <相关页> --locales <相关语言>`。若任务声明允许改文案，不要用未配置 `allowChanges` 的 `verify-snapshot` 阻挡它；样式保真任务才用 `verify-snapshot`。
2. **页面布局、样式、组件结构或动画修改**：必须跑 `npm run check` 和 `npm run check:visual`（默认含 `reduced-motion` pass；若配置了 `typography`/`probes` 也会一并检查）。只改样式不改文案/页序的任务：开工前建立/确认基线快照，收尾跑 `npx slidecraft-qa verify-snapshot`（不设置或谨慎设置 `allowChanges`）确认文案与页序未变。
3. **框架交互、快捷键、语言选择器、主题外壳改动**：追加 `npm run check:smoke`（含图片预览与触屏滑动；多屏 Window Management、双屏同步、真实副屏弹窗和用户激活仍需有头/实机人工验收）。
4. **交付前或涉及静态资源／`?attachment`／外部 URL 的改动**：必须跑 `npm run check:offline`（先普通单文件构建，再 `file://` 断网检查）。
5. **看结果与 AI 走查顺序**：终端摘要 → `.slidecraft-qa/report.json` → **必须实际看图**：失败项打开 `report.json` 指向的单页 1920×1080 PNG；整体版式走查可显式运行 `npx slidecraft-qa sheets`（或 `npm run check:visual` 后运行它），查看 `.slidecraft-qa/sheets/` 拼图并用 `sheets.json` 回查疑点单页 → 局部 `--slides`/`--locales` 复验 → 最终跑完整命令确认退出码为 0。
6. **基线文件纪律**：`qa-baseline.json`（probes 基线）与用于长期保真的 `qa-snapshot.json` 放在项目内可提交路径（不要放 `.slidecraft-qa/`）。普通比较绝不改写它们；只有确认布局/内容变化为预期、看过截图/差异后，才分别用 `probes --update-baseline` 或 `snapshot` 显式更新，并在提交前审查基线 diff。

## 端口、服务器与进程生命周期规则（硬性要求）

- QA 默认**不预启、不扫描、不猜测**长期 `npm run dev` 服务。`visual`/`smoke`/`content` 在当前 CLI 同一 Node 进程内用 Vite `createServer()` 建临时 server，`server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false }`。注意 Vite 内部 `startServer` 对 `port: 0` 有 `!port` 回退到 5173 的行为，QA 用一次性 `net.createServer().listen(0)` 获取系统空闲端口传给 `server.listen(port)`，再从 `server.httpServer.address()` 读取实际端口；整轮复用一个 server 和一个 browser，按语言建干净 `Context`，`finally` 统一关闭。`content` 的 SSR server 同样用系统分配端口并在 `finally` 关闭。
- 进程与信号所有权完全归 QA：启动 Vite server 后移除 Vite 内部注册的 `process.once('SIGTERM', ...)` 和 `process.stdin.on('end', ...)`（其回调会直接调用 `process.exit()`，会在清理中途杀进程）；`chromium.launch` 设置 `handleSIGINT/handleSIGTERM/handleSIGHUP: false`（否则 Playwright 自己的 SIGINT 监听器会直接退出 130）。QA 自己的 `SIGINT`/`SIGTERM` 监听器调用同一套幂等异步 `cleanup()`（每个 browser/server 只关闭一次并共享关闭 Promise），`process.stdin.pause()`，写报告后让进程自然退出，只有超时兜底计时器才 `process.exit(非零码)`。
- 禁止按端口查 PID、禁止 `taskkill`、禁止杀死“看起来像 Node/Edge”的进程、禁止 spawn 长期 Vite 子进程。Windows 自动化测试中验证信号处理用 `process.emit('SIGINT')` / `process.emit('SIGTERM')`（`process.kill(pid, 'SIGINT')` 在 Windows 不投递信号而是直接终止进程）。
- 外部已有服务只通过显式 `--base-url <url>` 复用：QA 先验证 URL 可达（HTTP 2xx），结束后绝不关闭它；不可达直接非零失败（`base-url-unreachable`），**绝不静默另起端口 fallback**。
- `offline` 全程只用 `file://` 和 `offline: true` context，不监听新 HTTP/TCP 端口（测试用 `--import` net 守卫直接禁止 `net.Server.prototype.listen` 并跑通）。
- `sheets` 在 `--from-dir` 或默认截图目录已有 PNG 时纯 Node（`sharp`）处理，不启动浏览器或 Vite server；`snapshot` / `verify-snapshot` 不启动浏览器，只用 Vite `ssrLoadModule` 临时 server 加载模块并纳入 `runSession` 统一 `finally`/信号清理（`snapshot` 的 `--update` 只写显式指定的快照文件）。新增 `sharp` 只声明在 `packages/qa` 的 `dependencies`，根 `package-lock.json` 已同步，`file:` 外部安装同样可用。
- Edge 定位顺序：`--edge-path` / `SLIDECRAFT_EDGE_PATH` 显式路径（不存在即非零失败，不回退）→ `channel: 'msedge'` → 常见安装路径回退；找不到输出中文配置提示并非零退出。显式 `--edge-path` 不存在时用于负向测试，验证 server 已启动后 browser 失败仍完整释放端口并写报告。

## `@slidecraft/core` 公共 API 与源码导出模式

- **源码导出**：`exports["."]` -> `./src/index.ts`，内部引用 `.ts` 和 `.vue` 源文件；`./vite` -> `./src/vite.ts`（导出 `attachmentLimits` 与 `AttachmentLimitsOptions`，内部显式 `.ts` 后缀兼容 Node 原生类型擦除）。core 无预构建 `dist`。
- **消费方要求**：使用 `@vitejs/plugin-vue`，配置 `resolve: { dedupe: ['vue'] }` 保证共享单一 Vue 实例。独立 `file:` 外部课件只 dedupe `'vue'`，**不强 dedupe `'@lucide/vue'`**（`@lucide/vue` 是 core 的普通 dependency，npm 在仓库外安装 symlink 包时可能把它放在 core 旁而非消费方根目录，强 dedupe 会导致 Rollup 解析失败；`vue` dedupe 已保证 `@lucide/vue` 内部引用的 `vue` 指向同一实例）。
- **样式**：`createSlideCraftApp()` 自动导入 `global.css` 和 `engineering-blueprint.css`；样式子路径也可单独引用。
- **公共导出**（`packages/core/src/index.ts`）：`createSlideCraftApp`、`defineDeck`、`defineSlide`、`DeckSlide`、`Slide`、`SlideViewport`、`LanguagePicker`、全部布局与内容组件、`useSlideI18n`、`useI18n`、`useDeckContent`、`useReducedMotion`、`registerDeckMessages`、`getDeckDefaultLocale`、`getDeckLocales`、`getDeckMessageRoot` 及全部类型。
- **禁止深层导入**：`decks/*`、`templates/*`、`examples/*` 和 `app/src/showcase/` 中的页面与示例一律只从 `@slidecraft/core` 导入（自动化测试扫描）。课件同样不得 import `@slidecraft/qa` 或 `slidecraft.qa.config.ts`。

## 包边界与模块图保护

- `packages/core` 的 `package.json` 与源码均不得依赖或 import QA、Playwright、`decks/*`、`app/`、`ShowcaseApp`。
- `@slidecraft/qa` 声明自身 `dependencies["playwright-core"]`，禁止引用外部 `.qa/node_modules` 绝对路径 `createRequire`；QA 不 import core 运行时代码（内容检查走 Vite SSR 加载课件入口与 `@slidecraft/core/vite`，浏览器检查走 URL）。
- 生产最小 DOM 测试契约（§7.2）由 core 天然输出，不含任何 QA 代码：`data-slidecraft-canvas`（画布）、`data-slide-id`（`DeckSlide` 透传到页根元素）、`.app-shell` 上的 `data-locales` / `data-default-locale` / `data-slide-count`、工具栏/导航按钮的 `data-action`、页码计数器 `data-testid="slide-counter"`、语言选项已有的 `data-locale`。核心源码另有 `aria-expanded`、`role="combobox"` 和原生 `<dialog>`。
- 生产隔离由三层验证：
  1. Vite `moduleGraphGuard()`（来自 `@slidecraft/qa/module-graph`）在 `generateBundle` 检查 `this.getModuleIds()` 和 chunk `modules`，拒绝 `packages/qa/`、`@slidecraft/qa`、`playwright`/`playwright-core`、`installQaBridge`、`slidecraft.qa.config`、QA fixtures（普通构建额外拒绝 `src/showcase/`），并检查生成的 `.html` 资产不含 QA Bridge 标记或 `playwright-core` 等特征字符串。
  2. `npm test` 与 QA 测试真实执行 Vite 构建到临时目录并断言模块图、HTML 特征字符串和单一 Vue 运行时模块；负向测试模拟运行时引用 QA 标记模块和 `slidecraft.qa.config.ts` 断言构建抛错失败。
  3. core 静态依赖扫描确认无 QA/Playwright 声明或导入。

## 代码风格

- Vue SFC 使用 `<script setup lang="ts">` 和 Composition API；TypeScript 严格模式。
- 2 空格缩进、单引号、不加分号（与现有仓库风格一致）；Node-only QA 源码为 `.ts` 原生类型擦除可执行子集（相对导入带 `.ts` 后缀，不使用 `enum`/参数属性），通过 `tsc --noEmit` 检查。
- 页面独有样式放在 SFC `<style scoped>`；跨组件复用 `global.css` 主题变量；图标用 `@lucide/vue`，不引远程图标或字体。
- 弹层优先原生 `dialog`；语言选项保持 `data-locale` 属性；交互动效尊重 `prefers-reduced-motion` 或提供 `data-qa-ignore` 语义标注（仅限交互步骤有意隐藏的内容）。

## 常见修改入口

| 任务 | 主要文件 | 还需检查 |
| --- | --- | --- |
| 修改页面结构 | `decks/<deck>/slides/<id>/Slide.vue` 与 `index.ts`（或外部课件 `src/deck/...`） | 启用语言排版、溢出、`@slidecraft/core` 导入、`check:content` 与 `check:visual` |
| 新增或排序页面 | 新建 `slides/<id>/` ＋ 课件入口 `slides` 数组 | `id` 唯一且不含点、页数由运行时 DOM 读取无需改 QA |
| 修改内容检查规则 | `packages/qa/src/content-check.ts`（`app/scripts/` 为兼容包装） | `packages/qa/tests/content-and-graph.test.mjs`、`app/tests/content-check.test.mjs` |
| 修改 QA 浏览器检查/生命周期 | `packages/qa/src/commands/*`、`lifecycle.ts`、`browser.ts`、`server.ts`、`settle.ts` | `packages/qa` typecheck、`packages/qa/tests/*` 全部正负向与进程测试、`packages/qa/README.md` |
| 修改公共组件／core API | `packages/core/src/components/`、`src/index.ts`、`packages/core/package.json` | 公共导出类型、`packages/core` typecheck、展示站、`docs/components.md` 与模块图测试 |
| 修改构建或工作区配置 | 根 `package.json`、根 `package-lock.json`、`app/vite.config.ts`、`packages/qa/src/module-graph.ts`、`.github/workflows/pages.yml` | 根 lockfile 同步、离线打开、普通构建无 showcase/QA |

## 修改后的最低验证

1. 根目录 `npm run typecheck`、`npm run check:content`、`npm test`、`npm run check` 退出码 0。
2. 根目录 `npm run build:pages` 通过后再执行 `npm run build`，保证最后留在 `app/dist/index.html` 的是普通课件产物（模块图与 HTML 字符串守卫通过）。
3. 运行 `npm run check:visual`（demo 三语言）以及需要时的 `?deck=blueprint` visual/smoke、`npm run check:offline`（demo 离线），确认无新增 `data-overflow`、`pageerror`、`[SlideCraft]` 溢出警告或外部请求；浏览器中有失败项时打开截图实看。
4. 涉及 `file:` 安装链路时验证 `examples/external-minimal` 独立 `npm install` 及全部 QA scripts；涉及外部包依赖改动时可在仓库外干净临时目录做一次 `npm install` 复验（QA 测试已自动化该场景）。
5. 更新受影响的 README、`docs/`、相关 `AGENTS.md` 和必要的语言字典；临时 server、context、browser 都必须在 `finally` 关闭，确认无残留进程与端口；不执行未授权的 `git commit`／`git push`。

仓库当前已跟踪的 HTML 为 `app/index.html` 和 `examples/external-minimal/index.html` 源码入口模板；如果用户在根目录或其他位置放置了独立交付 HTML，除非用户明确要求，不要覆盖它们，也不要把 `app/dist/` 产物复制到根目录。
