# @slidecraft/qa

SlideCraft 的官方 Node.js 侧质量检查包（**绝不进入浏览器运行时或离线 `dist/index.html`**）。通过 `playwright-core` 驱动本机 Microsoft Edge，在进程内通过 Vite Node API 创建临时开发服务器或断网打开 `file://` 单文件构建产物执行检查。

## 安装、依赖与 bin

- 包入口与运行环境：`@slidecraft/qa` 的 `exports` 直接指向源码 `./src/*.ts`（`exports` 含 `"."`、`"./content"`、`"./module-graph"`、`"./package.json"`），`package.json` 声明 `"engines": { "node": ">=22.18" }`。要求 **Node.js 22.18+** 的原生类型擦除（strip-only）直接运行源码，无需预编译 `dist`。
- **源码 `.ts` 分发约束**：
  - 源码内部相对 import 一律带 `.ts` 后缀；只使用可擦除的 TypeScript 语法（不使用 `enum`、`namespace`、参数属性等需要代码生成的语法）；类型导入导出必须用 `import type` / `export type`。
  - 原生类型擦除依赖 **`file:` 符号链接安装**（链接真实路径 realpath 位于 `node_modules` 之外）。Node 拒绝擦除 realpath 位于 `node_modules` 目录下的 `.ts` 文件，因此当前**不支持以 registry tarball 形式安装后直接运行包内源码 `.ts`**。
  - 消费方 `tsconfig.json` 若 `include` 覆盖了 `vite.config.ts`，而 `vite.config.ts` 从 `@slidecraft/qa/module-graph` 等 `.ts` 源入口导入，需在 `compilerOptions` 开启 `"allowImportingTsExtensions": true`（通常配合 `"noEmit": true`）。
- CLI bin：`slidecraft-qa`（`./bin/slidecraft-qa.mjs`，npm 安装后自动生成 POSIX shim 与 Windows `.cmd`/`.ps1` shim；bin 将 `runCli()` 返回码写入 `process.exitCode`，未预期异常打栈并置退出码 `1`）。
- 运行时硬依赖（声明在本包自身 `dependencies`）：
  - `playwright-core`（不使用完整 `playwright` 包，不下载 Chromium，驱动本机 Edge）；
  - `sharp`（用于 `sheets` 纯 Node 拼图，自带 libvips 预编译二进制，不需要 Python/Pillow，也不使用外部 `.qa/node_modules` 绝对路径 `createRequire`）。
- `vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue` 声明为 optional `peerDependencies`（`peerDependenciesMeta` 全部 `optional: true`）并从消费课件项目解析。`content` 检查（`createContentCheckServer`）会加载 `vite`、`@vitejs/plugin-vue` 与 `@slidecraft/core`（`@slidecraft/core/vite` 的 `attachmentLimits()`）：缺失时报 `qa-peer-missing`（不可被 `rules` 屏蔽的 `error`，`suggestion` 给出 `npm install -D <pkg>`），不会被误归因为课件导入路径错误 `module-load-failed`。
- 包分发 `files` 为 `bin`、`src`、`templates`、`docs`、`README.md`；新增源码子目录 `src/probes/`、`src/content-check/` 位于 `src` 内随包自动分发。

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
slidecraft-qa visual          [--root <dir>] [--vite-config <file>] [--base-url <url>] [--slides 1,3-5] [--locales zh-CN,en]
                              [--no-reduced-motion] [--typography | --no-typography] [--probes | --no-probes]
                              [--update-baseline] [--baseline-file <file>] [--tolerance <px>] [--settle-timeout <ms>]
slidecraft-qa smoke           [--root <dir>] [--vite-config <file>] [--base-url <url>] [--query "?..."] [--headed]
                              [--settle-timeout <ms>]
slidecraft-qa offline         [--html <dist/index.html>] [--slides ...] [--locales ...] [--query ...] [--settle-timeout <ms>]
slidecraft-qa sheets          [--from-dir <dir>] [--run-visual] [--no-visual-fallback]
                              [--columns 3] [--rows 2] [--per-sheet 6] [--thumb-width 640]
                              [--format jpeg|png] [--quality 82] [--slides ...] [--locales ...] [--no-locale-group]
slidecraft-qa probes          [--root <dir>] [--vite-config <file>] [--base-url <url>] [--slides ...] [--locales ...]
                              [--update-baseline] [--baseline-file <file>] [--tolerance <px>] [--settle-timeout <ms>]
