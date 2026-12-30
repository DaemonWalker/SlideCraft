# @slidecraft/qa

SlideCraft 的官方 Node.js 侧质量检查包（**绝不进入浏览器运行时或离线 `dist/index.html`**）。通过 `playwright-core` 驱动本机 Microsoft Edge，在进程内通过 Vite Node API 创建临时开发服务器或断网打开 `file://` 单文件构建产物执行检查。

## 安装、依赖与 bin

- 包入口：`@slidecraft/qa`（源码 `.ts` 导出，要求 **Node.js 22.18+**，无需预编译 `dist`，通过 `file:` 符号链接安装后可直接运行）。
- CLI bin：`slidecraft-qa`（`./bin/slidecraft-qa.mjs`，npm 安装后自动生成 POSIX shim 与 Windows `.cmd`/`.ps1` shim）。
- 运行时硬依赖（声明在本包自身 `dependencies`）：
  - `playwright-core`（不使用完整 `playwright` 包，不下载 Chromium，驱动本机 Edge）；
  - `sharp`（用于 `sheets` 纯 Node 拼图，自带 libvips 预编译二进制，不需要 Python/Pillow，也不使用外部 `.qa/node_modules` 绝对路径 `createRequire`）。
- `vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue` 作为 optional `peerDependencies` 从消费课件项目依赖中解析。新增运行时代码全部位于 `src/`，`package.json` 的 `files` 覆盖 `bin`、`src`、`templates`、`docs`、`README.md`。

在独立课件 `package.json` 中：

```json
{
  "devDependencies": {
    "@slidecraft/qa": "file:../SlideCraft/packages/qa"
  }
}
```

## 命令一览

```bash
slidecraft-qa content         [--entry <path> ...] [--out-dir <dir>] [--config <file>]
slidecraft-qa visual          [--root <dir>] [--base-url <url>] [--slides 1,3-5] [--locales zh-CN,en]
                              [--no-reduced-motion] [--typography | --no-typography] [--no-probes]
                              [--update-baseline] [--baseline-file <file>] [--tolerance <px>]
slidecraft-qa smoke           [--root <dir>] [--base-url <url>] [--query "?..."] [--headed]
slidecraft-qa offline         [--html <dist/index.html>] [--slides ...] [--locales ...] [--query ...]
slidecraft-qa sheets          [--from-dir <dir>] [--run-visual] [--no-visual-fallback]
                              [--columns 3] [--rows 2] [--per-sheet 6] [--thumb-width 640]
                              [--format jpeg|png] [--quality 82] [--slides ...] [--locales ...] [--no-locale-group]
slidecraft-qa probes          [--root <dir>] [--base-url <url>] [--slides ...] [--locales ...]
                              [--update-baseline] [--baseline-file <file>] [--tolerance <px>]
slidecraft-qa snapshot        [--entry <path>] [--file <path>] [--allow <paths>] [--update]
slidecraft-qa verify-snapshot [--entry <path>] [--file <path>] [--allow <paths>]
```

通用参数：

- `--out-dir <dir>`：报告与截图目录，默认 `<cwd>/.slidecraft-qa`（已被根 `.gitignore` 忽略）。每次写 `<outDir>/report.json`（最新一次）与 `<outDir>/<command>-report.json`，截图存于 `screenshots/<phase>/`（文件名含页码、页面 ID、语言），拼图存于 `sheets/`。JSON 中截图路径只保存相对路径，不输出 Base64。
- `--edge-path <path>`：显式指定 `msedge.exe`（也可用环境变量 `SLIDECRAFT_EDGE_PATH`）。未指定时先尝试 `channel: 'msedge'`，失败后回退常见 Edge 安装路径；显式路径不存在或启动失败会直接非零退出并写报告，不静默回退。
- `--headed`：有头模式（默认 `headless: true`）。
- `--config <file>`：指定 `slidecraft.qa.config.ts`（默认在 `cwd` 下查找同名文件）。参数解析失败返回退出码 `2`；检查失败或运行异常返回 `1`（报告仍写盘）；全部通过返回 `0`。
- 跨命令参数保护：`--update-baseline` 只允许传给 `probes` 或 `visual`，传给其他命令（含 `verify-snapshot`）直接参数错误退出码 `2`；`--update` 只允许传给 `snapshot`，传给 `verify-snapshot` 同样返回 `2`。`snapshot`/`verify-snapshot` 只接受单个 `--entry`。