slidecraft-qa snapshot        [--entry <path>] [--file <path>] [--allow <paths>] [--update]
slidecraft-qa verify-snapshot [--entry <path>] [--file <path>] [--allow <paths>]
```

通用参数：

- `--out-dir <dir>`：报告与截图目录，默认 `<cwd>/.slidecraft-qa`（已被根 `.gitignore` 忽略）。进入 `runSession` 的命令结束时写 `<outDir>/report.json`（最新一次）与 `<outDir>/<command>-report.json`，截图存于 `screenshots/<phase>/`（文件名含页码、页面 ID、语言），拼图存于 `sheets/`。JSON 中截图路径只保存相对路径，不输出 Base64。
- `--edge-path <path>`：显式指定 `msedge.exe`（也可用环境变量 `SLIDECRAFT_EDGE_PATH`）。未指定时先尝试 `channel: 'msedge'`，失败后回退常见 Edge 安装路径；显式路径不存在（`browser-path-invalid`）或启动失败（`browser-launch-failed`）会非零退出并写报告，不静默回退。
- `--headed`：有头模式（默认 `headless: true`）。`--query <string>` 给页面 URL 附加查询参数（如 `"?deck=blueprint"`）。
- `--config <path>`：指定 QA 配置文件 `slidecraft.qa.config.ts` 路径（默认在 `cwd` 下查找同名文件），**不是** Vite 配置文件。配置加载或 schema 校验失败在 CLI 启动 session 前返回退出码 `1` 且不写新报告。
- `--settle-timeout <ms>`：页面 `settlePage` 总预算（毫秒），需 `> 0`，在 `visual`/`smoke`/`offline`/`probes` 生效（已写入 `HELP_TEXT`）。取值优先级 `options.settleTimeoutMs`（CLI）→ `config.settleTimeoutMs` → 默认值（visual/offline/probes 为 `3000`，smoke 小视口步骤为 `2500`）。
- `--help` / `-h`：打印帮助并返回 `0`；不带命令且不带 `--help` 时打印帮助并返回 `1`。

### 各命令参数白名单与数值域预检

每个命令只接受自身白名单内的 flag（外加 `--help`/`-h`）。解析器认识但当前命令不支持的跨命令参数、未知参数（如 `--unknown-flag`）和无法识别的位置参数都会报参数错误，返回退出码 **`2`**。白名单如下：

| 命令 | 允许的 flag（除通用 `--out-dir`、`--config` 外） |
| --- | --- |
| `content` | `--entry`（可重复多个） |
| `visual` | `--root`、`--vite-config`、`--base-url`、`--edge-path`、`--headed`、`--query`、`--slides`、`--locales`、`--no-reduced-motion`/`--reduced-motion`、`--typography`/`--no-typography`、`--probes`/`--no-probes`、`--update-baseline`、`--baseline-file`、`--tolerance`、`--settle-timeout` |
| `smoke` | `--root`、`--vite-config`、`--base-url`、`--edge-path`、`--headed`、`--query`、`--settle-timeout`（**不支持 `--slides`/`--locales`**） |
| `offline` | `--html`、`--query`、`--headed`、`--edge-path`、`--slides`、`--locales`、`--settle-timeout`（**不支持 `--base-url`/`--root`/`--vite-config`**） |
| `sheets` | `--from-dir`、`--columns`、`--rows`、`--per-sheet`、`--thumb-width`、`--format`、`--quality`、`--slides`、`--locales`、`--locale-group`/`--no-locale-group`、`--run-visual`、`--no-visual-fallback`、`--root`、`--vite-config`、`--base-url`、`--query`、`--headed`、`--edge-path`（**不支持 `--update-baseline`**） |
| `probes` | `--root`、`--vite-config`、`--base-url`、`--query`、`--headed`、`--edge-path`、`--slides`、`--locales`、`--update-baseline`、`--baseline-file`、`--tolerance`、`--settle-timeout`（**不支持 `--typography`**） |
| `snapshot` | `--entry`（只接受单个）、`--file`、`--allow`、`--update` |
| `verify-snapshot` | `--entry`（只接受单个）、`--file`、`--allow` |

其他在启动 server/session 前预检的参数规则（违反即退出码 `2`，**不写新 `report.json`**）：

- `--update` 仅 `snapshot` 可用；`--update-baseline` 仅 `probes` 或 `visual` 可用（`verify-snapshot` 绝不会改写快照或基线）。
- `--slides` 语法：只接受正整数、`A-B` 闭区间（`A >= 1` 且 `A <= B`）及它们的逗号组合（段首尾空白会 trim），如 `'1'`、`'1-2'`、`'2,3'`、`' 1 , 2-3 '`；拒绝 `'abc'`、`'3-1'`、`'0'`、`'-3'`、`'1-'`、`'1,,2'`、`'1,'`、空串等（`validateSlidesListSyntax`）。该预检对所有带 `--slides` 的命令（含 `sheets`）生效。
- 数值域预检：`--columns`/`--rows`/`--per-sheet` 必须是正整数（所以 `--columns 0`、`--per-sheet 1.5` 走退出码 `2` 且不写新报告；但 `--columns 9` 这类超出 `sheets` 运行时 `1..8` 上限的正整数会过 CLI 预检，随后由运行时 `validateSheetsOptions` 报 `sheets-config-invalid` 退出 `1` 并写报告）；`--thumb-width` 必须是 `160..1920` 整数；`--quality` 必须在 `1..100` 之间；`--format` 只能是 `jpeg` 或 `png`；`--tolerance` 必须是 `>= 0` 的有限数字；`--settle-timeout` 必须是 `> 0` 的有限数字（`0` 在 CLI 预检直接拒绝，不会回退默认值）。

> **残留报告提醒**：退出码 `2`（CLI 参数语法/参数域/白名单/`--slides` 预检失败）与退出码 `1` 的配置文件加载/schema 失败都发生在 session 启动前，**不会写新报告，也不会清理旧报告**。若 `--out-dir` 中已有上次残留的 `report.json`，它仍是旧内容。自动化读取方应为每次运行使用干净独立的 `--out-dir`（或运行前删除旧报告），不要跨次复用目录后直接读 `report.json`。

### 退出码与目标页 / 语言参数

- **`0`**：检查通过（`report.ok === true`，无 `error` 级 issue 且未中断）。
- **`2`**：CLI 参数语法错误、参数值域预检失败、当前命令不支持的跨命令 flag、未知参数、位置参数无法识别、`--slides` 格式错误，或多值限制违反（`snapshot`/`verify-snapshot` 传多个 `--entry`）。均在 server/session 启动前早退，不写新报告。
- **`1`**：检查失败（写报告，`report.ok: false`）、运行时目标页/语言范围校验失败（`target-slides-invalid`/`target-locales-invalid` 等，写报告）、QA 配置文件加载或 schema 校验失败（CLI 在 `loadQaConfig` 阶段捕获，**不写新报告**）、程序化调用 `runVisualCommand`/`runSmokeCommand`/`runProbesCommand`/`runOfflineCommand` 传入非法 `config`（发 `qa-config-invalid` 后在起 server/browser 前结束，写报告退出 `1`）、`QaSetupError`（`vite-root-invalid`、`browser-*`、`base-url-unreachable`，写报告）或运行时未预期异常 `qa-exception`（写报告）。
- **`130` / `143`**：`SIGINT` / `SIGTERM` 信号中断（详见下文生命周期与中断章节）。
- 运行时 `--slides` 范围校验：CLI 语法预检只看数字与区间形态，不查总页数。`visual`/`probes`/`offline` 在探测到 `slideCount` 后用 `resolveTargetSlidesStrict` 严格校验页码必须在 `1..slideCount` 内且解析结果非空（如 `--slides 99` 超出总页数、程序化传入空数组 `[]` 等），失败发 `target-slides-invalid`（`bypassRules` `error`），写报告、`report.ok: false`、退出码 `1`。程序化数组 `slides`（如 `['2', '3']`）同样支持。
- 运行时 `--locales` 校验：`resolveTargetLocalesStrict` 接受逗号分隔字符串（如 `'zh-CN,en'`）或字符串数组，按逗号拆分/逐项 trim、过滤后要求非空、元素必须属于 `'zh-CN' | 'ja' | 'en'`，返回去重后的非空数组；拒绝 `''`、空数组 `[]`、空段、非法语言（如 `'fr'`）或非字符串/非数组类型，失败发 `target-locales-invalid`（`bypassRules` `error`），写报告、`report.ok: false`、退出码 `1`。优先级为 `--locales`（`options.locales`）→ `config.locales` → 运行时 `.app-shell[data-locales]`（`deck.locales ?? [deck.defaultLocale]`）。**不要求 locales 是 `deck.locales` 的子集**：课件只声明 `zh-CN` 时也允许传 `--locales ja` 去检查框架界面语言切换/回退（若页面 UI 语言选择器切不到目标语言导致 `ensureLocale` 失败，则按 `locale-switch-failed` 如实报错）。

## 各命令详细契约

### `content` 与 `visual`（含 reduced-motion / typography / probes pass）

- **`content`**：创建进程内临时 Vite server（`configFile: false`、系统分配端口、`hmr: false`、`attachmentLimits()` + `vue()`、`resolve.dedupe: ['vue']`），用 `ssrLoadModule` 加载含 `.vue`、SVG、`?attachment` 的课件入口并校验结构（ID/语言/`theme`、基础语言必填 `title`/`section`、`messages.title`、字段类型与 MessageValue、静态 `density`、资源解析）。默认入口：课件项目的 `src/deck/index.ts`（或根 `index.ts` 配套 `slides/`）；仓库根或 `app/` 下默认同时检查 `decks/demo` 与 `decks/blueprint`。`--entry` 可重复，`finally` 关闭 server。
  - 导出解析 `resolveDeckExport`：优先取 `mod.default`（必须是含 `slides` 数组的普通对象；若 `default` 已存在但不是合法 deck，直接报 `deck-export-missing`、不再回退找命名导出），无 `default` 时遍历模块导出值找第一个含 `slides` 数组的普通对象。
  - `path` 与 `file` 归因：字段级错误 `path` 带语言前缀（如 `deck.theme`、`messages.<lang>.<field>`、`content.<lang>.<field>`），而基础语言必填 `content.title`/`content.section`（`content-base-field-missing`）与基础标题 `messages.title`（`deck-title-missing`）保留历史兼容短路径并配 `locale` 字段。`invalid-density` 的 `path` 为 `density` 且 `file` 指向出问题的 `.vue` 文件；`attachment-limit-exceeded`（默认 `error`、可被 `rules` 调整或 `'off'`）的 `file` 指向超限附件本身（QA content 使用 `attachmentLimits()` 插件默认上限，调整上限见 `suggestion`）；缺 peer 报不可屏蔽的 `qa-peer-missing`。CLI 报告中 `issue.message` 形如 `${path}：${具体消息}`，同时保留独立的 `issue.path` 字段，终端 `formatContentIssue` 输出 `file=... pageId=... locale=... path=...` 与 `修复建议：...`。
- **`visual`**：默认使用内置临时 Vite server（若 `cwd` 无 `index.html` 但有 `app/index.html` 则自动用 `app/` 作 Vite root），`1920×1080` 视口 + 运行时注入 capture CSS（仅 DOM 运行时 `<style>`，不进包），严格 1:1 截取 `[data-slidecraft-canvas]`（PNG 尺寸严格 1920×1080）。按公开 Hash `#/<n>` 跳页，页数与顺序从运行时 `data-slide-count` / `data-slide-id` 读取。
  - 默认硬失败（`error`）：`data-overflow`（`slide-overflow`，每页最多 1 条，附带越界子元素详情）、`pageerror`（`page-error`）、`[SlideCraft]` 溢出警告（`slidecraft-overflow-warning`）、图片加载失败（`image-load-failed`）。
  - 默认警告（`warning`，不翻转 `report.ok`）：`console-error`（控制台 `error` 消息）、`settle-timeout`（settle 总预算耗尽或字体超时）、通用 DOM 越界 `dom-overflow`（`toLogicalRect` 逻辑坐标转换、特定标签几何扫描、父子去重优先最外层、`data-qa-allow-overflow` 排除，可通过 `domOverflow` 与 `rules` 配置）与 `slidecraft-warning`。
  - 独立 **`reduced-motion`** pass（默认随 `visual` 执行）：`emulateMedia({ reducedMotion: 'reduce' })`，`--no-reduced-motion` 或配置 `reducedMotion.enabled: false` 跳过。检查 `reduced-motion-overflow` 与 `reduced-motion-hidden-text`（应可见直属文本 `opacity < 0.05`，排除 `data-qa-ignore`、`aria-hidden`、不可见元素、配置 `excludeSelectors` 与 `excludeSlides`），默认 `error` 可通过 `reducedMotion.severity` 或 `rules` 降级；RM pass 的 `pages` 条目 `phase: 'reduced-motion'`，不计入 `summary.pagesChecked`。
  - 可选 **`typography`** pass（`phase: 'typography'`）：仅当 `config.typography.enabled === true`（或显式传 CLI `--typography`）时执行；默认主题与默认配置**绝不开启**，也不自动套用蓝图 profile。其 `pages` 条目不计入 `summary.pagesChecked`。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。
  - 可选 **`probes` 基线比较**：当 `config.probes` 非空时随 `visual` 主巡检执行（`--no-probes` 可跳过），使用刚生成的截图作为失败截图路径；probe 的页级 issue 会回写到已有 `phase: 'visual'` 页条目（不新增 `phase: 'probes'` 行）；`visual --update-baseline` 显式更新基线。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。