各命令详细契约：

### `content` 与 `visual`（含 reduced-motion / typography / probes pass）

- **`content`**：创建进程内临时 Vite server（`configFile: false`、系统分配端口、`hmr: false`、`attachmentLimits()` + `vue()`、`resolve.dedupe: ['vue']`），用 `ssrLoadModule` 加载含 `.vue`、SVG、`?attachment` 的课件入口并校验结构（ID/语言/`theme`、基础语言必填 `title`/`section`、`messages.title`、字段类型与 MessageValue、静态 `density`、资源解析）。默认入口：课件项目的 `src/deck/index.ts`（或根 `index.ts` 配套 `slides/`）；仓库根或 `app/` 下默认同时检查 `decks/demo` 与 `decks/blueprint`。`--entry` 可重复，`finally` 关闭 server。
- **`visual`**：默认使用内置临时 Vite server（若 `cwd` 无 `index.html` 但有 `app/index.html` 则自动用 `app/` 作 Vite root），`1920×1080` 视口 + 运行时注入 capture CSS（仅 DOM 运行时 `<style>`，不进包），严格 1:1 截取 `[data-slidecraft-canvas]`（PNG 尺寸严格 1920×1080）。按公开 Hash `#/<n>` 跳页，页数与顺序从运行时 `data-slide-count` / `data-slide-id` 读取，语言巡检范围取 `--locales` → 配置 `locales` → `.app-shell[data-locales]`（`deck.locales ?? [deck.defaultLocale]`）。
  - 默认硬失败：`data-overflow`（`slide-overflow`）、`pageerror`（`page-error`）、`[SlideCraft]` 溢出警告（`slidecraft-overflow-warning`）、图片加载失败（`image-load-failed`）。通用 DOM 越界 `dom-overflow` 默认 `warning`（`toLogicalRect` 逻辑坐标转换、父子去重优先最外层、`data-qa-allow-overflow` 排除），可通过 `domOverflow` 与 `rules` 配置。
  - 独立 **`reduced-motion`** pass（默认随 `visual` 执行）：`emulateMedia({ reducedMotion: 'reduce' })`，`--no-reduced-motion` 或配置 `reducedMotion.enabled: false` 跳过。检查 `reduced-motion-overflow` 与 `reduced-motion-hidden-text`（应可见直属文本 `opacity < 0.05`，排除 `data-qa-ignore`、`aria-hidden`、不可见元素、配置 `excludeSelectors` 与 `excludeSlides`），默认 `error` 可通过 `reducedMotion.severity` 或 `rules` 降级。
  - 可选 **`typography`** pass（`phase: 'typography'`）：仅当 `config.typography.enabled === true`（或显式传 CLI `--typography`）时执行；默认主题与默认配置**绝不开启**，也不自动套用蓝图 profile。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。
  - 可选 **`probes` 基线比较**：当 `config.probes` 非空时随 `visual` 主巡检执行（`--no-probes` 可跳过），使用刚生成的截图作为失败截图路径；`visual --update-baseline` 显式更新基线。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。

### `smoke`

框架交互冒烟，断言基于可观察语义（`dialog[open]`、Playwright `isVisible()`、`getByRole('dialog')`、`aria-expanded`、`document.documentElement.lang`、稳定 `data-slide-id` 与 Hash），**禁止**用 `[class*="overview"]` 或 DOM 中存在 `.language-picker__option` 判断打开：

- ArrowLeft/ArrowRight/Home/End 与 Hash 同步、首尾边界与末页/页序/页数。
- 总览（`o` 键与按钮）、备注（`n` 键与按钮）、帮助（`?` 键与按钮）的 `dialog[open]` 可见打开与 Escape 关闭（等待 Vue `overlay` 状态同步复位）。
- 全屏：分别记录原生 `document.fullscreenElement` 与框架 `.app-shell--fullscreen`；原生全屏受环境限制失败记参考，框架状态必须一致。
- 1280×800 小视口 16:9 比例、画布不越界且无 `data-overflow`。
- 语言选择器 focus/Enter/ArrowDown/Escape 与 `data-locale` 点击切语言并恢复。
- **图片预览**（`image-preview-open-close-and-focus`）：
  - 触发器定位用语义属性 `[data-slidecraft-canvas] button[aria-haspopup="dialog"]`（对应 `ImageFigure` 的 `zoomable: true` 按钮）。
  - 有可见可放大图片时：点击打开 → 断言存在可见的 `dialog[open]`（含图片，`isVisible()` 为 true，`getByRole('dialog')` 可见数量 ≥ 1）且焦点进入 dialog → 按 Escape 断言关闭且焦点精确回到原触发按钮 → 再次打开点击弹层内可见关闭按钮 → 同样断言关闭与焦点归还（`ImageFigure` 在 `close` 事件中执行 `trigger.focus()`）。
  - 遍历全部页面仍没有可放大图片时：检查记为 `{ skipped: true }`，并写入一条 `severity: 'info'`、`rule: 'image-preview-skipped'` 记录，不报错不影响退出码。