### `smoke`

框架交互冒烟，断言基于可观察语义（`dialog[open]`、Playwright `isVisible()`、`getByRole('dialog')`、`aria-expanded`、`document.documentElement.lang`、稳定 `data-slide-id` 与 Hash），**禁止**用 `[class*="overview"]` 或 DOM 中存在 `.language-picker__option` 判断打开：

- ArrowLeft/ArrowRight/Home/End 与 Hash 同步、首尾边界与末页/页序/页数。
- 总览（`o` 键与按钮）、备注（`n` 键与按钮）、帮助（`?` 键与按钮）的 `dialog[open]` 可见打开与 Escape 关闭（等待 Vue `overlay` 状态同步复位）。
- 全屏：分别记录原生 `document.fullscreenElement` 与框架 `.app-shell--fullscreen`；原生全屏受环境限制失败记参考，框架状态必须一致。
- 1280×800 小视口 16:9 比例、画布不越界且无 `data-overflow`；该步骤调用 `settlePage` 使用 `options.settleTimeoutMs ?? config.settleTimeoutMs ?? 2500`。
- 语言选择器 focus/Enter/ArrowDown/Escape 与 `data-locale` 点击切语言并恢复。
- **图片预览**（`image-preview-open-close-and-focus`）：
  - 触发器定位用语义属性 `[data-slidecraft-canvas] button[aria-haspopup="dialog"]`（对应 `ImageFigure` 的 `zoomable: true` 按钮）。
  - 有可见可放大图片时：点击打开 → 断言存在可见的 `dialog[open]`（含图片，`isVisible()` 为 true，`getByRole('dialog')` 可见数量 ≥ 1）且焦点进入 dialog → 按 Escape 断言关闭且焦点精确回到原触发按钮 → 再次打开点击弹层内可见关闭按钮 → 同样断言关闭与焦点归还（`ImageFigure` 在 `close` 事件中执行 `trigger.focus()`）。
  - 遍历全部页面仍没有可放大图片时：检查记为 `{ skipped: true }`，并写入一条 `severity: 'info'`、`rule: 'image-preview-skipped'` 记录，不报错不影响退出码。
- **触屏滑动翻页**（`touch-swipe-navigation`）：
  - core 确实在 `App.vue` 的 `<main class="deck-stage">` 实现了被动触屏监听：`onTouchStart`（单指记录 clientX/Y）与 `onTouchEnd`（`|deltaX| > 60 && |deltaX| > |deltaY| * 1.3` 时向左滑 `next()`、向右滑 `previous()`）。因此本检查**有真实框架处理器可测**。
  - 在独立 `hasTouch: true` 的干净 Context 中通过 CDP `Input.dispatchTouchEvent`（`touchStart` / 两次 `touchMove` / `touchEnd`）模拟真实 TouchEvent，验证：左滑 200px 翻到第 2 页、右滑 200px 回到第 1 页（单页课件自动跳过翻页项但仍验证边界）、恰好 `|dx| = 60px` 不翻（严格大于阈值）、`|dx| = 40px` 不翻、垂直主导 `dx=-80, dy=-200`（满足 60px 但不满足 1.3 倍比例）不翻。
- **报告 `pages` 汇总口径**：`pages` 只有 1 条 `phase: 'smoke'` 汇总记录（`pageIndex: 1`，`pageId` 取首跑页面 ID），不再硬编码 `ok: true, issueCount: 0`，而是在步骤跑完后按 `phase === 'smoke'` 的 issues 与实际步骤结果计算：`issueCount` 为该 phase 的 `error` 数、`warningCount` 为 `warning` 数、`ok = smokeErrors === 0 && checks.every(c => c.ok)`。失败步骤写 `smoke-check-failed`（默认 `error`，带 `details.check` 步骤名）并记入 `details.smokeChecks`；`summary.pagesChecked` 按 `pages` 非 RM/typography/sheets 条目数统计（该汇总条目入 `pages` 时即计 1）。

### `offline`

全程**不启动 Vite server、不监听任何 TCP/HTTP 端口**（有测试用 `--import` net 守卫禁止 `net.Server.prototype.listen` 验证）。全新 context `offline: true` + `acceptDownloads: true`，`context.route(/^https?:\/\//)` 主动 `abort()` 并记录外部请求 URL，直接打开 `file:///.../dist/index.html`（`--html` 指定，默认 `dist/index.html`），按语言遍历全部目标页面，共用 `settlePage()`，检查 `data-overflow`、图片 `complete && naturalWidth > 0`、`pageerror`、console error、settle 超时、外部 http/https 请求；另用全新 context 验证冷启动 Hash 深链接与键盘导航（Home/ArrowRight/End），有 `a[download]` 附件按钮时验证受控下载 `failure() === null`。

- **默认严重度放宽注意（对外行为变更）**：`offline` 的 `console-error` 原先默认 `error`，现与 `visual` 统一默认 **`warning`**（`pages[].issueCount` 只统计 `error` 数，新增 `warningCount` 统计 `warning` 数；`console-error` 计入 `warningCount` 和 `summary.warnings`，不再默认翻转 `report.ok`）。`page-error` 保持默认 `error`，其余默认 `error` 硬失败包括 `slide-overflow`、`image-load-failed`、`offline-external-request`、`offline-hash-deeplink`、`attachment-download-failed`；`settle-timeout` 默认 `warning`。外部 CI 若依赖离线 `console-error` 硬失败，请在 `slidecraft.qa.config.ts` 显式配置 `rules: { 'console-error': 'error' }`（`rules` 也支持双向改 `warning`/`error`/`off`）。
- `offline` 主循环同样补了 `pages[].checks.settleTimedOut` / `fontsTimedOut`；深链校验失败（`offline-hash-deeplink`）、深链页异常（`page-error`）与附件下载失败（`attachment-download-failed`）都会带上已知的 `pageIndex`、`locale` 与已知的 `pageId`/`slideId`（未知时不伪造空字符串 ID）。若某 locale 主循环发生过导航/语言切换失败（`localeNavIncomplete`），跳过该 locale 的深链与附件附加检查。

## 规则严重度、`rules` 覆盖与 `bypassRules` 边界

`QaReporter.resolveSeverity(rule, fallback)` 按 `config.rules?.[rule]` 解析：值为 `'off'` 则不产生该 issue（`addIssue` 返回 `null`）；为 `'error' | 'warning' | 'info'` 则覆盖默认级别；未配置时取调用方传入的默认 `fallback`（未传时兜底 `'error'`）。