- **触屏滑动翻页**（`touch-swipe-navigation`）：
  - core 确实在 `App.vue` 的 `<main class="deck-stage">` 实现了被动触屏监听：`onTouchStart`（单指记录 clientX/Y）与 `onTouchEnd`（`|deltaX| > 60 && |deltaX| > |deltaY| * 1.3` 时向左滑 `next()`、向右滑 `previous()`）。因此本检查**有真实框架处理器可测**。
  - 在独立 `hasTouch: true` 的干净 Context 中通过 CDP `Input.dispatchTouchEvent`（`touchStart` / 两次 `touchMove` / `touchEnd`）模拟真实 TouchEvent，验证：左滑 200px 翻到第 2 页、右滑 200px 回到第 1 页（单页课件自动跳过翻页项但仍验证边界）、恰好 `|dx| = 60px` 不翻（严格大于阈值）、`|dx| = 40px` 不翻、垂直主导 `dx=-80, dy=-200`（满足 60px 但不满足 1.3 倍比例）不翻。
- **明确不自动覆盖的多屏范围**：Window Management 多屏权限、双屏演讲者同步、真实副屏弹窗、指定屏幕全屏与用户激活限制继续列为有头浏览器/实机人工验收，不声称无头测试已覆盖。

### `offline`

全程**不启动 Vite server、不监听任何 TCP/HTTP 端口**（有测试用 `--import` net 守卫禁止 `net.Server.prototype.listen` 验证）。全新 context `offline: true` + `acceptDownloads: true`，`context.route(/^https?:\/\//)` 主动 `abort()` 并记录外部请求 URL，直接打开 `file:///.../dist/index.html`（`--html` 指定，默认 `dist/index.html`），按语言遍历全部目标页面，共用 `settlePage()`，检查 `data-overflow`、图片 `complete && naturalWidth > 0`、`pageerror`、console error、外部 http/https 请求；另用全新 context 验证冷启动 Hash 深链接与键盘导航（Home/ArrowRight/End），有 `a[download]` 附件按钮时验证受控下载 `failure() === null`。

## 高级检查契约

以下能力按需显式启用或运行，完整参数、配置合并规则、扫描口径与基线/快照契约统一见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)：

- `sheets`：把已有 visual PNG 按语言拼成六宫格与 `sheets.json` 清单，默认不被 `check:visual` 调用。
- `typography`：可选字重与最小逻辑字号扫描；蓝图 `engineering-blueprint` profile 只在显式配置 preset 时启用。
- `probes`：声明式选择器逻辑坐标与间距测量；只有 `--update-baseline` 写基线，测量失败拒绝写入。
- `snapshot` / `verify-snapshot`：内容与页序保真快照；`verify-snapshot` 绝不写快照文件。

## AI 走查与样式保真推荐闭环