- **第一类：普通检查规则（可被 `rules` 调为 `'error'`/`'warning'`/`'info'`/`'off'`）**：
  - visual / RM / typography / offline 检查：`slide-overflow`（默认 `error`）、`page-error`（`error`）、`slidecraft-overflow-warning`（`error`）、`image-load-failed`（`error`）、`console-error`（visual 与 offline 均默认 `warning`）、`settle-timeout`（`warning`）、`dom-overflow`（默认 `warning` 或 `domOverflow.severity`）、`slidecraft-warning`（`warning`）、`reduced-motion-overflow` / `reduced-motion-hidden-text`（`reducedMotion.severity`，默认 `error`）、`typography-font-weight` / `typography-font-size`（`typography.severity`，默认 `error`）、`offline-external-request` / `offline-hash-deeplink` / `attachment-download-failed`（默认 `error`）。
  - smoke / sheets / snapshot：`smoke-check-failed`（`error`）、`image-preview-skipped`（`info`）、`sheets-source-visual-failed`（`error`）、`sheets-generated`（`info`）、`snapshot-slide-order-changed` / `snapshot-component-changed` / `snapshot-messages-changed` / `snapshot-meta-changed` / `snapshot-content-changed`（默认 `error`）、`snapshot-allowed-change` / `snapshot-written`（`info`）。
  - 普通探针比较与运行信息（非前置/门禁失败）：`probe-baseline-mismatch`、`probe-baseline-missing-entry`、`probe-selector-not-found`、`probe-spacing-selector-not-found`、`probe-selector-changed`（均默认 `error`）、`probe-baseline-file-missing`（默认 `error`，调为 `off` 会放过缺失基线，建议保持 `error`）、`probe-skipped-by-scope` / `probe-evaluation-skipped` / `probe-baseline-updated`（`info`）。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。
  - `content` 的结构与加载规则（除下表 `qa-peer-missing` 外全部可调，默认 `error`）：`deck-export-missing`、`deck-invalid`、`invalid-deck-id`、`invalid-theme`、`invalid-default-locale`、`invalid-locales`、`duplicate-locale`、`locales-missing-default`、`messages-invalid`、`deck-title-missing`、`messages-locale-invalid`、`messages-field-type`、`message-value-invalid`、`slides-empty`、`slide-invalid`、`invalid-slide-id`、`duplicate-slide-id`、`invalid-component`、`content-invalid`、`content-default-missing`、`content-base-field-missing`、`content-locale-invalid`、`content-field-type`、`invalid-density`、`attachment-limit-exceeded`、`module-load-failed`。
  - 运行时未预期异常兜底 `qa-exception` 默认 `error`，同样走 `resolveSeverity`（注意它**不是** `bypassRules`）。内容或检查 issue 被 `rules` 全部降为 `warning`/`info`/`off` 且无其他 `error` 时，`report.ok` 为 `true`、退出码为 `0`（若该检查还产生了其他默认 error 如 `navigation-failed`，仍按失败处理）。

**第二类：配置 / 前置条件 / 门禁 / 导航与清理失败（`addIssue(..., { bypassRules: true })`，`rules` 里设为 `'off'` 或 `'warning'` 也压不住）**

`bypassRules` 实现**保留调用方传入的 `input.severity`（未传时默认 `'error'`）**，而不是一律改写成 `error`。下表列出源码中所有走 `bypassRules` 的规则名及其实际 severity（除 `interrupted` 为 `info` 外全部为 `error`）：

| 规则名 | 实际 severity | 触发条件与报告效果 |
| --- | --- | --- |
| `qa-config-invalid` | `error` | 程序化 `runVisualCommand` / `runSmokeCommand` / `runProbesCommand` / `runOfflineCommand` 的 `options.config` 未通过 `validateQaConfig`，在起 server/browser 前失败（`serverPort` 为空，写报告退出 1） |
| `probes-config-invalid` | `error` | `probes` 配置校验失败、容差为负/非有限数、独立 `probes` 未配置探针，或 `visual --update-baseline` 时 probes 未启用；起 server/browser 与测量前失败退出 1 |
| `target-slides-invalid` | `error` | 运行时严格解析 `--slides` 越界（如超出 `slideCount`）或解析为空（visual/probes/offline） |
| `target-locales-invalid` | `error` | 运行时 `locales` 为空、含非法语言或类型非法（visual/probes/offline） |
| `probe-pages-out-of-range` | `error` | 探针 `pages` 的数值页码不在 `1..slideCount` 内；测量前报错退出 1，不测量、不写基线 |
| `probe-pages-unmatched` | `error` | 全量巡检且测量完整未中断时，探针 `pages` 的非数字字符串页面 id 不在已访问 `slideId` 集合中；不评估/写基线退出 1 |
| `probe-selector-invalid` | `error` | 主选择器或 spacing 选择器触发 CSS `SyntaxError`（比较与 `--update-baseline` 都报，update 拒绝写基线） |
| `probe-empty-measurement` | `error` | 普通比较模式全量范围配置了探针却 `measured.length === 0`（局部范围空测量走 `probe-skipped-by-scope`） |
| `probe-baseline-empty-measurement` | `error` | `--update-baseline` 时测量结果为空（`measured.length === 0`），拒绝写入空基线 |
| `probe-baseline-write-refused` | `error` | `--update-baseline` 基线写入门禁拒绝（`errorKind` 测量失败、`incomplete`、信号中断、写入前/原子 rename 前收到中断信号等） |
| `navigation-failed` | `error` | 单页准备阶段 `navigateToPage` 失败（visual 主 pass / offline 主循环 / 独立 probes 循环） |
| `locale-switch-failed` | `error` | 单页准备阶段 `ensureLocale` 失败（同上三个循环） |
| `qa-peer-missing` | `error` | `content` 加载缺少 `vite`/`@vitejs/plugin-vue`/`@slidecraft/core`/`vue` peer 依赖（`suggestion` 给出 `npm install -D <pkg>`） |
| `cleanup-failed` | `error` | context / server / browser 任一关闭失败或清理过程抛异常；`details.cleanupDone: false`、`report.ok: false` |
| `interrupted` | `info` | 信号中断（或 body 返回时 `signal.aborted`）记录一条 info 提示（只记一次，不可被 `rules.off` 屏蔽）；`report.ok: false` 由 reporter 内部中断标记保证 |
| `sheets-config-invalid` | `error` | `sheets` 运行时网格/格式/质量校验（`validateSheetsOptions`）不通过 |
| `sheets-source-dir-missing` | `error` | `sheets` 来源截图目录不存在 |
| `sheets-no-screenshots` | `error` | `sheets` 来源目录无匹配筛选条件的 PNG |
| `snapshot-entry-ambiguous` | `error` | `snapshot` / `verify-snapshot` 默认入口匹配多个或无法唯一确定入口 |
| `snapshot-file-missing` | `error` | `verify-snapshot` 快照文件不存在（不创建文件） |
| `snapshot-file-invalid` | `error` | `verify-snapshot` 快照文件 JSON 解析失败或缺少 `version: 1` / `slideIds` / `content` 结构 |
| `vite-root-invalid`、`browser-path-invalid`、`browser-launch-failed`、`browser-not-found`、`base-url-unreachable` | `error` | `QaSetupError` 系列环境/服务前置错误，rule 取 `error.code`，写报告退出 1 |

注意 `interrupted` 虽然 severity 是 `info`（不增加 `summary.errors`），但 `QaReporter` 内部 `markInterrupted()` 标记使 `buildReport()` 返回的 `ok` 恒为 `false`（落盘 JSON 不含 `interrupted` 顶层布尔字段，而是内部实例状态）。

## 高级检查契约

以下能力按需显式启用或运行，完整参数、配置合并规则、扫描口径与基线/快照契约统一见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)：

- `sheets`：把已有 visual PNG 按语言拼成六宫格与 `sheets.json` 清单，默认不被 `check:visual` 调用。
- `typography`：可选字重与最小逻辑字号扫描；蓝图 `engineering-blueprint` profile 只在显式配置 preset 时启用。
- `probes`：声明式选择器逻辑坐标与间距测量；只有 `--update-baseline` 写基线，测量失败/空测量/不完整/中断均拒绝写入。
- `snapshot` / `verify-snapshot`：内容与页序保真快照；`verify-snapshot` 绝不写快照文件。

## AI 走查与样式保真推荐闭环

1. **视觉/样式修改日常走查**：运行 `check:visual`。失败项优先按 `report.json` 的 `screenshot` 打开对应单页 1920×1080 PNG 定位细节；需要整体把握版式一致性时运行 `slidecraft-qa sheets` 生成按语言分组的六宫格，用 `ReadMediaFile` 等看图工具查看拼图和标签，再按 `sheets.json` 回查有疑点的单页。`sheets` 不进 `check:visual` 默认步骤。
2. **只改样式、不改文案/页序的任务**：修改前在干净状态确认基线快照（或先用 `slidecraft-qa snapshot --entry src/deck/index.ts` 建立本次任务的基线快照并妥善保存路径）；修改后跑 `slidecraft-qa verify-snapshot`。确有个别计划内字段允许改时用 `--allow` 或 `snapshot.allowChanges` 精确限定 dot-path，不要图省事写 `**`。
3. **布局稳定性回归**：在 `probes` 中声明需要锁定的标题/内容块位置与间距，首次确认设计正确后运行一次 `--update-baseline` 并把 `qa-baseline.json` 提交版本管理；之后 `check:visual`（或 `probes`）自动做容差比较。布局调整或探针选择器调整属预期时先看截图确认再更新基线。
4. **上游升级**：按 [`packages/core/MIGRATION.md`](../core/MIGRATION.md) 执行安装刷新、`typecheck`、`check:content`、`build`、`check:visual`、`check:smoke`、`check:offline`，不承诺零代码改动升级。

## 统一 `settlePage()` 与逻辑坐标

`src/settle.ts` 的 `settlePage(page, options)` 被 visual、reduced-motion、offline、probes、smoke 小视口共用。`timeoutMs`（默认 `3000`，由各命令按上述优先级传入）现在是**真实总预算**：所有阶段在统一 `deadline = start + budgetMs` 的剩余预算 `remainingBudget()` 内等待，保留各子项单次上限，而不是把每项超时简单叠加：

1. 剩余预算 `> 0` 时等待两个 `requestAnimationFrame` 初始渲染周期。
2. `document.fonts.ready`：预算取 `min(1000, remainingBudget())`；若剩余预算已耗尽（`fontBudget <= 0`）直接判 `fontsTimedOut = true` 且置预算耗尽标志 `budgetExhausted`；若字体在预算内超时返回且 `remainingBudget() <= 0`，同样置 `budgetExhausted`。
3. 画布内图片 `decode()`/load 等待（并行执行，单图预算 `min(1200, remainingBudget())`，失败或预算耗尽未完成项收集为 `failedImages` 而不挂起；预算耗尽未完成也置 `budgetExhausted`）。
4. `document.getAnimations()`：跳过 `iterations === Infinity` 的无限动画（计入 `skippedInfinite`），未完成的有限动画并行限时等待（单个 `min(1000, remainingBudget())`，预算耗尽或超时计入 `timedOutAnimations`；预算耗尽的动画置 `budgetExhausted`）。
5. 末尾仅当 `remainingBudget() > 0` 时再等两个 `requestAnimationFrame`。内部 `withTimeout` 在 promise 完成/拒绝时 `clearTimeout(timer)` 清理定时器，不残留挂起计时器。

`SettleResult` 字段精确判定（`src/settle.ts`）：

- `fontsTimedOut`：上述字体等待超时（含轮到自己时已无剩余预算）；当字体在 1000ms 处超时但 `3000ms` 总预算仍有剩余时，`fontsTimedOut` 可为 `true` 而 `timedOut` 为 `false`。
- `timedOut`：`budgetExhausted || elapsed - budgetMs > Math.min(50, budgetMs * 0.2)`（预算耗尽标志被置位，或总实际耗时超出预算超过 `min(50ms, 20% × budgetMs)` 容差）。
- visual 与 offline 的 `pages[].checks` 新增布尔值 `settleTimedOut: Boolean(settle.timedOut)` 与 `fontsTimedOut: Boolean(settle.fontsTimedOut)`（visual 的 `checks` 还含 `canvasWidth`/`canvasHeight`/`skippedInfiniteAnimations`/`timedOutAnimations`/`typographyChecked`/`typographyErrors`）。
- `settle-timeout` 规则：visual、offline、probes 在 `settle.timedOut || settle.fontsTimedOut` 时发出（smoke 不发该 rule），默认 severity **`warning`**，带 `pageId`/`pageIndex`/`locale` 和 `details: { timeoutMs, timedOut, fontsTimedOut }`，计入 `warningCount` 与 `summary.warnings`，默认不翻转 `report.ok`；可用 `rules['settle-timeout'] = 'error'` 升级为硬失败。`visual` 触发 `slide-overflow` 的前提仍是页面存在 `[data-slidecraft-canvas] [data-overflow]`，settle 超时本身不会伪造 `data-overflow`。

`src/metrics.ts` 提供 `toLogicalRect(rect, canvasRect, designWidth = 1920, designHeight = 1080, tolerancePx = 2)`：以画布为原点、`scale = canvasRect.width / 1920`，处理 `scale <= 0` 返回 `null`，输出 `top/left/width/height/right/bottom` 与四向 `overflowPx`（保留 2 位小数）。探针浏览器内测量（`src/probes/measure.ts` 的 `measureProbeInBrowser`）采用同一换算公式与精度。不宣称未实现的 `overflow:hidden` 文本裁切检查。

## 页面信号采集、`slide-overflow` 详情与导航失败恢复

### console / pageerror 采集与 drain 时序

`src/page-signals.ts` 的 `attachSignalCollectors(page, { warnings })` 统一收集 `pageerror`、`console` 错误与 `[SlideCraft]` 警告（`warnings: false` 时如 offline 不归类 `[SlideCraft]` 警告，带 `[SlideCraft]` 的 console error 也会进 `consoleErrors`；`warnings: true` 时含 `[SlideCraft]` 的消息按“超出/溢出”归入 `overflowWarnings`，其余含 `[SlideCraft]` 的归入 `otherSlideCraftWarnings`，即使其 console 类型是 error）。返回的 `drain()` **原子切片并同步推进 4 个游标**，保证已读消息不会被重复消费。

- visual 主 pass：在 `settlePage()` 与探针/DOM 溢出等测量完成之后、构造 `pageIssues` 与调用 `addPage` 之前调用 `signals.drain()`，把本批 `pageErrors`（`page-error`）、`overflowWarnings`（`slidecraft-overflow-warning`）、`otherSlideCraftWarnings`（`slidecraft-warning`）、`consoleErrors`（`console-error`）作为当前页 issue 发出，因此计入该页的 `issueCount`/`warningCount` 与 `pages[].ok`。这修复了旧实现 settle 前切片导致 settle 期间异步错误记到下一页、末页异步错误丢失的问题。visual RM pass 同样在 settle 后 drain（`excludeSlides` 命中的跳过页也先 `signals.drain()` 清掉游标防串页）。
- offline 主循环：settle 后按 `externalCursor` 切片增量外部请求并推进游标，`signals.drain()` 在当前页 `issuesBefore` 之后、`addPage` 之前执行，异步错误同样归属当页。深链接校验页单独用 `deepSignals.allPageErrors()` 读取完整 `pageerror` 列表。

### `slide-overflow` 详情结构（只加详情，不改触发与条数）

`slide-overflow` 触发条件仍是 `document.querySelectorAll('[data-slidecraft-canvas] [data-overflow]').length > 0`（DOM 运行时 `data-overflow` 计数仍由页面框架产生），每页最多一条、默认 `error`，`selector` 固定为 `'[data-slidecraft-canvas] [data-overflow]'`。变化只在信息丰富度：

- `message`：简述越界容器数与前几个主要越界元素 selector（从每个 host 前 3 个 offenders 汇总去重最多取 5 个，整条 message 截断至 280 字符）。
- `details: { count, items }`：`count` 为触发 `[data-overflow]` 的容器总数；`items` 来自自包含的 `measureDataOverflowInBrowser({ maxOffenders: 10 })`，每个 host 一项 `{ hostSelector, scrollWidth, clientWidth, scrollHeight, clientHeight, offenders }`：
  - `hostSelector`：相对画布构建、含 `:nth-of-type(n)` 的宿主选择器；
  - `offenders`：跳过 `display:none`/`visibility:hidden`/`opacity:0` 与零尺寸元素、按四向总溢出量降序最多前 10 个主要可见越界子元素；每项含带 `:nth-of-type` 的相对宿主稳定 `selector`、`tag`、`text`（空白折叠后 ≤60 字符）与四向逻辑像素 `overflowPx: { left, right, top, bottom }`（四向任一向 >2 逻辑像素才入选）。