1. **视觉/样式修改日常走查**：运行 `check:visual`。失败项优先按 `report.json` 的 `screenshot` 打开对应单页 1920×1080 PNG 定位细节；需要整体把握版式一致性时运行 `slidecraft-qa sheets` 生成按语言分组的六宫格，用 `ReadMediaFile` 等看图工具查看拼图和标签，再按 `sheets.json` 回查有疑点的单页。`sheets` 不进 `check:visual` 默认步骤。
2. **只改样式、不改文案/页序的任务**：修改前在干净状态确认基线快照（或先用 `slidecraft-qa snapshot --entry src/deck/index.ts` 建立本次任务的基线快照并妥善保存路径）；修改后跑 `slidecraft-qa verify-snapshot`。确有个别计划内字段允许改时用 `--allow` 或 `snapshot.allowChanges` 精确限定 dot-path，不要图省事写 `**`。
3. **布局稳定性回归**：在 `probes` 中声明需要锁定的标题/内容块位置与间距，首次确认设计正确后运行一次 `--update-baseline` 并把 `qa-baseline.json` 提交版本管理；之后 `check:visual`（或 `probes`）自动做容差比较。布局调整属预期时先看截图确认再更新基线。
4. **上游升级**：按 [`packages/core/MIGRATION.md`](../core/MIGRATION.md) 执行安装刷新、`typecheck`、`check:content`、`build`、`check:visual`、`check:smoke`、`check:offline`，不承诺零代码改动升级。

## 统一 `settlePage()` 与逻辑坐标

`src/settle.ts` 的 `settlePage(page, options)` 被 visual、reduced-motion、offline、probes、smoke 小视口共用：

1. 两个 `requestAnimationFrame` 初始渲染周期。
2. `document.fonts.ready`（带超时）。
3. 画布内图片 `decode()`/load 等待（单项 1.2s 超时容错，失败项收集为 `failedImages` 而不挂起）。
4. `document.getAnimations()`：跳过 `iterations === Infinity` 的无限动画，有限动画 `a.finished.catch()` 限时等待。
5. 总预算默认 3000ms（`--settle-timeout` / `settleTimeoutMs` 可调），末尾再等待两个 `requestAnimationFrame`。

`src/metrics.ts` 提供 `toLogicalRect(rect, canvasRect, designWidth = 1920, designHeight = 1080, tolerancePx = 2)`：以画布为原点、`scale = canvasRect.width / 1920`，处理 `scale <= 0` 返回 `null`，输出 `top/left/width/height/right/bottom` 与四向 `overflowPx`（保留 2 位小数）。`probes.ts` 的浏览器内测量采用同一换算公式与精度。不宣称未实现的 `overflow:hidden` 文本裁切检查。

## 进程、端口与服务器生命周期（硬性约束）

- 不传 `--base-url` 时，QA 在当前 Node 进程内通过 Vite `createServer()` 启动临时服务（`host: '127.0.0.1'`、`strictPort: false`、`hmr: false`）。Vite 内部对数值 `0` 有 `!port` 回退到 5173 的行为，QA 先用一次性 `net.createServer().listen(0, '127.0.0.1')` 获取系统空闲端口传给 `server.listen(port)`，并从 `server.httpServer.address()` 读取实际监听端口写入报告 `serverPort`。整轮复用一个 server、一个 browser，按语言创建干净 `Context`（不每页开浏览器）。
- **进程/信号所有权**：QA 启动 Vite server 后摘除 Vite 自带的 `SIGINT`/`SIGTERM` 与 `stdin 'end'` 退出钩子；`chromium.launch` 设置 `handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false`。QA 自己监听 `SIGINT`/`SIGTERM`：触发同一个幂等、串行化的异步 `cleanup()`（`browser.close()` 统一关闭 context，`server.close()`），`process.stdin.pause()`，清理完成、写报告后自然退出；只有超时兜底计时器（15s 清理兜底、10s 收尾兜底）到期才 `process.exit(非零码)`。不按端口查 PID、不 `taskkill`、不 spawn 长期 Vite 子进程。
- 不启动浏览器/server 的命令：
  - `sheets` 在截图目录已有 PNG 时不启动浏览器也不启动 Vite server（报告无 `serverPort`）；`snapshot` 与 `verify-snapshot` **不启动浏览器**，只在 SSR 加载时短暂启动 Vite server 并在 `finally` 与 session cleanup 中关闭（报告 `details.cleanupDone: true`，进程自然退出无残留端口）。
  - `offline` 不启动 Vite server、不监听任何端口。
- **`--base-url`**：先 `fetch` 探测可达（非 2xx 或网络异常直接报 `base-url-unreachable`、退出非零、写报告，**不静默 fallback**）；QA 结束后绝不关闭外部服务。
- **信号测试说明**：Windows 下 `child.kill('SIGINT')` 不走 POSIX 信号投递；自动化测试通过子进程内 `process.emit('SIGINT')` / `process.emit('SIGTERM')` 触发 Node 事件监听器，验证 CLI 的清理流程（SIGINT 退出码 130、SIGTERM 143，报告含 `cleanupDone: true`）。