- 它与默认 `warning` 的 `dom-overflow`（对 `img, button, a, p, h1..h4, li, blockquote, pre, table, figure` 特定标签做画布边界几何扫描）是两条不同规则，可同时出现也可分别配置。

### 单页导航 / 切语言失败恢复与熔断

`visual` 主 pass、`offline` 主循环、独立 `probes` 循环在每页处理前统一调用 `prepareTargetPage`（先 `navigateToPage` 后 `ensureLocale`）：

- **失败归因**：`navigateToPage` 抛错发 `navigation-failed`；`ensureLocale` 抛错发 `locale-switch-failed`。两者都是 `bypassRules` 的 `error`，带 `pageIndex`、`locale` 和 `details: { expectedPageIndex, locale, originalError }`，**不带伪造的 `pageId`/`slideId`**；若 best-effort canvas 截图成功（`screenshots/<phase>/nav-failed-NN-<locale>.png`，5s 超时）则附 `screenshot` 路径。若已处于信号中断则直接抛原始错误走中断流程。上报后会 drain 一次 `signals` 丢弃失败页残余信号，避免污染下一页。
- **诚实覆盖数**：失败页**不写入 `pages` 数组**，因此 `summary.pagesChecked` 是实际成功检查并入 `pages` 的覆盖数（可能小于目标页总数），`report.ok: false`、退出码 `1`（除非后续信号中断变为 130/143）。
- **恢复与熔断（`nextNavFailureAction`）**：正常页成功后 `consecutiveNavFailures` 清零；失败时计数 +1，若 `signal.aborted` 立即按中断处理：
  - 每 locale **连续失败达到 3 次**（`MAX_CONSECUTIVE_NAV_FAILURES = 3`）→ `break-locale`，停止该 locale 剩余页，进入下一 locale；
  - 未达上限且后面还有目标页（`hasNextPage`）→ `recoverTargetPage`：整页 reload 回第 1 页 URL（保留 `--query`），重新等 `[data-slidecraft-canvas]`、`ensureLocale` 并注入 capture CSS（`offline` 传 `applyCssOnRecover: false` 不加 capture CSS）；恢复 reload 失败则同样停止当前 locale 剩余页进入下一 locale；
  - 最后一页失败 → 不再 reload，直接进入下一 locale（若无下一 locale 则结束循环）。
  - 因失败多页会继续尝试后续页并执行恢复 reload，总耗时比原先“首错即停”会增加，但有“每 locale 连续 3 次熔断 + 恢复失败即停”的明确上界。
- **probes 测量不完整跳过与后续 pass**：visual 主 pass 或独立 probes 遇到上述失败（或信号中断）会置 `measurementIncomplete = true`。当 visual `probesEnabled` 且测量不完整时：跳过探针基线比较与写入，`report.details.probes` 记为 `{ baselineFile, updateBaseline, baselineUpdated: false, skipped: true, skippedReason: 'incomplete-measurement' }`；非信号中断时再发一条 info 级 `probe-evaluation-skipped`（普通规则，可 `rules` 调）。独立 `probes` 在非信号中断且测量不完整时同样写入上述 `details.probes` 并发 `probe-evaluation-skipped`，随后只为实际测到的记录汇总 `pages` 条目。信号中断时独立 `probes` 直接跳过基线评估（`report.ok` 由中断标记保证为 `false`）。剩余页、visual RM pass（只要信号未中断，即使主 pass `measurementIncomplete` 也照常运行）与后续 locale 仍继续执行。
- **未包单页恢复的边界**：每个 locale 初始 context 的首页打开（`withLocalePageSession` 内的 `page.goto`、`waitForSelector`、首次 `ensureLocale` 与 `applyCaptureCss`）以及 visual RM pass 内层循环的 `navigateToPage`（RM 直接用 `navigateToPage`，不走 `prepareTargetPage`/`handleSlideNavigationFailure`）不在上述单页恢复范围内；这些地方抛错会由 `runSession` 外层捕获，非中断时记一条默认 `error` 的 `qa-exception`（结束当前 session body）并写报告退出 1。独立 probes 循环未启用 `attachSignalCollectors`（无 `signals` 采集器），因此其页面 issue 仅来自 `settle-timeout` 与探针规则。

## 进程、端口与服务器生命周期（硬性约束）

- 不传 `--base-url` 时，QA 在当前 Node 进程内通过 Vite `createServer()` 启动临时服务（`host: '127.0.0.1'`、`strictPort: false`、`hmr: false`）。Vite 内部对数值 `0` 有 `!port` 回退到 5173 的行为，QA 先用一次性 `net.createServer().listen(0, '127.0.0.1')` 获取系统空闲端口传给 `server.listen(port)`，并从 `server.httpServer.address()` 读取实际监听端口写入报告 `serverPort`。整轮复用一个 server、一个 browser，按语言创建干净 `Context`（不每页开浏览器）。
- **进程/信号所有权**：QA 启动 Vite server 后摘除 Vite 自带的 `SIGINT`/`SIGTERM` 与 `stdin 'end'` 退出钩子；`chromium.launch` 设置 `handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false`。QA 自己监听 `SIGINT`/`SIGTERM`：触发同一个幂等、串行化的异步 `cleanup()`（`context.close()`、`browser.close()`、`server.close()`），`process.stdin.pause()`/`unref()`，清理完成、写报告后按中断码退出；另有兜底计时器（15s 信号清理兜底、10s 收尾兜底）防悬挂。不按端口查 PID、不 `taskkill`、不 spawn 长期 Vite 子进程。
- **中断落盘语义（变更注意）**：收到 `SIGINT`/`SIGTERM` 时 `process.exitCode` 设为 `130`/`143` 并 `abortController.abort()`，stdout 打印 `[slidecraft-qa] 收到 <signal>，开始执行统一异步清理…` 与清理后的 `[slidecraft-qa] 信号清理完成 (<signal>)。`。`runSession` 在 body 正常返回或抛错后只要 `session.signal.aborted` 为真就调用 `noteInterrupted()`——因此**业务循环遇 `signal.aborted` 正常 `break` 返回也同样标记中断**：调用 `reporter.markInterrupted()` 并写入一条 `severity: 'info'`、`rule: 'interrupted'` 的 issue（`bypassRules`，即使 `rules` 里设 `'off'` 或 `'info'` 策略也不会把它改成 error/屏蔽它）。落盘 `report.json` 的 **`report.ok === false`**，退出码为 `130`（SIGINT）或 `143`（SIGTERM）。
- **清理真实性与单次 `buildReport()`**：`session.cleanup()` 先并行结算（`Promise.allSettled`）tracked contexts 的关闭与 server 关闭，再关闭 browser（`browser.close()` 统一兜底，幂等缓存 close Promise）。**只有全部关闭成功 `session.cleanupDone` 才为 `true`**；任一关闭失败则 `cleanupDone = false`、打印 stderr 并记录一次 `cleanup-failed`（`bypassRules` `error`，带 `details.reasons`），`finally` 若 cleanup 本身抛异常也会补记 `cleanup-failed`。`report.details.cleanupDone` 如实记录最终值（正常路径 `process-lifecycle` 清理后仍为 `true`）。清理失败会使 `report.ok` 为 `false`、非中断时退出码 `1`。`buildReport()` 在每个 session 收尾只构建一次，写盘、`printSummary` 打印摘要与 `CommandResult.report` 返回值共用同一对象，`finishedAt`/`durationMs` 完全一致（`summary.pagesChecked` 统计 `pages` 中 phase 非 `reduced-motion`/`typography`/`sheets` 的条目数，`summary.checksRun` 为 `pages.length`）。
- 不启动浏览器/server 的命令与边界：
  - `sheets` 在截图目录已有 PNG 时不启动浏览器也不启动 Vite server（报告无 `serverPort`）；但显式 `--run-visual` 或默认目录无图触发 visual 兜底时会先调用 `runVisualCommand`。
  - `snapshot` 与 `verify-snapshot` **不启动浏览器**，只在 SSR 加载时短暂启动 Vite server（`createContentCheckServer` 创建后再 `listen` 系统分配端口）并在 `finally` 与 session cleanup 中关闭。
  - `content` 每个入口创建一个临时 Vite server 并监听系统分配的空闲 TCP 端口（仅 `127.0.0.1`），`finally` 与 session cleanup 双重保障关闭。
  - `offline` 不启动 Vite server、不监听任何端口。
- **`--base-url`**：先 `fetch` 探测可达（非 2xx 或网络异常直接报 `base-url-unreachable`、退出码 `1`、写报告，**不静默 fallback**）；QA 结束后绝不关闭外部服务。

## QA 配置 `slidecraft.qa.config.ts` 汇总示例

只由 QA CLI 在 Node 中用 Vite `loadConfigFromFile` 加载（支持 TS），**不要**在 `src/main.ts` 或课件入口中 import。类型契约见 `src/types.ts` 的 `QaConfig`：

```ts
export default {
  locales: ['zh-CN'],
  rules: {
    'dom-overflow': 'warning',
    'probe-baseline-mismatch': 'error',
    // 'console-error': 'error', // offline/visual 默认 warning；CI 需硬失败时显式开启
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

### 配置 schema 校验（`validateQaConfig`）与路径参数消歧

- `validateQaConfig(config)` 校验项（失败抛 `QaConfigError`，错误消息带字段路径）：
  - 根节点必须是普通对象（非 `null`、非数组、原型为 `Object.prototype` 或 `null`）；
  - `locales`（若提供）必须是**非空、去重的语言数组**，元素限 `'zh-CN' | 'ja' | 'en'`（拒绝写字符串 `'zh-CN'`、空数组、重复项和 `'fr'` 等）；
  - `rules`（若提供）必须是普通对象，每个值的值域严格限 `'error' | 'warning' | 'info' | 'off'`（`'ban'` 或数字等拒绝）；
  - `settleTimeoutMs`（若提供）必须是 `> 0` 的有限数字（拒绝 `0`、负数、`NaN`、`Infinity`）；
  - 子配置 `typography`、`sheets`、`snapshot`（若提供）必须是普通对象；`probes`（若提供）必须是数组。
- 两条配置失败路径与退出码：
  - **CLI 加载磁盘配置**：`runCli` 在解析完参数后调用 `loadQaConfig({ cwd, configFile: parsed.configPath })`（内部走 `validateQaConfig`），文件找不到、Vite 加载失败或 schema 不通过都会打印 `QA 配置加载失败：...` 并返回退出码 **`1`**，**不启动 session、不写新 `report.json`**。
  - **程序化 `run*Command({ config })`**：`runVisualCommand`、`runSmokeCommand`、`runProbesCommand`、`runOfflineCommand` 在 session body 最开头调 `validateQaConfig(config)`，失败发 `qa-config-invalid`（`bypassRules` `error`），在 `prepareHttpTarget` 起 server/browser 前结束，写报告、`report.ok: false`、返回退出码 `1`。注意 `runContentCommand`、`runSheetsCommand`、`runSnapshotCommand`、`runVerifySnapshotCommand` 本身不在 session body 里调 `validateQaConfig`（磁盘配置仍由 CLI 的 `loadQaConfig` 统一校验）。
- **`configFile` vs `viteConfigFile` 消歧（程序化调用方极易混淆）**：
  - `loadQaConfig({ cwd, configFile })` 中的 `configFile` 指 **QA 配置文件 `slidecraft.qa.config.ts`**。
  - 命令选项（`VisualOptions`/`SmokeOptions`/`ProbesOptions`/`OfflineOptions`/`SheetsOptions`）与 `TargetSessionOptions` 里的 `viteConfigFile` 指 **Vite 配置文件**；这些命令选项里的 `configFile` 是 **Vite 配置文件的兼容别名**。`startQaServer({ cwd, root, configFile, viteConfigFile })` 同时接受 `configFile`（Vite config）与 `viteConfigFile` 别名。
  - `resolveViteConfigFile({ configFile, viteConfigFile }, cwd)`：两者同时传入且解析后的绝对路径不同则抛错（`Vite 配置文件参数冲突：...`），否则返回 `viteConfigFile ?? configFile`（相对路径按 `cwd` 解析比较，同一文件写 `./vite.config.ts` 与 `vite.config.ts` 不算冲突）。CLI `--vite-config <path>` 映射到命令选项的 `viteConfigFile`（不是 `--config`）。

`warning` 默认不影响退出码（`report.ok` 只要求 `summary.errors === 0` 且未中断），`info` 仅记录（被降为 `info` 的普通检查项同理）。只有 `error` 级 issue 或 `interrupted` 内部中断标记会使 `report.ok` 为 `false`（退出码 `0`/`1`，信号中断 `130`/`143`；参数错误 `2` 和 CLI 配置加载失败 `1` 不写新报告，见上节表格与提醒）。

## 公共入口、barrel 导出与源码目录结构

### 公开子路径与 barrel 契约

包 `exports` 保持三个公开代码子路径（外加 `./package.json`），所有原有导出名字均未删除：

- **`@slidecraft/qa`**（`.` → `./src/index.ts`）：
  - CLI 与配置：`runCli`、`loadQaConfig`、`validateQaConfig`、`QaConfigError`（后两个为 Wave 1 追加导出）；
  - 命令与 smoke 判定函数：`runContentCommand`、`runContentCli`、`runVisualCommand`、`runSmokeCommand`、`runOfflineCommand`、`runSheetsCommand`、`runProbesCommand`、`runSnapshotCommand`、`runVerifySnapshotCommand`、`isOverviewDialogOpen`、`isLanguageMenuOpen`、**新增 additive** `isNotesDialogOpen`、`isHelpDialogOpen`（四个弹层/菜单判定函数现成对齐）；
  - 内容与模块图：`checkDeckContent`、`validateDeckDefinition`、`formatContentIssue`、`findForbiddenModules`、`findForbiddenHtmlMarkers`、`moduleGraphGuard`；
  - 工具与 profile：`settlePage`、`toLogicalRect`、`launchEdge`、`QaSetupError`、`startQaServer`、`engineeringBlueprintTypographyProfile`、`resolveTypographyOptions`、`buildSnapshotData`、`diffSnapshots`、`matchesAllowPath`、`findMatchingAllowRule`；
  - 类型导出（`export type`）：`QaConfig`、`QaIssue`、`QaReport`、`CommandResult`、`Severity`、`RuleSetting`、`ProbeConfig`、`ProbeSpacingConfig`、`ProbeMetricField`、`ContentCheckResult`、`ContentIssue`、`DeckSnapshotFile`、`SnapshotDiff`、`SheetsManifest`、`SheetManifestItem`。
- **`@slidecraft/qa/content`**（`./src/content-entry.ts`）：已从 `export *` 改为**全名显式导出**，避免内部符号经 `export *` 意外泄漏成公共 API；原有 13 个运行时 value 导出与全部 type 导出保持不变：
  - value（13 个）：`SUPPORTED_LOCALES`、`DECK_THEMES`、`SLIDE_DENSITIES`、`REPO_ROOT`、`DEFAULT_CONTENT_ENTRY`、`DEFAULT_CONTENT_ENTRIES`、`createContentCheckServer`、`validateDeckDefinition`、`resolveDeckExport`、`checkDeckContent`、`formatContentIssue`、`runContentCommand`、`runContentCli`；
  - type：`ContentIssue`、`ContentCheckOptions`、`ContentCheckResult`、`ContentCommandOptions`。
- **`@slidecraft/qa/module-graph`**（`./src/module-graph.ts`）：导出 `findForbiddenModules`、`findForbiddenHtmlMarkers`、`moduleGraphGuard`。
- **`runContentCli` 已标记 `@deprecated`**（根入口和 `@slidecraft/qa/content` 仍保留导出）：现在只是 `src/content-cli.ts` 中 `runCli(['content', ...argv])` 的薄包装，不再走旧的独立短解析器。行为差异：`runContentCli(['--help'])` 打印主 CLI 完整帮助并返回 `0`；非法、未知、缺值或不属于 `content` 白名单的参数按主 CLI 规则报参数错误返回 **`2`**（不写新报告）。新代码推荐直接用 `slidecraft-qa content` 或 `runCli(['content', ...])`。
- **内部模块整理（非公共 breaking change）**：内部未公开子路径文件清理了不再使用的死导出（如 `resolveOutDir`、`resolveEffectiveProbes`、`RunContextOptions`、`languageListbox`），它们不在 `exports` 暴露的任何公共入口上，不影响上述三个子路径的契约。`QaPeerMissingError`（`src/errors.ts`）为内部错误归因类，不在根 barrel 公开导出列表中。

### `src` 目录结构与分层约束

```text
packages/qa/src/
├─ cli.ts                     # HELP_TEXT、parseArgs、按命令 flag 白名单、数值与 --slides 预检、runCli
├─ config.ts                  # loadQaConfig、validateQaConfig、QaConfigError、SUPPORTED_QA_LOCALES
├─ index.ts                   # 根 barrel（显式导出公共 API）
├─ content-entry.ts           # @slidecraft/qa/content 显式 barrel
├─ content-cli.ts             # @deprecated runContentCli 薄包装
├─ errors.ts                  # 内部 QaPeerMissingError（code = qa-peer-missing）
├─ module-graph.ts            # @slidecraft/qa/module-graph 与根 barrel 的模块图守卫
├─ lifecycle.ts               # runSession、cleanup、信号处理、prepareHttpTarget、TargetSessionOptions
├─ reporter.ts                # QaReporter（resolveSeverity、bypassRules、markInterrupted、buildReport）
├─ server.ts                  # startQaServer、resolveViteConfigFile、resolveViteRoot、allocateOsPort
├─ settle.ts                  # settlePage 真实总预算实现
├─ metrics.ts                 # toLogicalRect、自包含 measureDataOverflowInBrowser / measureDomOverflowInBrowser
├─ deck-info.ts               # Hash 跳页、ensureLocale、capture CSS、resolveTargetSlides/LocalesStrict
├─ page-signals.ts            # attachSignalCollectors（drain 原子游标、allPageErrors）
├─ navigation-recovery.ts     # prepareTargetPage、nextNavFailureAction、reportNavigationFailure、recoverTargetPage
├─ page-visitor.ts            # context/页面会话骨架（withLocalePageSession 等）、失败恢复调度、懒截图缓存、offline route guard
├─ typography.ts              # engineeringBlueprintTypographyProfile、resolveTypographyOptions、typography 扫描
├─ snapshot.ts                # DeckSnapshotFile 构建、diff 与 allowChanges 匹配、loadDeckForSnapshot
├─ probes.ts                  # 薄 facade：保留 probes 原有导出契约，转发自 ./probes/*
├─ probes/
│  ├─ config.ts               # validateProbesConfig、pages 合法性/越界/未匹配判定、probeEntryKey、spacings 规范化
│  ├─ measure.ts              # measureProbeInBrowser（自包含）、applyProbeMeasurementResult、applyProbeIssuesToVisualPages
│  ├─ baseline.ts             # canWriteProbeBaseline、比较 diff、probeMeasurementErrorIssue、selector-changed
│  ├─ baseline-io.ts          # readBaselineFile、writeBaselineFileAtomic（rename 前查 signal）
│  └─ evaluate.ts             # evaluateProbesAndBaseline（普通比较与 update 写入门禁分支）
├─ content-check.ts           # 薄 facade：保留 content-check 原有导出契约，转发自 ./content-check/*
└─ content-check/
   ├─ constants.ts            # SUPPORTED_LOCALES、DECK_THEMES、SLIDE_DENSITIES、REPO_ROOT 等
   ├─ types.ts                # ContentIssue、ContentCheckOptions、ContentCheckResult、pushIssue
   ├─ server.ts               # createContentCheckServer、PEER_PACKAGE_NAMES（optional peer 加载）
   ├─ rules.ts                # validateDeckDefinition 结构/语言/类型校验
   ├─ static.ts               # 自包含静态 density 标签解析与 checkStaticDensity
   ├─ check.ts                # checkDeckContent、resolveDeckExport、peer/附件超限错误归因
   └─ format.ts               # formatContentIssue