## QA 配置 `slidecraft.qa.config.ts` 汇总示例

只由 QA CLI 在 Node 中用 Vite `loadConfigFromFile` 加载（支持 TS），**不要**在 `src/main.ts` 或课件入口中 import。类型契约见 `src/types.ts` 的 `QaConfig`：

```ts
export default {
  locales: ['zh-CN'],
  rules: {
    'dom-overflow': 'warning',
    'probe-baseline-mismatch': 'error',
  },
  reducedMotion: { enabled: true, severity: 'error', excludeSelectors: [], excludeSlides: [] },
  domOverflow: { enabled: true, severity: 'warning', excludeSelectors: [] },
  typography: {
    // enabled: true, preset: 'engineering-blueprint', // 蓝图课件显式开启示例
    // enabled: true, allowedFontWeights: [400, 600, 700, 800], minFontSize: 20, exceptions: ['[data-font-size-exception]'],
  },
  baselineFile: 'qa-baseline.json',
  probeTolerancePx: 2,
  // probes: [{ name: 'content-top', selector: '.slide__content', pages: [2, 4], fields: ['top'] }],
  snapshot: {
    file: 'qa-snapshot.json',
    allowChanges: ['content.*.*.notes'],
  },
  sheets: {
    columns: 3,
    rows: 2,
    perSheet: 6,
    thumbWidth: 640,
    format: 'jpeg',
    quality: 82,
    groupByLocale: true,
  },
  edgePath: undefined,
  settleTimeoutMs: 3000,
}
```

退出码：`0` 无 `error` 级问题；`1` 检查失败或运行异常；`2` 参数解析/参数组合错误（通过、失败、异常都尽量写盘报告）。`warning` 默认不影响退出码，`info` 仅记录。

## 模块图守卫与测试夹具

- `src/module-graph.ts` 导出 `findForbiddenModules`、`moduleGraphGuard`（Vite/Rollup 插件，同时检查 `this.getModuleIds()`、`chunk.modules` 和 HTML 资产中的 QA/Playwright 特征字符串）、`findForbiddenHtmlMarkers`。子路径 `@slidecraft/qa/module-graph` 供 `vite.config.ts` 使用（如 `examples/external-minimal` 与 `examples/external-blueprint`），只存在于 Node 构建配置中。
- `fixtures/zh-only`：`locales: ['zh-CN']`、3 页，含本地 SVG、`ImageFigure`、`?attachment` 附件与 `EdgeProbe.vue` 的 `?case=...` 负向探针：`overflow`、`infinite-animation`、`reduced-motion-hidden`、`fake-overview`、`leftover-language-option`、`remote-image`、`runtime-error`、`broken-smoke`、`broken-language-menu`，以及`typography-bad`（禁用字重 500、13px/12px 小字号、嵌套重复、exception 标签与 `display:none` 对照）、`probe-baseline` / `probe-shift`（含 `.edge-probe-anchor`、`.edge-probe-box` 及 12px→37px margin-top 布局变化）、`broken-image-preview`（拦截预览按钮点击使预览打不开）、`broken-touch-swipe`（捕获阶段拦截 touchstart/touchend 使滑动不翻页）。
- `fixtures/partial-en`：`locales: ['zh-CN', 'en']`，英文缺 `bullets`/`subtitle`/`notes` 等可选字段，验证回退到 `defaultLocale` 且不误报键集合不一致。
- `templates/AGENTS.md`：可复制到新独立课件根目录的 AI 协作规则模板（包含 11 条协作规则与推荐自验证顺序）。
- 测试：`npm test`（`node --test --test-concurrency=1 tests/*.test.mjs`）覆盖语言与内容、QA 失败与报告、离线断网、生产隔离及端口/进程清理的正负向测试、干净临时目录 `npm install` 外部 `file:` 安装，以及 `sheets.test.mjs`（PNG 拼图网格尺寸与清单）、`typography-probes.test.mjs`（蓝图 profile、字重/字号负向与基线容差全流程）、`snapshot.test.mjs`（匹配器、快照/保真正负向与 mtime 不变断言、`external-blueprint` 与原 blueprint 内容一致性）、`smoke-media-touch.test.mjs`（图片预览与触屏滑动正负向）。