└─ commands/                  # content.ts / visual.ts / smoke.ts / offline.ts / sheets.ts / probes.ts / snapshot.ts
```

分层硬约束：

- 所有传给 `page.evaluate(fn, arg)` 的浏览器内 `*InBrowser` 函数（如 `measureProbeInBrowser`、`measureDataOverflowInBrowser`、`measureDomOverflowInBrowser`、`collectTypographyFindingsInBrowser` 及 settle 内部函数）**必须自包含**：只使用参数与浏览器全局对象，不闭包引用模块级变量或其他 helper，否则序列化进浏览器后会抛 `ReferenceError`。
- `src/probes.ts` 与 `src/content-check.ts` 是保留原导出契约的薄 facade，外部 import 路径与导出名保持稳定。
- `page-visitor.ts` 只负责 context/页面会话骨架（`withLocalePageSession`、`probeDeckRuntimeInfo`）、导航失败恢复调度（`handleSlideNavigationFailure`）、懒截图缓存（`createPageScreenshotter`）与 offline route guard：**不 import `commands/*`，也不启动 server 或分配端口**。因此 `offline` 使用它时在自己的 `net-guard` 下依然零 TCP 监听。

## 模块图守卫与测试夹具

- `src/module-graph.ts` 导出 `findForbiddenModules`、`moduleGraphGuard`（Vite/Rollup 插件，同时检查 `this.getModuleIds()`、`chunk.modules` 和 HTML 资产中的 QA/Playwright 特征字符串）、`findForbiddenHtmlMarkers`。子路径 `@slidecraft/qa/module-graph` 供 `vite.config.ts` 使用（如 `examples/external-minimal` 与 `examples/external-blueprint`），只存在于 Node 构建配置中。
- `fixtures/zh-only`：`locales: ['zh-CN']`、3 页，含本地 SVG、`ImageFigure`、`?attachment` 附件与 `EdgeProbe.vue` 的 `?case=...` 负向探针：`overflow`、`infinite-animation`、`reduced-motion-hidden`、`fake-overview`、`leftover-language-option`、`remote-image`、`runtime-error`、`broken-smoke`、`broken-language-menu`，以及`typography-bad`（禁用字重 500、13px/12px 小字号、嵌套重复、exception 标签与 `display:none` 对照）、`probe-baseline` / `probe-shift`（含 `.edge-probe-anchor`、`.edge-probe-box` 及 12px→37px margin-top 布局变化）、`broken-image-preview`（拦截预览按钮点击使预览打不开）、`broken-touch-swipe`（捕获阶段拦截 touchstart/touchend 使滑动不翻页）。
- `fixtures/partial-en`：`locales: ['zh-CN', 'en']`，英文缺 `bullets`/`subtitle`/`notes` 等可选字段，验证回退到 `defaultLocale` 且不误报键集合不一致。
- `templates/AGENTS.md`：可复制到新独立课件根目录的 AI 协作规则模板（包含 11 条协作规则与推荐自验证顺序）。
- 测试分层：完整 `npm test`（`node --test --test-concurrency=1 tests/*.test.mjs`）串行跑 `tests/*.test.mjs` 下全部文件（每个文件恰好一次），覆盖语言与内容、QA 失败与报告、离线断网、生产隔离及端口/进程清理、干净临时目录联网 `npm install` 外部 `file:` 安装（`production-install.test.mjs`），以及 `sheets`、`typography-probes`、`snapshot`、`smoke-media-touch` 和全部 `*-unit.test.mjs` 纯单测。日常快速预检用 `npm run test:unit`（`node --test --test-concurrency=1 tests/*-unit.test.mjs`，只跑以 `-unit.test.mjs` 结尾的纯单测，不开 Edge、不访问外网；新增纯单测须以 `-unit.test.mjs` 命名才会纳入快测层，但它已在 `npm test` 的 `tests/*.test.mjs` 覆盖内，不会漏跑）。完整 `npm test` 涉及全系统无头 Edge 计数与固定端口预占（`process-lifecycle.test.mjs`），不要同时并行运行两套完整 QA 测试或与其他开 Edge 的进程混跑。
