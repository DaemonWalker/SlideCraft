# @slidecraft/qa

SlideCraft 的官方 Node.js 侧质量检查包（**绝不进入浏览器运行时或离线 `dist/index.html`**）。通过 `playwright-core` 驱动本机 Microsoft Edge，在进程内通过 Vite Node API 创建临时开发服务器或断网打开 `file://` 单文件构建产物执行检查。

## 安装、依赖与 bin

- 包入口与运行环境：自 `0.2.0` 起 `@slidecraft/qa` 的 `exports` 指向预编译 `./dist/*.js`（配套 `./dist/*.d.ts`）：`.` → `./dist/index.js`、`./content` → `./dist/content-entry.js`、`./module-graph` → `./dist/module-graph.js`，另含 `./package.json`。`package.json` 声明 `"engines": { "node": ">=22.18" }`。包内运行的是纯 ESM JS（不依赖 Node 对 `node_modules` 内 `.ts` 的类型擦除），支持 `file:` 软链与 `npm pack` tarball 真实目录两种安装方式。
- **构建与源码双兼容**：`npm run build` 执行 `tsc -p tsconfig.build.json && node scripts/postbuild.mjs`（`noEmit: false`、`rewriteRelativeImportExtensions: true`、`declaration`/`sourceMap`/`declarationMap`），postbuild 将 TS 5.7 在 `.d.ts` 中保留的 `.ts` 说明符改写为 `.js` 并校验无残留；`prepack` 自动构建，`typecheck` 仍为 `tsc --noEmit`。`src/**/*.ts` 继续写可擦除 TS（禁 `enum`/`namespace`/参数属性、类型用 `import type`/`export type`）且相对 import 带 `.ts` 后缀，使仓库内 `.mjs` 单测能直接加载 `src/*.ts` 源码。消费方 `vite.config.ts` 从 `@slidecraft/qa/module-graph` 导入的是已编译 `.js` + `.d.ts`，消费方 `tsconfig.json` **不需要**开启 `allowImportingTsExtensions`。
- CLI bin：`slidecraft-qa`（`./bin/slidecraft-qa.mjs` 薄包装，import `../dist/cli.js` 的 `runCli()`，npm 安装后自动生成 POSIX shim 与 Windows `.cmd`/`.ps1` shim，npm pack/install 会保证 bin 可执行位；将返回码写入 `process.exitCode`，未预期异常打栈并置退出码 `1`）。
- 运行时硬依赖（声明在本包自身 `dependencies`）：
  - `playwright-core`（不使用完整 `playwright` 包，不下载 Chromium，驱动本机 Edge）；
  - `sharp`（用于 `sheets` 纯 Node 拼图，自带 libvips 预编译二进制，不需要 Python/Pillow，也不使用外部 `.qa/node_modules` 绝对路径）。
- `vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue`、`@vue/compiler-sfc`、`@vue/server-renderer` 声明为 optional `peerDependencies`（`peerDependenciesMeta` 全部 `optional: true`）。`vite`（`createServer` 与 `loadQaConfig` 的 `loadConfigFromFile`）、`@vitejs/plugin-vue` 与 `@slidecraft/core/vite` 由 `src/resolve-peer.ts` **优先从消费工程 `cwd` 解析 ESM 入口**（`createRequire` 仅此一个模块使用，解析 `exports` 的 `module-sync`/`import`/`default` 条件而非 CJS `require` 入口），失败回退 QA 自身上下文，仍失败报 `QaPeerMissingError`（继承 `QaSetupError`，code 为 `qa-peer-missing`）。`@vue/compiler-sfc` 为源码静态 import（随包安装到消费方 `node_modules` 后正常解析，或随 `vue` 自带），SSR 烟测用原生 `import('vue')` 与 `import('@vue/server-renderer')`。缺 peer 时报不可被 `rules` 屏蔽的 `qa-peer-missing` `error`（`suggestion` 给出 `npm install -D <pkg>`），不会误归为 `module-load-failed` 或 `qa-exception`。版本升级与变更记录见 [`CHANGELOG.md`](./CHANGELOG.md)。
- 包分发 `files` 为 `dist`、`bin`、`templates`、`docs`、`README.md`、`CHANGELOG.md`（不分发 `src/` 与测试 `fixtures/`；运行时只从调用方项目读取被检查源码，不从 QA 包内读源码模板）。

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
                              [--interaction-states | --no-interaction-states] [--update-baseline] [--baseline-file <file>] [--tolerance <px>] [--settle-timeout <ms>]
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

- `--out-dir <dir>`：报告与截图目录，默认 `<cwd>/.slidecraft-qa`（已被根 `.gitignore` 忽略）。进入 `runSession` 的命令结束时写 `<outDir>/report.json`（最新一次）与 `<outDir>/<command>-report.json`，两者都采用原子写（先写 `<file>.<pid>.tmp` 再 `rename` 覆盖）；若 `<command>-report.json` 写入失败，不静默忽略：`report.json` 仍会落盘，并在 `report.details.commandReportWriteError` 与 stderr warning 中记录原因。截图存于 `screenshots/<phase>/`（文件名含页码、页面 ID、语言），拼图存于 `sheets/`。JSON 中截图路径只保存相对路径，不输出 Base64。
- `--edge-path <path>`：显式指定 `msedge.exe`（也可用环境变量 `SLIDECRAFT_EDGE_PATH`）。未指定时先尝试 `channel: 'msedge'`，失败后回退常见 Edge 安装路径；显式路径不存在（`browser-path-invalid`）或启动失败（`browser-launch-failed`）会非零退出并写报告，不静默回退。
- `--headed`：有头模式（默认 `headless: true`）。`--query <string>` 给页面 URL 附加查询参数（如 `"?deck=blueprint"`）。
- `--config <path>`：指定 QA 配置文件 `slidecraft.qa.config.ts` 路径（默认在 `cwd` 下查找同名文件），**不是** Vite 配置文件。配置加载或 schema 校验失败在 CLI 启动 session 前返回退出码 `1`，同时写本轮 `ok: false` 失败报告覆盖同名 `report.json`（及 `<command>-report.json`，rule 为 `qa-config-invalid`）。
- `--settle-timeout <ms>`：页面 `settlePage` 总预算（毫秒），需 `> 0`，在 `visual`/`smoke`/`offline`/`probes` 生效（已写入 `HELP_TEXT`）。取值优先级 `options.settleTimeoutMs`（CLI）→ `config.settleTimeoutMs` → 默认值（visual/offline/probes 为 `3000`，smoke 小视口步骤为 `2500`）。**`smoke --settle-timeout` 只调整等待预算，不产生 `settle-timeout` 规则 issue**（`settle-timeout` 由 visual 主/RM、offline 等实际检查 settle 的命令发出）。
- `--help` / `-h`：打印帮助并返回 `0`；不带命令且不带 `--help` 时打印帮助并返回 `1`。

### 各命令参数白名单与数值域预检

每个命令只接受自身白名单内的 flag（外加 `--help`/`-h`）。解析器认识但当前命令不支持的跨命令参数、未知参数（如 `--unknown-flag`）和无法识别的位置参数都会报参数错误，返回退出码 **`2`**。白名单如下：

| 命令 | 允许的 flag（除通用 `--out-dir`、`--config` 外） |
| --- | --- |
| `content` | `--entry`（可重复多个） |
| `visual` | `--root`、`--vite-config`、`--base-url`、`--edge-path`、`--headed`、`--query`、`--slides`、`--locales`、`--no-reduced-motion`/`--reduced-motion`、`--typography`/`--no-typography`、`--probes`/`--no-probes`、`--interaction-states`/`--no-interaction-states`、`--update-baseline`、`--baseline-file`、`--tolerance`、`--settle-timeout` |
| `smoke` | `--root`、`--vite-config`、`--base-url`、`--edge-path`、`--headed`、`--query`、`--settle-timeout`（**不支持 `--slides`/`--locales`**） |
| `offline` | `--html`、`--query`、`--headed`、`--edge-path`、`--slides`、`--locales`、`--settle-timeout`（**不支持 `--base-url`/`--root`/`--vite-config`**） |
| `sheets` | `--from-dir`、`--columns`、`--rows`、`--per-sheet`、`--thumb-width`、`--format`、`--quality`、`--slides`、`--locales`、`--locale-group`/`--no-locale-group`、`--run-visual`、`--no-visual-fallback`、`--root`、`--vite-config`、`--base-url`、`--query`、`--headed`、`--edge-path`（**不支持 `--update-baseline`**） |
| `probes` | `--root`、`--vite-config`、`--base-url`、`--query`、`--headed`、`--edge-path`、`--slides`、`--locales`、`--update-baseline`、`--baseline-file`、`--tolerance`、`--settle-timeout`（**不支持 `--typography`**） |
| `snapshot` | `--entry`（只接受单个）、`--file`、`--allow`、`--update` |
| `verify-snapshot` | `--entry`（只接受单个）、`--file`、`--allow` |

其他在启动 server/session 前预检的参数规则（违反即退出码 `2`，并写本轮失败报告覆盖同名 `report.json`）：

- `--update` 仅 `snapshot` 可用；`--update-baseline` 仅 `probes` 或 `visual` 可用（`verify-snapshot` 绝不会改写快照或基线）。
- `--slides` 语法：只接受正整数、`A-B` 闭区间（`A >= 1` 且 `A <= B`）及它们的逗号组合（段首尾空白会 trim），如 `'1'`、`'1-2'`、`'2,3'`、`' 1 , 2-3 '`；拒绝 `'abc'`、`'3-1'`、`'0'`、`'-3'`、`'1-'`、`'1,,2'`、`'1,'`、空串等（`validateSlidesListSyntax`）。该预检对所有带 `--slides` 的命令（含 `sheets`）生效。
- 数值域预检：`--columns`/`--rows` 必须是 `1..8` 整数；`--per-sheet` 必须是 `1..columns×rows` 整数（未传 `--columns`/`--rows` 时按默认 `3×2`，即 `1..6`），以上越界（含 `--columns 9`、`--per-sheet 7`）都在 CLI 预检走退出码 `2` 并写 `cli-args-invalid` 失败报告；`--thumb-width` 必须是 `160..1920` 整数；`--quality` 必须在 `1..100` 之间；`--format` 只能是 `jpeg` 或 `png`；`--tolerance` 必须是 `>= 0` 的有限数字；`--settle-timeout` 必须是 `> 0` 的有限数字（`0` 在 CLI 预检直接拒绝，不会回退默认值）。
- `visual` 的 `--probes` / `--no-probes`：只有 `config.probes` 非空时才启用 probes 比较（默认即随非空配置启用，`--no-probes` 跳过）；显式传 `--probes` **不会**在未配置或空 `probes` 时凭空开启探针，也不会在独立 `probes` 命令里改变“未配置探针报 `probes-config-invalid`”的语义。

> **预检失败报告与残留报告提醒**：退出码 `2`（CLI 参数语法/参数域/白名单/`--slides` 预检失败）与退出码 `1` 的配置文件加载/schema 失败虽然发生在 session 启动前，**同样会写本轮失败报告覆盖 `<outDir>/report.json`**（`command` 为合法子命令时同时覆盖 `<command>-report.json`），不会留下可被误读为本次通过的旧 PASS 报告。报告写入前用容错预扫描提取 `--out-dir X` / `--out-dir=X`（缺失或空值等无效值回退默认 `<cwd>/.slidecraft-qa`）。失败报告特征：
>
> - `ok: false`，本轮真实 `startedAt`/`finishedAt` 与新生成的 `runId`，`pages` 为空、`summary.pagesChecked` 为 `0`；
> - `issues` 含且仅含一条 `bypassRules` 的 `error`：参数预检错误 `rule` 为 `cli-args-invalid`（`details.failureStage: 'cli-precheck'`，含 `details.allowedFlags` 与该命令允许 flag），配置加载/schema 错误 `rule` 为 `qa-config-invalid`（`details.failureStage: 'config-load'`、`details.configPath`）；`message` 含原始错误消息，`suggestion` 附该命令允许 flag 列表或 `--help` 指引；
> - `command` 填解析到的合法子命令；无法识别子命令时填 `'cli'`，原始位置参数 token 记在 `details.unrecognizedCommand`（此时只写 `report.json`，不生成 `cli-report.json`）；
> - 例外：`--help`（退出 `0`）与不带命令只打印帮助（退出 `1`）不写报告。自动化读取方仍建议按运行隔离 `--out-dir`（如 `runs/<timestamp>-<pid>`）并先检查子进程退出码，再读本次目录下的报告。

### 报告顶层 `runId`、`coverage` 与 `summary.pagesChecked` 口径

- 所有经 `QaReporter.buildReport()` 生成的报告都带顶层 **`runId: string`**（每个 reporter 实例用 `crypto.randomUUID()` 生成一次，同一次 session 写盘、打印摘要与返回值共用同一 `runId`）和本轮时间 `startedAt`/`finishedAt`/`durationMs`。
- 顶层可选 **`coverage`**（目前由 `visual` 填充）字段口径：
  - `slideCount`：探测到的运行时总页数（拿到 `probeDeckRuntimeInfo` 结果后立即写入 `options.slideCount` 与 `coverage.slideCount`，后续因 `--locales`/`--slides` 越界或探针页码越界提前 return 也不会缺失）；
  - `targetSlides`：本次要求巡检的页码数组（1 基）；
  - `testedByLocale`：主 pass 每个 locale **实际完成测量并写入 `pages`** 的页码数组；
  - `skippedByLocale`：主 pass 因连续导航失败熔断（`max-consecutive-failures`）、恢复失败（`recovery-failed`）或 locale 会话异常提前终止而**从未尝试（既未成功也未记失败 issue）** 的剩余页码；被尝试但导航失败的页记在各 locale 的 `navigation-failed`/`page-error` 中，不混入 `skippedByLocale`；
  - `reducedMotionSkipped` / `reducedMotionSkipReason`：RM pass 是否**整体未进入**（原因如 `disabled-by-option`、`disabled-by-config`、`shell-probe-failed`、`target-slides-invalid`、`probe-pages-unmatched`、`interrupted` 等）及原因；部分页/locale 未测不置 `reducedMotionSkipped: true`，而是记录在下面两个数组字段；
  - `reducedMotionTestedByLocale` / `reducedMotionSkippedByLocale`：RM pass 每 locale 实际完成测量的页码与因熔断/异常未测的页码（配置 `excludeSlides` 排除的页不计入实测数组）。
- **`summary.pagesChecked` 保持原公式不变**：统计 `pages` 中 `phase` 不是 `'reduced-motion'`、`'typography'`、`'sheets'` 的条目数（`summary.checksRun` 为 `pages.length`）。因此 `visual` 按 locale 累加主 pass 成功页数（不含导航/测量失败页）；`content`/`sheets`/`snapshot`/`verify-snapshot` 恒为 `0`；`smoke` 有 1 条汇总 `pages` 记录故为 `1`。需要精确到每语言实测/未测页集合时读 `coverage.testedByLocale` / `coverage.skippedByLocale`，或按 `(locale, pageIndex)` 去重过滤 `pages` 中 `phase === 'visual'` 的行。

### 退出码与目标页 / 语言参数

- **`0`**：检查通过（`report.ok === true`，无 `error` 级 issue 且未中断）。
- **`2`**：CLI 参数语法错误、参数值域预检失败、当前命令不支持的跨命令 flag、未知参数、位置参数无法识别、`--slides` 格式错误，或多值限制违反（`snapshot`/`verify-snapshot` 传多个 `--entry`）。均在 server/session 启动前早退，写本轮 `ok: false` 失败报告（`cli-args-invalid`，`bypassRules` `error`）覆盖同名 `report.json`（及合法 `<command>-report.json`）。
- **`1`**：检查失败（写报告，`report.ok: false`）、外部真值不匹配（`slide-count-mismatch`/`deck-id-mismatch`）、运行时目标页/语言范围校验失败（`target-slides-invalid`/`target-locales-invalid` 等，写报告）、QA 配置文件加载或 schema 校验失败（含 `rules` 未知规则名；CLI 在 `loadQaConfig` 阶段捕获，**写 `qa-config-invalid` 失败报告覆盖同名报告**）、任意程序化 `run*Command` 传入非法 `config`（统一在 `runSession` 开头执行 `validateQaConfig`，发 `bypassRules` 的 `qa-config-invalid` 后在起 server/browser/拼图或写快照前结束，写报告退出 `1`）、`QaSetupError`（`vite-root-invalid`、`browser-*`、`base-url-unreachable`，写报告）或运行时未预期异常 `qa-exception`（`bypassRules` `error`，写报告）。
- **`130` / `143`**：`SIGINT` / `SIGTERM` 信号中断（详见下文生命周期与中断章节）。
- 运行时 `--slides` 范围校验：CLI 语法预检只看数字与区间形态，不查总页数。`visual`/`probes`/`offline` 在探测到 `slideCount` 后用 `resolveTargetSlidesStrict` 严格校验页码必须在 `1..slideCount` 内且解析结果非空（如 `--slides 99` 超出总页数、程序化传入空数组 `[]` 等），失败发 `target-slides-invalid`（`bypassRules` `error`），写报告、`report.ok: false`、退出码 `1`。程序化数组 `slides`（如 `['2', '3']`）同样支持。
- 运行时 `--locales` 校验：`resolveTargetLocalesStrict` 接受逗号分隔字符串（如 `'zh-CN,en'`）或字符串数组，按逗号拆分/逐项 trim、过滤后要求非空、元素必须属于 `'zh-CN' | 'ja' | 'en'`，返回去重后的非空数组；拒绝 `''`、空数组 `[]`、空段、非法语言（如 `'fr'`）或非字符串/非数组类型，失败发 `target-locales-invalid`（`bypassRules` `error`），写报告、`report.ok: false`、退出码 `1`。优先级为 `--locales`（`options.locales`）→ `config.locales` → 运行时 `.app-shell[data-locales]`（`deck.locales ?? [deck.defaultLocale]`）。**不要求 locales 是 `deck.locales` 的子集**：课件只声明 `zh-CN` 时也允许传 `--locales ja` 去检查框架界面语言切换/回退（若页面 UI 语言选择器切不到目标语言导致 `ensureLocale` 失败，则按 `locale-switch-failed` 如实报错）。

## 各命令详细契约

### `content` 与 `visual`（含 reduced-motion / typography / probes pass）

- **`content`**：创建进程内临时 Vite server（`configFile: false`、系统分配端口、`hmr: false`、`attachmentLimits()` + `vue()`、`resolve.dedupe: ['vue']`），用 `ssrLoadModule` 加载含 `.vue`、SVG、`?attachment` 的课件入口并校验结构（ID/语言/`theme`、基础语言必填 `title`/`section`、`messages.title`、字段类型与 MessageValue、静态 `density`、`invalid-tone`（`Card`/`Callout` `tone` 属性字面量、`SequenceDiagram` `:participants` 与 `ArchitectureDiagram` `:edges` 对象字面量数组中的 `tone` 字符串字面量，动态非字面量表达式跳过；合法值提示含“蓝色用 `accent`、绿色用 `success`”）、`diagram-items-limit`（`CycleDiagram` 模板静态 `:items="[...]"` 无 spread 数组字面量长度 >5；动态绑定交给运行时标记检查）、`slide-self-reference` 静态自引用检查、模板 `t()`/`tm()` i18n 路径与类型、自定义 key 点号检查、`requireNotes`、资源解析），随后在静态/结构校验 **0 error**（`message-key-invalid` 等普通 warning 不阻断）时默认执行 **SSR 渲染烟测**（见下）。默认入口：优先 `<cwd>/src/deck/index.ts`（或 `<cwd>/index.ts` 配套 `slides/`）；仅当 `<cwd>/package.json` 的 `name === 'slidecraft-workspace'` 时回退 `<cwd>/decks/demo/index.ts` 与 `decks/blueprint/index.ts`（不再从子目录或 `node_modules` 向父级拼仓库路径；其他目录若无本地入口则报该期望路径不存在）。`--entry` 可重复，`finally` 关闭 server。
  - 导出解析 `resolveDeckExport`：优先取 `mod.default`（必须是含 `slides` 数组的普通对象；若 `default` 已存在但不是合法 deck，直接报 `deck-export-missing`、不再回退找命名导出），无 `default` 时遍历模块导出值找第一个含 `slides` 数组的普通对象。
  - `slide-self-reference`（默认 `error`，`bypassRules`）：`static.ts` 用 `@vue/compiler-sfc` 的 `parse` + `compileScript` 收集 `<script setup>`/`<script>` import 绑定（含 `<script>` AST import 补充提取），遍历模板 AST 中组件标签（含 `<Slide>`、`<slide>`、自闭合；排除 `<component :is>`），若 `capitalize(camelize(tag)) === capitalize(camelize(文件 stem))` 且对应绑定不存在则报错。`message` 说明会因 Vue `selfName` 隐式自引用而自递归挂载导致栈溢出，`suggestion` 给出两种修复（`import { Slide } from '@slidecraft/core'` 或推荐 `import { Slide as SlideLayout } from '@slidecraft/core'` + `<SlideLayout>`）。模板内含 `<!-- slidecraft-allow-self-reference -->` 注释可豁免（仅供有意递归的组件使用）。**不可**通过 `rules['slide-self-reference']` 调为 `'off'`/`'warning'`（与 `qa-peer-missing` 一样走 `bypassRules`，防止自递归致命页被配置放过）。
  - **SSR 渲染烟测**（`ssr-smoke.ts`，默认开启）：仅当入口模块加载成功且 `validateDeckDefinition`（含静态 `density`/`slide-self-reference`/`i18n-*` 规则）未产生任何 error 时运行（因此静态已能确定的缺键/类型错误优先报第一手 `i18n-*`，不再让 SSR 里 `tm(...)` 返回 undefined 后的 `.map` 二次异常刷屏；仅产生 `message-key-invalid` warning 时仍照常跑 SSR 烟测）。通过 Vite SSR `ssrLoadModule('@slidecraft/core')` 取框架真实的 `DeckSlide` 轻量 provider 与 `registerDeckMessages`/`useI18n`（QA 源码不静态 import core 运行时），原生 `import('vue')` 的 `createSSRApp`/`h` 与 `import('@vue/server-renderer')` 的 `renderToString` 渲染 `h(DeckSlide, { deck, slide })`；先调用 `registerDeckMessages(deck)` 注册各语言 `messages` 与页面 `content`，每次渲染前 `useI18n().setLocale(locale)`（烟测结束恢复原 locale），满足 `useSlideI18n()` 对 `slideContextKey` 注入与消息查找的需求。逐页逐语言独立 `try/catch`，带 10s `Promise.race` 超时与 16 MiB HTML 长度上限保护，Vue `warnHandler` 收集的警告附入失败 issue 的 `details.vueWarnings`（不刷爆 stderr）；捕获异常发 `slide-render-failed`（默认 `error`，`path: 'component.render'`，带 `slideId`、`locale`、页面 SFC `file`（无 `__file` 时回退入口 `entry`）、原始 `error.message` 与截断至 4000 字符的 `details.stack`），不阻断后续页面或语言。关闭方式：在 `slidecraft.qa.config.ts`（或 `QaConfig`）设 **`ssrSmoke: false`**（`validateQaConfig` 校验其必须为 boolean），或把 `rules['slide-render-failed']` 设为 `'off'`/`'warning'`；`checkDeckContent` 也支持 `options.ssrSmoke` 显式覆盖。程序入口调用 `checkDeckContent({ config })` 或 CLI `runContentCommand` 自动透传配置中的 `ssrSmoke`。
  - **SSR 烟测边界（重要）**：SSR 烟测只做“模块加载 + `setup`/模板 render 不抛异常”前置门禁，**不执行** `onMounted`/`onUnmounted`、`ResizeObserver`、真实 DOM 尺寸/溢出测量、键盘/点击等浏览器事件，也不对渲染结果 HTML 里字面 key 形态做字符串猜测（模板路径由前面的静态 i18n AST 规则负责）。SSR 烟测通过、`vue-tsc` 通过、`vite build` 通过都**不代表浏览器渲染视觉合格**，必须再跑 `visual` + `sheets` 实看截图（`TabPanel`/`StepReveal` 非初始态可跑 `visual --interaction-states` 自动巡检；图片预览打开态仍需人工抽查）。当前 `decks/demo`、`decks/blueprint`、`templates/slides` 与两个外部示例的 core 公共组件在 SSR 下均可正常渲染（浏览器 API 均在生命周期钩子内或已有 `typeof window` 守卫），无需关闭默认开关。
  - **i18n 与 key 静态规则（`content-check/i18n-check.ts`）**：
    - 查找源核实：`useSlideI18n` 的 `t`/`tm` 只读当前页 `content` 注册后的 `decks.<deckId>.slides.<slideId>.<path>` 树并回退课件 `defaultLocale`，**不读 `deck.messages`**；`t` 在 `[当前 locale, defaultLocale]` 中找第一个字符串（非字符串候选会被跳过），全缺返回 `path`，`tm` 用 `??` 回退到 `defaultLocale` 的非 nullish 值。静态规则据此只对照 `slide.content[defaultLocale]` 查找模板路径：默认语言路径为 `undefined`/`null`（视同缺键）报 `i18n-key-missing`（默认 `error`，普通规则可调）；路径存在但 `t(...)` 在 `defaultLocale` 的对应值不是 `string` 报 `i18n-value-type-mismatch`（默认 `error`，普通规则可调）；`tm` 值为任意非 nullish 数据（数组/对象/数字/布尔/字符串）均合法；非 default 语言缺键而 default 有值不报（框架回退 defaultLocale）。
    - 提取方式：用 `@vue/compiler-sfc` `parse` 解析 SFC 模板 AST，对插值、属性绑定、`v-if`、事件处理、三元/逻辑表达式等 SIMPLE_EXPRESSION 的 Babel `ast` 递归遍历找 `CallExpression`（也支持 `OptionalCallExpression` 与无表达式模板字符串字面量），只提取标识符 `t`/`tm` 的字符串字面量首参，非字面量首参（变量、模板插值参数等）跳过。为免把全局 `useI18n()` 的字典当页面 content，校验只作用于 `<script>`/`<script setup>` 中引用 `useSlideI18n` 的页面 SFC，并跳过 `'app.'` 前缀（框架工具栏/按钮等 `useI18n().t('app.*')` 命名空间）；页面里若 `const { t } = useI18n()` 覆盖同名变量，自定义非 `app.*` 路径仍可能被当作 slide content 校验，应避免在页面 SFC 用同名 `t` 混用两套 composable（框架文案请用独立别名如 `const { t: tGlobal } = useI18n()`，提取器只识别字面名 `t`/`tm`）。
    - 自定义 key：`content` 各语言对象（含嵌套对象与数组元素内对象）里任何含 `.` 的 key 报 `message-key-invalid`（默认 **`warning`**，`preset: 'strict'` 升为 `error`，可 `rules` 调整/关闭），因为 `readMessageTree` 会把点号拆层导致原键不可读；自定义业务 key 约定只用字母、数字、短横线 `-`、下划线 `_`，点号仅作层级分隔。基础字段 `title`/`section`/`notes`/`duration` 本身不含点号，不受影响；`title`/`section`/`notes`/`duration` 等固定字段不会被误报。`checkDeckContent` 将 severity 为 `warning` 的静态 issue 放入 `result.warnings`，`result.ok` 只看 `errors`；`runContentCommand` 会把 `warnings` 也交给 reporter 按 `rules`/`strict` 解析，strict 升级为 `error` 后 `filteredErrorCount` 与 `report.ok`/退出码均如实反映。
  - **`requireNotes`（默认 `false`）**：开启后 `content` 要求每页 `defaultLocale` 以及 `deck.locales` 声明的每个受支持语言都有 `content[locale].notes`，且为 **trim 后非空字符串**（纯空白视为缺失）；缺失/空字符串/纯空白报 `content-notes-missing`（默认 `error`，**非 `bypassRules`**，可用 `rules['content-notes-missing']` 降为 `warning`/`info` 或 `'off'`）。`locale` 对象本身类型非法（已有 `content-locale-invalid`）时不重复发此规则，避免级联噪音。
  - **外部真值 `expectedSlides` / `expectedDeckId`**：`content` 在 SSR 加载 deck 后比对 `deck.slides.length` 与 `deck.id`；`visual`（含 `visual --probes`）、`smoke`、`offline`、`probes`（独立命令）在拿到运行时 `readDeckRuntimeInfo` 后立即比对 `slideCount` 与外壳 `.app-shell[data-deck-id]`。不等时发 **`bypassRules` `error`** 的 `slide-count-mismatch` 或 `deck-id-mismatch`（`details: { expected, actual, expectedSlides 或 expectedDeckId }`），立即结束本次 session body（`rules` 设 `'off'` 也压不住），由 `runSession` 统一清理临时 context/browser/server（或 content 临时 server），写 `ok: false` 的 `report.json` 并返回退出码 `1`，不产生二次 `qa-exception` 或 `interrupted` 标记。浏览器命令要求外壳提供 `data-deck-id`：core `App.vue` 始终输出；若自定义外壳缺失 `data-deck-id` 且配置了 `expectedDeckId`，`actual` 记为 `null` 并判 `deck-id-mismatch`（绝不静默忽略）。`expectedSlides` 在 `visual`/`probes` 中与 `--slides` 无关，始终比对运行时总页数。
  - `path` 与 `file` 归因：字段级错误 `path` 带语言前缀（如 `deck.theme`、`messages.<lang>.<field>`、`content.<lang>.<field>`），而基础语言必填 `content.title`/`content.section`（`content-base-field-missing`）与基础标题 `messages.title`（`deck-title-missing`）保留历史兼容短路径并配 `locale` 字段。`invalid-density` 的 `path` 为 `density` 且 `file` 指向出问题的 `.vue` 文件；`slide-self-reference` 的 `path` 为 `component.selfReference` 且 `file` 指向同名 `.vue` 文件；`slide-render-failed` 的 `path` 为 `component.render` 且 `file` 指向失败页的 `.vue` 文件（非 SFC 组件回退入口）；`attachment-limit-exceeded`（默认 `error`、可被 `rules` 调整或 `'off'`）的 `file` 指向超限附件本身（QA content 使用 `attachmentLimits()` 插件默认上限，调整上限见 `suggestion`）；缺 peer 报不可屏蔽的 `qa-peer-missing`。CLI 报告中 `issue.message` 形如 `${path}：${具体消息}`，同时保留独立的 `issue.path` 字段，终端 `formatContentIssue` 输出 `file=... pageId=... locale=... path=...` 与 `修复建议：...`。
- **`visual`**：默认使用内置临时 Vite server（若 `cwd` 无 `index.html` 但有 `app/index.html` 则自动用 `app/` 作 Vite root），`1920×1080` 视口 + 运行时注入 capture CSS（仅 DOM 运行时 `<style>`，不进包），严格 1:1 截取 `[data-slidecraft-canvas]`（PNG 尺寸严格 1920×1080）。按公开 Hash `#/<n>` 跳页，页数与顺序从运行时 `data-slide-count` / `data-slide-id` 读取。
  - 默认硬失败（`error`）：`data-overflow`（`slide-overflow`，每页最多 1 条，附带越界子元素详情）、`pageerror`（`page-error`）、`[SlideCraft]` 溢出警告（`slidecraft-overflow-warning`）、图片加载失败（`image-load-failed`）、`diagram-items-truncated`（检测到 `[data-cycle-truncated="true"]`）与 `diagram-invalid-reference`（检测到 `[data-sequence-dropped-messages]` 且数值 >0）。
  - 默认警告（`warning`，不翻转 `report.ok`）：`console-error`（控制台 `error` 消息）、`settle-timeout`（settle 总预算耗尽或字体超时）、通用 DOM 越界 `dom-overflow`（`toLogicalRect` 逻辑坐标转换、特定标签几何扫描、父子去重优先最外层、`data-qa-allow-overflow` 排除，可通过 `domOverflow` 与 `rules` 配置）与 `slidecraft-warning`。
  - 独立 **`reduced-motion`** pass（默认随 `visual` 执行）：`emulateMedia({ reducedMotion: 'reduce' })`，`--no-reduced-motion` 或配置 `reducedMotion.enabled: false` 跳过。检查 `reduced-motion-overflow` 与 `reduced-motion-hidden-text`（应可见直属文本 `opacity < 0.05`，排除 `data-qa-ignore`、`aria-hidden`、不可见元素、配置 `excludeSelectors` 与 `excludeSlides`），默认 `error` 可通过 `reducedMotion.severity` 或 `rules` 降级；RM pass 的 `pages` 条目 `phase: 'reduced-motion'`，不计入 `summary.pagesChecked`。RM 循环与主 pass 一样使用 `prepareTargetPage` + `handleSlideNavigationFailure`（`phase: 'reduced-motion'`），外层包单页 `try/catch` 并复用 `MAX_CONSECUTIVE_NAV_FAILURES` 熔断；主 pass 覆盖不完整（`skippedByLocale` 非空或存在导航失败）时 RM pass 仍在该受保护模式下执行，实测与跳过页码见 `coverage.reducedMotionTestedByLocale` / `coverage.reducedMotionSkippedByLocale`。初始 `probeDeckRuntimeInfo` 外壳探测失败则不进入主/RM pass（发不可屏蔽的 `qa-exception` 并写报告退出 `1`）。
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

全程**不启动 Vite server、不监听任何 TCP/HTTP 端口**（有测试用 `--import` net 守卫禁止 `net.Server.prototype.listen` 验证）。全新 context `offline: true` + `acceptDownloads: true`，`context.route(/^https?:\/\//)` 主动 `abort()` 并记录外部请求 URL，直接打开 `file:///.../dist/index.html`（`--html` 指定，默认 `dist/index.html`），按语言遍历全部目标页面，共用 `settlePage()`，检查 `data-overflow`、`[data-cycle-truncated="true"]`（`diagram-items-truncated`）与 `[data-sequence-dropped-messages]`（`diagram-invalid-reference`，仅数值 >0；这两项读 DOM 标记而非 console，生产构建同样拦截）、图片 `complete && naturalWidth > 0`、`pageerror`、console error、settle 超时、外部 http/https 请求；另用全新 context 验证冷启动 Hash 深链接与键盘导航（Home/ArrowRight/End），有 `a[download]` 附件按钮时验证受控下载 `failure() === null`。

- **默认严重度放宽注意（对外行为变更）**：`offline` 的 `console-error` 原先默认 `error`，现与 `visual` 统一默认 **`warning`**（`pages[].issueCount` 只统计 `error` 数，新增 `warningCount` 统计 `warning` 数；`console-error` 计入 `warningCount` 和 `summary.warnings`，不再默认翻转 `report.ok`）。`page-error` 保持默认 `error`，其余默认 `error` 硬失败包括 `slide-overflow`、`image-load-failed`、`diagram-items-truncated`、`diagram-invalid-reference`、`offline-external-request`、`offline-hash-deeplink`、`attachment-download-failed`；`settle-timeout` 默认 `warning`。外部 CI 若依赖离线 `console-error` 硬失败，请在 `slidecraft.qa.config.ts` 显式配置 `rules: { 'console-error': 'error' }`（`rules` 也支持双向改 `warning`/`error`/`off`）。
- `offline` 主循环同样补了 `pages[].checks.settleTimedOut` / `fontsTimedOut`；深链校验失败（`offline-hash-deeplink`）、深链页异常（`page-error`）与附件下载失败（`attachment-download-failed`）都会带上已知的 `pageIndex`、`locale` 与已知的 `pageId`/`slideId`（未知时不伪造空字符串 ID）。若某 locale 主循环发生过导航/语言切换失败（`localeNavIncomplete`），跳过该 locale 的深链与附件附加检查。

## 规则严重度、`rules` 覆盖与 `bypassRules` 边界

`QaReporter.resolveSeverity(rule, fallback = 'error')` 的合并优先级为：**`config.rules?.[rule]`（用户显式单项设置，含 `'off'`） > `preset: 'strict'` 对应的 `strictRules` > 调用方传入的子配置 severity 等 `fallback` > 规则默认 severity**（各调用点把 `domOverflow.severity`、`reducedMotion.severity`、`typography.severity` 等作为 `fallback` 传给 `addIssue`；`preset` 只在 `config.rules` 未给该项时介入，因此用户 `rules` 或 `'off'` 总能覆盖 preset，preset 又优先于子配置 severity）。`strictRules`（从根入口 `@slidecraft/qa` 导出）含 `'console-error'`、`'dom-overflow'`、`'settle-timeout'`、`'slidecraft-warning'`、`'message-key-invalid'`、`'text-clipped'`、`'svg-text-overlap'` 共 **7 项** `'error'`（其中后两项默认普通规则为 `warning`，strict 下升为 `error`）。`preset: 'strict'` **不会自动开启 `typography.enabled`**；不配置 `preset` 时 `strictRules` 完全不参与解析，行为与之前一致。

- **第一类：普通检查规则（可被 `rules` 调为 `'error'`/`'warning'`/`'info'`/`'off'`）**：
  - visual / RM / typography / offline 检查：`slide-overflow`（默认 `error`）、`page-error`（`error`）、`page-evaluation-failed`（`error`，主 pass `prep.ok` 后测量/截图段或 RM 单页受保护段抛异常时发出，带 `pageIndex`、`pageId`（已知时）与 `details.stack`，发出后继续下一页）、`slidecraft-overflow-warning`（`error`）、`image-load-failed`（`error`）、`console-error`（visual 与 offline 均默认 `warning`）、`settle-timeout`（`warning`）、`dom-overflow`（默认 `warning` 或 `domOverflow.severity`）、`slidecraft-warning`（`warning`）、`reduced-motion-overflow` / `reduced-motion-hidden-text`（`reducedMotion.severity`，默认 `error`）、`typography-font-weight` / `typography-font-size`（`typography.severity`，默认 `error`）、`diagram-items-truncated`（CycleDiagram >5 步 DOM 标记，默认 `error`）、`diagram-invalid-reference`（SequenceDiagram 丢弃非法引用消息 DOM 标记，默认 `error`）、`text-clipped`（容器内文本裁切，默认 `warning`，`strict` 升 `error`）、`svg-text-overlap`（SVG `<text>` 互撞，默认 `warning`，`strict` 升 `error`）、`offline-external-request` / `offline-hash-deeplink` / `attachment-download-failed`（默认 `error`）。
  - smoke / sheets / snapshot：`smoke-check-failed`（`error`）、`image-preview-skipped`（`info`）、`sheets-source-visual-failed`（`error`）、`sheets-generated`（`info`）、`snapshot-slide-order-changed` / `snapshot-component-changed` / `snapshot-messages-changed` / `snapshot-meta-changed` / `snapshot-content-changed`（默认 `error`）、`snapshot-allowed-change` / `snapshot-written`（`info`）。
  - 普通探针比较与运行信息（非前置/门禁失败）：`probe-baseline-mismatch`、`probe-baseline-missing-entry`、`probe-selector-not-found`、`probe-spacing-selector-not-found`、`probe-selector-changed`（均默认 `error`）、`probe-baseline-file-missing`（默认 `error`，调为 `off` 会放过缺失基线，建议保持 `error`）、`probe-skipped-by-scope` / `probe-evaluation-skipped` / `probe-baseline-updated`（`info`）。详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)。
  - `content` 的结构、烟测与加载规则（除下表 `qa-peer-missing`、`slide-self-reference` 外全部可调，默认 `error`）：`deck-export-missing`、`deck-invalid`、`invalid-deck-id`、`invalid-theme`、`invalid-default-locale`、`invalid-locales`、`duplicate-locale`、`locales-missing-default`、`messages-invalid`、`deck-title-missing`、`messages-locale-invalid`、`messages-field-type`、`message-value-invalid`、`slides-empty`、`slide-invalid`、`invalid-slide-id`、`duplicate-slide-id`、`invalid-component`、`content-invalid`、`content-default-missing`、`content-base-field-missing`、`content-locale-invalid`、`content-field-type`、`invalid-density`、`invalid-tone`（静态 tone 字面量校验，默认 `error`）、`diagram-items-limit`（CycleDiagram 静态 `:items` 数组字面量 >5，默认 `error`）、`slide-render-failed`（默认 `error`，SSR 渲染烟测捕获的 `setup`/render 异常，另可用顶层配置 `ssrSmoke: false` 整体关闭烟测）、`attachment-limit-exceeded`、`module-load-failed`，以及新增 `content-notes-missing`（`requireNotes: true` 时要求 notes trim 后非空，默认 `error`）、`i18n-key-missing`（模板 `t`/`tm` 字面路径在 defaultLocale content 缺失，默认 `error`）、`i18n-value-type-mismatch`（模板 `t(...)` 对应 defaultLocale 值非 string，默认 `error`）、`message-key-invalid`（`content` 自定义 key 含 `.`，默认 **`warning`**，在 `strict` 下升为 `error`）。
  - 注意：`rules` 的键必须在 `KNOWN_RULE_NAMES` 中，写错键名（如 `'console-erorr'`）会在 `validateQaConfig` 直接报 schema 错误并给出最近合法规则名建议（见下文配置校验）。运行时未预期异常兜底 `qa-exception` 属于下方第二类 `bypassRules`（不可被 `rules` 关闭），内容或检查 issue 被 `rules` 全部降为 `warning`/`info`/`off` 且无其他 `error` 时，`report.ok` 为 `true`、退出码为 `0`（若该检查还产生了其他默认 error 如 `navigation-failed`，仍按失败处理）。

**第二类：配置 / 前置条件 / 门禁 / 导航与清理失败（`addIssue(..., { bypassRules: true })`，`rules` 里设为 `'off'` 或 `'warning'` 也压不住）**

`bypassRules` 实现**保留调用方传入的 `input.severity`（未传时默认 `'error'`）**，而不是一律改写成 `error`。下表列出源码中所有走 `bypassRules` 的规则名及其实际 severity（除 `interrupted` 为 `info` 外全部为 `error`）：

| 规则名 | 实际 severity | 触发条件与报告效果 |
| --- | --- | --- |
| `cli-args-invalid` | `error` | CLI 参数解析/白名单/参数域/`--slides` 预检失败（退出码 `2`，不启动 session，写本轮失败报告覆盖 `report.json` 及合法 `<command>-report.json`） |
| `qa-config-invalid` | `error` | CLI 加载磁盘配置或 schema 校验失败（退出码 `1`，写本轮失败报告覆盖同名报告），或**任意**程序化 `run*Command`（含 `runContentCommand`/`runSheetsCommand`/`runSnapshotCommand`/`runVerifySnapshotCommand` 与 `runVisualCommand`/`runSmokeCommand`/`runProbesCommand`/`runOfflineCommand`）的 `options.config` 未通过 `runSession` 开头的 `validateQaConfig`（统一在 body 执行前失败，`serverPort` 为空，写报告退出 `1`；sheets 也不会在失败前先触发内调 visual） |
| `slide-count-mismatch` | `error` | 配置了 `expectedSlides`（正整数），但运行时页数（`content` 的 `deck.slides.length` 或浏览器 `data-slide-count`）与之不等；`details` 含 `expected`/`actual`，立即中止本次 session 并清理资源 |
| `deck-id-mismatch` | `error` | 配置了 `expectedDeckId`（trim 非空字符串），但 `deck.id`（content）或运行时 `.app-shell[data-deck-id]` 与之不等（自定义外壳缺属性时 actual 为 `null`）；`details` 含 `expected`/`actual`，立即中止本次 session 并清理资源 |
| `patrol-incomplete` | `error` | `visual` 主 pass 某 locale 因 `max-consecutive-failures`、`recovery-failed` 或 `locale-session-failed` 提前终止，或 RM pass 因熔断提前终止：`coverage.skippedByLocale[locale]`（RM 记 `reducedMotionSkippedByLocale`）记录未测剩余页，`message` 含 locale、原因、剩余页数和页码列表 |
| `qa-exception` | `error` | session body 抛出未捕获异常兜底（`bypassRules`，`rules: { 'qa-exception': 'off' }` 无法屏蔽）；`phase` 取 session 当前实际 phase（如主 pass `'visual'`、RM pass `'reduced-motion'`、探针 `'probes'`，默认命令名），`details.stack` 保留异常栈 |
| `probes-config-invalid` | `error` | `probes` 配置校验失败、容差为负/非有限数、独立 `probes` 未配置探针，或 `visual --update-baseline` 时 probes 未启用；起 server/browser 与测量前失败退出 1 |
| `target-slides-invalid` | `error` | 运行时严格解析 `--slides` 越界（如超出 `slideCount`）或解析为空（visual/probes/offline） |
| `target-locales-invalid` | `error` | 运行时 `locales` 为空、含非法语言或类型非法（visual/probes/offline） |
| `probe-pages-out-of-range` | `error` | 探针 `pages` 的数值页码不在 `1..slideCount` 内；测量前报错退出 1，不测量、不写基线 |
| `probe-pages-unmatched` | `error` | 全量巡检且测量完整未中断时，探针 `pages` 的非数字字符串页面 id 不在已访问 `slideId` 集合中；不评估/写基线退出 1 |
| `probe-selector-invalid` | `error` | 主选择器或 spacing 选择器触发 CSS `SyntaxError`（比较与 `--update-baseline` 都报，update 拒绝写基线） |
| `probe-empty-measurement` | `error` | 普通比较模式全量范围配置了探针却 `measured.length === 0`（局部范围空测量走 `probe-skipped-by-scope`） |
| `probe-baseline-empty-measurement` | `error` | `--update-baseline` 时测量结果为空（`measured.length === 0`），拒绝写入空基线 |
| `probe-baseline-write-refused` | `error` | `--update-baseline` 基线写入门禁拒绝（`errorKind` 测量失败、`incomplete`、信号中断、写入前/原子 rename 前收到中断信号等） |
| `navigation-failed` | `error` | 单页准备阶段 `navigateToPage` 失败（visual 主 pass、RM pass / offline 主循环 / 独立 probes 循环）；带 `pageIndex` 与 `suggestion`（优先排查页面运行时异常/组件递归而非路由配置），`details` 含 `pageIndex`（及 `expectedPageIndex`）、可选 `pageId` 与失败前 drain 出的 `pageErrors` |
| `locale-switch-failed` | `error` | 单页准备阶段 `ensureLocale` 失败（同上循环，字段与上报规则同上） |
| `qa-peer-missing` | `error` | `content` 加载缺少 `vite`/`@vitejs/plugin-vue`/`@slidecraft/core`/`vue`/`@vue/compiler-sfc`/`@vue/server-renderer` peer 依赖（`suggestion` 给出 `npm install -D <pkg>`） |
| `slide-self-reference` | `error` | 页面 SFC 文件 stem 与模板中未绑定的 `<Slide>`/`<slide>`/同名组件标签匹配（如 `Slide.vue` 漏 `import { Slide }`），会自递归挂载栈溢出；`path: 'component.selfReference'`，`file` 指向该 `.vue` 文件，豁免注释 `<!-- slidecraft-allow-self-reference -->` 除外 |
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

- `sheets`：把已有 visual PNG 按语言拼成六宫格与 `sheets.json` 清单，默认不被 `check:visual` 调用。`sheets --run-visual`（或默认目录无图触发的 visual 兜底）内调 `runVisualCommand` 时把中间报告写到独立子目录 `<outDir>/sheets-visual/`（截图随之写到 `<outDir>/sheets-visual/screenshots/visual/`，未显式传 `--from-dir` 时 `sheets` 从该目录读取 PNG 与元数据），因此最终 `<outDir>/report.json` 与 `<outDir>/sheets-report.json` 的 `command` 恒为 `sheets`、不会被中间 visual 报告覆盖；最终 `sheets` 报告的 `details.sourceVisual` 记录内调 visual 的 `{ ok, runId, reportPath, pagesChecked }` 摘要（详见 [`docs/advanced-checks.md`](./docs/advanced-checks.md)）。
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

### 布局辅助检测规则 `text-clipped` / `svg-text-overlap` 与交互态巡检 `interactionStates`（W7 / W4.3）

两条新规则都在 `visual` 主 pass 测量段执行（浏览器函数 `measureTextClippedInBrowser` / `measureSvgTextOverlapInBrowser` 完全自包含，参数显式传入选择器与阈值），都是**普通规则**（`phase: 'visual'`，非 `bypassRules`，已登记 `KNOWN_RULE_NAMES`）：

| 规则名 | 默认 severity | `preset: 'strict'` 下 | `rules` 可否调 | 判定与 `details` |
| --- | --- | --- | --- | --- |
| `text-clipped` | `warning` | `error` | 可（含 `'off'`） | 画布 `[data-slidecraft-canvas]` 下 `overflow-y: hidden` 或 `overflow-x: hidden`（或 `-webkit-line-clamp` 非 `none`/`auto`/`0`）的元素，含可见非 `aria-hidden` 文本且垂直 `scrollHeight - clientHeight > 2` 或水平（`overflow-x: hidden`）`scrollWidth - clientWidth > 2`；`details` 含 `direction`（`'vertical'`/`'horizontal'`/`'both'`）、`scrollHeight`/`clientHeight`/`scrollWidth`/`clientWidth`、溢出像素、`lineClamp`（未启用时省略或为 undefined）与文本/标签线索。默认 warning 不影响退出码，升 `error`（strict 或 `rules`）后计入 error 使 `exitCode = 1`。 |
| `svg-text-overlap` | `warning` | `error` | 可（含 `'off'`） | 画布内可见 SVG `<text>`（自身与祖先链均无 `display:none`/`visibility:hidden`/`opacity:0` 或 `aria-hidden`）用 `getBBox()` 结合 `getScreenCTM()` 转换到画布逻辑坐标后两两比较包围盒（含多 `<tspan>` 整体），重叠面积 / 较小 `<text>` 面积 > `0.15` 记候选（包围盒贴边不相交不报）；`details` 含 `textA`/`textB`、`selectorA`/`selectorB`、`overlapRatio` 与逻辑矩形 `rectA`/`rectB`。默认 `warning`，`strict` 升 `error`。 |

两条规则的共同豁免与排除约定（沿用现有机制，不另造豁免属性）：

- 选择器/页码豁免：复用 `config.domOverflow.excludeSelectors`（元素 `matches` 任一选择器即排除）与 `config.domOverflow.excludeSlides`（按 `slideId` 或页码字符串匹配整页跳过这两条布局辅助规则）。
- DOM 豁免属性：元素自身或祖先带 `data-qa-allow-overflow`（允许溢出）、`data-qa-ignore`（QA 忽略）或 `aria-hidden="true"` 时排除。
- `text-clipped` 额外排除：画布根容器本身与 `.slide`/`[data-slide-id]` 页根容器（页面整体裁切归 `slide-overflow`/`dom-overflow`）、不可见元素（`StepReveal` 未激活 `visibility:hidden` 项、`TabPanel` `v-show` 隐藏面板等祖先隐藏同样排除）、`sr-only` 类名或宽高均 ≤2px 的屏读隐藏节点，以及无可见文本节点的纯装饰容器（含圆角 `overflow: hidden` 只包 `<img>`/SVG 的容器）。
- `svg-text-overlap` 额外排除：隐藏祖先（如 `visibility="hidden"` 的 `<g>` 或 `display:none` 分组）内的 `<text>` 不参与比较；只比 `<text>` 与 `<text>`，自身不与自身比。

**交互态巡检 `interactionStates`（默认 `false`，只对 `visual` 有效）**：

- 配置 `QaConfig.interactionStates?: boolean`（`validateQaConfig` 校验必须为 boolean），CLI 对应 `slidecraft-qa visual --interaction-states` / `--no-interaction-states`（加入 `visual` 白名单与 `HELP_TEXT`；`smoke` 等其它命令传这两个 flag 按白名单规则预检 exit `2`）。优先级：CLI 显式 `--interaction-states`/`--no-interaction-states` > `config.interactionStates` > 默认 `false`。程序化 `runVisualCommand({ interactionStates })` 的 option 同理覆盖 config。
- **默认 `false` 时完全不进入**：无额外交互点击、不创建 `screenshots/interaction/` 目录、不写 `details.interactionStates`、不增加默认 `visual` 运行时间或改变 issue 行为。
- 开启后仅在每页主 pass 正常完成（`prep.ok`、主测量/截图/`addPage` 成功且无单页异常）后执行：
  - **`TabPanel`**：按画布内可见的每个独立 `[role="tablist"]`（`.tab-panel [role="tablist"]`）分组处理（同页多个 `TabPanel` 各自独立遍历，互不串台），逐个点击 `aria-selected="false"` 的未激活 `button[role="tab"]`。每次点击后跑与主 pass 一致的 `settlePage`、截图到 `<outDir>/screenshots/interaction/NN-<slideId>-<locale>-tab-<组序号>-<tab序号>.png`，并复测 `slide-overflow`/`dom-overflow`/（若该页启用了 typography 则含）`typography`。
  - **`StepReveal`**：对当前可见且含步骤项的每个 `.step-reveal` 点击“下一步”按钮 `.step-reveal__button--primary`（遇到禁用/不可见或达到完成态即停，最大安全上限 50 步），完成后 settle、截图 `...-step-reveal-<序号>-complete.png` 并做一次复测。
  - **原规则名 + `details.state`**：复测发现的问题使用原规则名 `slide-overflow`（默认 `error`）、`dom-overflow`（默认 `config.domOverflow.severity ?? 'warning'`，可被 `rules` 升 `error` 使退出码 `1`）、`typography-font-size`/`typography-font-weight`（`typography.severity`），`phase` 均为 `'visual'`，并在 `details.state` 标注状态标识（tab 为 `tab:<标签文本>`，StepReveal 完成态为 `'step-reveal:complete'`，另附 `tabGroupIndex`/`tabIndex` 或 `stepRevealIndex`），不新增自定义 rule 名。`rules` 对原规则名的设置因此照常生效。
  - **不污染页数/覆盖率**：交互态巡检**不调用 `addPage`**，`pages` 仍只含主 pass 的 `visual`（及 typography/RM 原有记录），`summary.pagesChecked` 公式与 `coverage.testedByLocale` 完全不变。汇总写在 `report.details.interactionStates`：`{ enabled: true, pagesChecked, statesChecked, issueCount, screenshotDir: 'screenshots/interaction' }`。
  - **RM pass 无残留**：完成后直接进入下一页导航；RM pass 在独立导航与新 context 中运行，实测 `reduced-motion` 测量与 `pagesChecked` 不受交互态残留影响。单页交互态执行抛异常受保护捕获并发 `page-evaluation-failed`（`details.pass: 'interaction'`），不打断后续页。
- **覆盖边界**：自动巡检覆盖 TabPanel 非默认 tab 与 StepReveal 完成态；`ImageFigure` 图片预览打开态未纳入自动点击（避免模态 `<dialog>` 遮挡后续页签点击），仍需人工抽查。`interactionStates` 只覆盖 `visual`，不会把结果混入 `sheets` 默认六宫格。


### 单页导航 / 切语言失败恢复与熔断

`visual` 主 pass、`offline` 主循环、独立 `probes` 循环在每页处理前统一调用 `prepareTargetPage`（先 `navigateToPage` 后 `ensureLocale`）：

- **失败归因**：`navigateToPage` 抛错发 `navigation-failed`；`ensureLocale` 抛错发 `locale-switch-failed`。两者都是 `bypassRules` 的 `error`，带 `pageIndex`、`locale`、`suggestion`（`navigation-failed` 提示优先排查页面运行时异常/组件递归而非路由配置）和 `details: { expectedPageIndex, pageIndex, locale, originalError, pageErrors, pageErrorStacks? }`（可选 `pageId`），**不带伪造的 `pageId`/`slideId`**；若 best-effort canvas 截图成功（`screenshots/<phase>/nav-failed-NN-<locale>.png`，5s 超时）则附 `screenshot` 路径。若已处于信号中断则直接抛原始错误走中断流程。
  - **保留失败前 `pageErrors`**：截图后先 `const drained = signals?.drain()` 消费游标，把 `drained.pageErrors` 写入 `navigation-failed`/`locale-switch-failed` 的 `details.pageErrors` 并传给 `reportNavigationFailure`；若 `pageErrors` 非空，按**去重后的消息**额外发出 `page-error`（普通规则，默认 `error`，走 `resolveSeverity` 严重度逻辑，`details.stack` 保留原始异常栈，`details.fromNavigationFailure: true`），不再把导致崩溃的 `RangeError` 等丢弃只报超时。独立 probes 循环未传 `signals` 采集器，因此无 `pageErrors` 可 drain。
- **诚实覆盖数**：失败页**不写入 `pages` 数组**，因此 `summary.pagesChecked` 是实际成功检查并入 `pages` 的覆盖数（可能小于目标页总数），`report.ok: false`、退出码 `1`（除非后续信号中断变为 130/143）。主 pass 实际完成测量的页码另记于 `coverage.testedByLocale[locale]`。
- **恢复与熔断（`nextNavFailureAction`）**：正常页成功后 `consecutiveNavFailures` 清零；失败时计数 +1，若 `signal.aborted` 立即按中断处理：
  - 每 locale **连续失败达到 3 次**（`MAX_CONSECUTIVE_NAV_FAILURES = 3`）→ `break-locale`，停止该 locale 剩余页，进入下一 locale；
  - 未达上限且后面还有目标页（`hasNextPage`）→ `recoverTargetPage`：整页 reload 回第 1 页 URL（保留 `--query`），重新等 `[data-slidecraft-canvas]`、`ensureLocale` 并注入 capture CSS（`offline` 传 `applyCssOnRecover: false` 不加 capture CSS）；恢复 reload 失败则同样停止当前 locale 剩余页进入下一 locale；
  - 最后一页失败 → 不再 reload，直接进入下一 locale（若无下一 locale 则结束循环）。
  - **熔断/恢复失败显式记账**：`visual` 主 pass 因上述两种原因 break（或 locale 初始会话异常 `locale-session-failed`）时，把 `targetSlides` 中尚未成功也未记录失败的剩余页码写入 `coverage.skippedByLocale[locale]`，并发一条 `bypassRules` 的 `patrol-incomplete` `error`（`message` 形如 `<locale> 因 <原因> 提前终止，剩余 <N> 页未检查：<页码列表>`），进入下一 locale。RM pass 熔断也会写 `coverage.reducedMotionSkippedByLocale` 并发 `phase: 'reduced-motion'` 的 `patrol-incomplete`。
  - 因失败多页会继续尝试后续页并执行恢复 reload，总耗时比原先“首错即停”会增加，但有“每 locale 连续 3 次熔断 + 恢复失败即停”的明确上界。
- **单页测量隔离（主 pass 与 RM pass）**：`visual` 主 pass 在 `prep.ok` 后的 `settlePage`/截图/DOM 溢出/probes/typography 测量与 `addPage` 段整体包单页 `try/catch`：异常时发默认 `error` 的 `page-evaluation-failed`（带 `pageIndex`、`pageId`、`details.stack`），drain 残余信号并继续下一页（页面若已崩溃，下一轮 `prepareTargetPage` 失败会走正常导航恢复与熔断），并置 `measurementIncomplete = true` 防止拿不完整测量写 probes 基线。RM pass 内层循环改用 `prepareTargetPage` + `handleSlideNavigationFailure`（`phase: 'reduced-motion'`），外层同样包单页 `try/catch` 记 `page-evaluation-failed`（`phase: 'reduced-motion'`）并复用 `MAX_CONSECUTIVE_NAV_FAILURES` 连续失败阈值。
- **probes 测量不完整跳过与后续 pass**：visual 主 pass 或独立 probes 遇到导航/切语言失败、`page-evaluation-failed`（或信号中断）会置 `measurementIncomplete = true`。当 visual `probesEnabled` 且测量不完整时：跳过探针基线比较与写入，`report.details.probes` 记为 `{ baselineFile, updateBaseline, baselineUpdated: false, skipped: true, skippedReason: 'incomplete-measurement' }`；非信号中断时再发一条 info 级 `probe-evaluation-skipped`（普通规则，可 `rules` 调）。独立 `probes` 在非信号中断且测量不完整时同样写入上述 `details.probes` 并发 `probe-evaluation-skipped`，随后只为实际测到的记录汇总 `pages` 条目。信号中断时独立 `probes` 直接跳过基线评估（`report.ok` 由中断标记保证为 `false`）。剩余页、visual RM pass（只要信号未中断，即使主 pass `measurementIncomplete` 也在受保护模式下运行）与后续 locale 仍继续执行。
- **剩余边界**：每个 locale 初始 `withLocalePageSession` 的首页打开（`page.goto`、`waitForSelector`、首次 `ensureLocale` 与 `applyCaptureCss`）失败会由 locale 级 `try/catch` 兜底记 `patrol-incomplete`（`locale-session-failed`，附 `details.stack` 与未测剩余页）并继续下一 locale；初始 `probeDeckRuntimeInfo` 外壳探测失败则不进入主/RM 循环，由 `runSession` 捕获记不可屏蔽的 `qa-exception`（`coverage.reducedMotionSkipReason: 'shell-probe-failed'`）并写报告退出 `1`。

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

只由 QA 在 Node 中用从消费工程 `cwd` 解析到的 Vite `loadConfigFromFile` 加载（支持 TS），**不要**在 `src/main.ts` 或课件入口中 import。类型契约见 `src/types.ts` 的 `QaConfig`：

```ts
export default {
  preset: 'strict', // 可选：严格规则严重度预设；不自动开启 typography.enabled
  locales: ['zh-CN'],
  expectedSlides: 9, // 可选：正整数外部期望页数
  expectedDeckId: 'my-deck', // 可选：外部期望 deck.id（比对运行时 data-deck-id）
  requireNotes: false, // 可选：true 时 content 要求 defaultLocale 与 locales 各语言 notes trim 后非空
  interactionStates: false, // 可选：仅 visual 生效；true 时巡检 TabPanel/StepReveal 非初始态并截图到 screenshots/interaction/
  rules: {
    'dom-overflow': 'warning',
    'probe-baseline-mismatch': 'error',
    // 'console-error': 'error', // offline/visual 默认 warning；CI 需硬失败时显式开启
  },
  reducedMotion: { enabled: true, severity: 'error', excludeSelectors: [], excludeSlides: [] },
  domOverflow: { enabled: true, severity: 'warning', excludeSelectors: [] }, // excludeSelectors/excludeSlides 同时被 text-clipped/svg-text-overlap 复用豁免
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
  ssrSmoke: true, // content 的 SSR 渲染烟测（默认 true；设 false 显式关闭）
}
```

### 配置 schema 校验（`validateQaConfig`）与路径参数消歧

- `validateQaConfig(config)` 校验项（失败抛 `QaConfigError`，错误消息带字段路径）：
  - 根节点必须是普通对象（非 `null`、非数组、原型为 `Object.prototype` 或 `null`）；
  - `locales`（若提供）必须是**非空、去重的语言数组**，元素限 `'zh-CN' | 'ja' | 'en'`（拒绝写字符串 `'zh-CN'`、空数组、重复项和 `'fr'` 等）；
  - `preset`（若提供）只能是 `'strict'`；`expectedSlides`（若提供）必须是正整数；`expectedDeckId`（若提供）必须是 trim 后非空字符串；`requireNotes` 与 `interactionStates`（若提供）必须是 boolean；
  - `rules`（若提供）必须是普通对象，**键名必须在 `KNOWN_RULE_NAMES` 常量集合中**（定义并导出于 `packages/qa/src/config.ts`；不在根 barrel 导出以免改变 `KNOWN_RULE_NAMES` 的导出约定），未知键名（如拼写错误的 `'console-erorr'`）抛 `QaConfigError`，错误消息给出编辑距离最近的合法 rule 名建议（由 `closestKnownRuleName` 计算）；每个值的值域严格限 `'error' | 'warning' | 'info' | 'off'`（`'ban'` 或数字等拒绝）。**后续新增任何 QA issue rule 都必须同步把规则名加入 `KNOWN_RULE_NAMES`**，否则用户为该新规则写 `rules` 会被误判为未知键（本包 `pr1-report-unit.test.mjs` 会扫描源码字面量 rule 名做防漏核对）；
  - `reducedMotion` / `domOverflow`（若提供）必须是普通对象（非 `null`/数组）：`enabled` 为 boolean，`severity` 为合法 `RuleSetting`（`'error'|'warning'|'info'|'off'`），`excludeSelectors` 为 `string[]`，`excludeSlides` 为 `string[]`（`dom-overflow` 运行时只读取 `excludeSelectors`；`text-clipped`/`svg-text-overlap` 同时读取 `excludeSelectors` 与 `excludeSlides`）；
  - `typography`（若提供）必须是普通对象：`enabled` boolean、`preset` 限 `'engineering-blueprint'`、`minFontSize`（与 `exceptionMinFontSize`）正有限数、`exceptions`/`excludeSlides` 字符串数组、`allowedFontWeights` 有限数字数组、`severity` 为 `'error'|'warning'|'info'`、`scopeSelector` 字符串；
  - `sheets`（若提供）必须是普通对象：`format` 限 `'jpeg'|'png'`，`columns`/`rows` 为 `1..8` 整数，`perSheet` 为 `1..columns×rows` 整数（默认列/行 `3`/`2`，与 `validateSheetsOptions` 对齐），`thumbWidth` 为 `160..1920` 整数，`quality` 为 `1..100` 有限数字，`groupByLocale` boolean，`outDir` 非空字符串；注意 CLI 选项 `options.columns` 等程序化覆盖参数仍由命令内 `validateSheetsOptions` 校验（失败报 `sheets-config-invalid`），而 `config.sheets` 内不合法字段先在 schema 阶段报 `qa-config-invalid`；
  - `snapshot`（若提供）必须是普通对象（`file`/`entry` 为字符串、`allowChanges` 为字符串数组）；`probes`（若提供）必须是数组；
  - `settleTimeoutMs`（若提供）必须是 `> 0` 的有限数字（拒绝 `0`、负数、`NaN`、`Infinity`）；
  - `ssrSmoke`（若提供）必须是 boolean（`true`/`false`），控制 `content` 默认开启的 SSR 渲染烟测。
- 两条配置失败路径与退出码：
  - **CLI 加载磁盘配置**：`runCli` 在解析完参数并通过 CLI 参数预检后调用 `loadQaConfig({ cwd, configFile: parsed.configPath })`（内部走 `validateQaConfig`），文件找不到、Vite 加载失败或 schema 不通过都会打印 `QA 配置加载失败：...`、写本轮 `ok: false` 失败报告（rule 为 `qa-config-invalid` 的 `bypassRules` `error`）覆盖 `report.json` 与合法 `<command>-report.json`，返回退出码 **`1`**，不启动 session。
  - **程序化 `run*Command({ config })`**：**所有**走 `runSession` 的命令（`content`、`visual`、`smoke`、`offline`、`sheets`、`probes`、`snapshot`、`verify-snapshot`）都由 `runSession` 在执行 body 前统一调用 `validateQaConfig(opts.config ?? {})`。失败时发 `qa-config-invalid`（`bypassRules` `error`，不受 `rules['qa-config-invalid']='off'` 影响），不执行 body（不起 server/browser、不跑 SSR、不拼图也不写快照文件），`visual` 额外保留 `coverage.reducedMotionSkipped: true` / `reducedMotionSkipReason: 'qa-config-invalid'`，随后正常走 `finally` 清理、写 `ok: false` 报告并返回退出码 `1`（不冒泡成 `qa-exception`）。`sheets` 在进入 `runSession` 前也预查 schema 有效性，确保非法 `config.sheets` 不会先触发内调 `visual`。
- **`configFile` vs `viteConfigFile` 消歧（程序化调用方极易混淆）**：
  - `loadQaConfig({ cwd, configFile })` 中的 `configFile` 指 **QA 配置文件 `slidecraft.qa.config.ts`**。
  - 命令选项（`VisualOptions`/`SmokeOptions`/`ProbesOptions`/`OfflineOptions`/`SheetsOptions`）与 `TargetSessionOptions` 里的 `viteConfigFile` 指 **Vite 配置文件**；这些命令选项里的 `configFile` 是 **Vite 配置文件的兼容别名**。`startQaServer({ cwd, root, configFile, viteConfigFile })` 同时接受 `configFile`（Vite config）与 `viteConfigFile` 别名。
  - `resolveViteConfigFile({ configFile, viteConfigFile }, cwd)`：两者同时传入且解析后的绝对路径不同则抛错（`Vite 配置文件参数冲突：...`），否则返回 `viteConfigFile ?? configFile`（相对路径按 `cwd` 解析比较，同一文件写 `./vite.config.ts` 与 `vite.config.ts` 不算冲突）。CLI `--vite-config <path>` 映射到命令选项的 `viteConfigFile`（不是 `--config`）。

`warning` 默认不影响退出码（`report.ok` 只要求 `summary.errors === 0` 且未中断），`info` 仅记录（被降为 `info` 的普通检查项同理）。只有 `error` 级 issue 或 `interrupted` 内部中断标记会使 `report.ok` 为 `false`（退出码 `0`/`1`，信号中断 `130`/`143`；参数预检错误 `2` 和 CLI 配置加载失败 `1` 也会写本轮 `ok: false` 失败报告覆盖同名报告，见上节表格与提醒）。

## 公共入口、barrel 导出与源码目录结构

### 公开子路径与 barrel 契约

包 `exports` 保持三个公开代码子路径（外加 `./package.json`），所有原有导出名字均未删除：

- **`@slidecraft/qa`**（`.` → `types: ./dist/index.d.ts`，`default: ./dist/index.js`）：
  - CLI 与配置：`runCli`、`loadQaConfig`、`validateQaConfig`、`QaConfigError`、additive 严格预设常量 **`strictRules`**（`satisfies Record<string, RuleSetting>`，含 7 项 `'error'`）；
  - 命令与 smoke 判定函数：`runContentCommand`、`runContentCli`、`runVisualCommand`、`runSmokeCommand`、`runOfflineCommand`、`runSheetsCommand`、`runProbesCommand`、`runSnapshotCommand`、`runVerifySnapshotCommand`、`isOverviewDialogOpen`、`isLanguageMenuOpen`、**新增 additive** `isNotesDialogOpen`、`isHelpDialogOpen`（四个弹层/菜单判定函数现成对齐）；
  - 内容与模块图：`checkDeckContent`、`validateDeckDefinition`、`formatContentIssue`、`findForbiddenModules`、`findForbiddenHtmlMarkers`、`moduleGraphGuard`；
  - 工具与 profile：`settlePage`、`toLogicalRect`、`launchEdge`、`QaSetupError`、`startQaServer`、`engineeringBlueprintTypographyProfile`、`resolveTypographyOptions`、`buildSnapshotData`、`diffSnapshots`、`matchesAllowPath`、`findMatchingAllowRule`；
  - 类型导出（`export type`）：`QaConfig`、`QaIssue`、`QaReport`、`QaReportCoverage`、`CommandResult`、`Severity`、`RuleSetting`、`ProbeConfig`、`ProbeSpacingConfig`、`ProbeMetricField`、`ContentCheckResult`、`ContentIssue`、`DeckSnapshotFile`、`SnapshotDiff`、`SheetsManifest`、`SheetManifestItem`（根 barrel 原有运行时 value 导出全部保留，PR 3 仅 additive 增加 `strictRules`；`KNOWN_RULE_NAMES` 与 `preScanCliArgv` 分别从内部模块 `src/config.ts`、`src/cli.ts` 导出，未加入根 barrel 运行时键）。
- **`@slidecraft/qa/content`**（`types: ./dist/content-entry.d.ts`，`default: ./dist/content-entry.js`）：已从 `export *` 改为**全名显式导出**，避免内部符号经 `export *` 意外泄漏成公共 API；原有 13 个运行时 value 导出与全部 type 导出保持不变：
  - value（13 个）：`SUPPORTED_LOCALES`、`DECK_THEMES`、`SLIDE_DENSITIES`、`REPO_ROOT`、`DEFAULT_CONTENT_ENTRY`、`DEFAULT_CONTENT_ENTRIES`、`createContentCheckServer`、`validateDeckDefinition`、`resolveDeckExport`、`checkDeckContent`、`formatContentIssue`、`runContentCommand`、`runContentCli`；
  - type：`ContentIssue`、`ContentCheckOptions`、`ContentCheckResult`、`ContentCommandOptions`。
- **`@slidecraft/qa/module-graph`**（`types: ./dist/module-graph.d.ts`，`default: ./dist/module-graph.js`）：导出 `findForbiddenModules`、`findForbiddenHtmlMarkers`、`moduleGraphGuard`。
- **`runContentCli` 已标记 `@deprecated`**（根入口和 `@slidecraft/qa/content` 仍保留导出）：现在只是 `src/content-cli.ts` 中 `runCli(['content', ...argv])` 的薄包装，不再走旧的独立短解析器。行为差异：`runContentCli(['--help'])` 打印主 CLI 完整帮助并返回 `0`；非法、未知、缺值或不属于 `content` 白名单的参数按主 CLI 规则报参数错误返回 **`2`**（并写 `cli-args-invalid` 失败报告覆盖 `<outDir>/report.json` 与 `content-report.json`）。新代码推荐直接用 `slidecraft-qa content` 或 `runCli(['content', ...])`。
- **内部模块整理（非公共 breaking change）**：内部未公开子路径文件清理了不再使用的死导出（如 `resolveOutDir`、`resolveEffectiveProbes`、`RunContextOptions`、`languageListbox`），它们不在 `exports` 暴露的任何公共入口上，不影响上述三个子路径的契约。`QaPeerMissingError`（`src/errors.ts`）为内部错误归因类，不在根 barrel 公开导出列表中。

### `src` 目录结构与分层约束

```text
packages/qa/src/
├─ cli.ts                     # HELP_TEXT、parseArgs、按命令 flag 白名单、数值与 --slides 预检、preScanCliArgv、失败预检报告、runCli
├─ config.ts                  # loadQaConfig、validateQaConfig、QaConfigError、KNOWN_RULE_NAMES、SUPPORTED_QA_LOCALES
├─ presets.ts                 # strictRules 严格预设常量
├─ runtime-expectations.ts    # expectedSlides/expectedDeckId 纯比对与 reporter 上报 helper
├─ index.ts                   # 根 barrel（显式导出公共 API）
├─ content-entry.ts           # @slidecraft/qa/content 显式 barrel
├─ content-cli.ts             # @deprecated runContentCli 薄包装
├─ errors.ts                  # 内部 QaPeerMissingError（继承 QaSetupError，code = qa-peer-missing）
├─ resolve-peer.ts            # 消费方优先的 ESM peer 解析（唯一使用 createRequire 的模块）
├─ module-graph.ts            # @slidecraft/qa/module-graph 与根 barrel 的模块图守卫
├─ lifecycle.ts               # runSession、cleanup、信号处理、prepareHttpTarget、TargetSessionOptions
├─ reporter.ts                # QaReporter（resolveSeverity、bypassRules、markInterrupted、runId/coverage、原子写 buildReport/write）
├─ server.ts                  # startQaServer、resolveViteConfigFile、resolveViteRoot、allocateOsPort
├─ settle.ts                  # settlePage 真实总预算实现
├─ metrics.ts                 # toLogicalRect、自包含 measureDataOverflowInBrowser / measureDomOverflowInBrowser
├─ deck-info.ts               # Hash 跳页、ensureLocale、capture CSS、resolveTargetSlides/LocalesStrict
├─ page-signals.ts            # attachSignalCollectors（drain 原子游标、allPageErrors）
├─ navigation-recovery.ts     # prepareTargetPage、nextNavFailureAction、reportNavigationFailure、recoverTargetPage
├─ page-visitor.ts            # context/页面会话骨架（withLocalePageSession 等）、失败恢复调度、懒截图缓存、offline route guard
├─ typography.ts              # engineeringBlueprintTypographyProfile、resolveTypographyOptions、typography 扫描
├─ diagram-markers.ts         # collectDiagramMarkerFindingsInBrowser（Cycle 截断 / Sequence 丢弃标记自包含采集，供 visual/offline 共用）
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
   ├─ rules.ts                # validateDeckDefinition 结构/语言/类型与静态检查串联
   ├─ static.ts               # 静态 density 解析、slide-self-reference SFC AST 检查
   ├─ i18n-check.ts           # 模板 t/tm Babel AST 提取与 content 对照、message-key-invalid 自定义点号 key 检查
   ├─ ssr-smoke.ts            # runSsrSmokeCheck：基于 DeckSlide provider 的逐页逐语言 renderToString 烟测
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
- `fixtures/typography-blueprint`：6 页独立蓝图课件，显式 `theme: 'engineering-blueprint'` 与 `typography: { enabled: true, preset: 'engineering-blueprint' }`，渲染 `CodeDiff`（含字符串 lines 与 caption/versions）、`SequenceDiagram`（副标题、自调用、messageGap=44 收敛）、`CycleDiagram`、`ArchitectureDiagram`（边标签、description 与 wrap）、`TerminalBlock`、`ConfigBlock`、`RequestResponse`、`AttachmentDownload`、`ImageFigure`、`Timeline`、`StepReveal`、`ExampleFlow`、`TypewriterText`、`Card`、`Callout` 与 `.bp-svg-subtext`；由 `tests/typography-blueprint.test.mjs` 断言字号/字重 0 issue 且无溢出 error。
- `fixtures/zh-only`：`locales: ['zh-CN']`、3 页，含本地 SVG、`ImageFigure`、`?attachment` 附件与 `EdgeProbe.vue` 的 `?case=...` 负向探针：`overflow`、`infinite-animation`、`reduced-motion-hidden`、`fake-overview`、`leftover-language-option`、`remote-image`、`runtime-error`、`broken-smoke`、`broken-language-menu`，以及`typography-bad`（禁用字重 500、13px/12px 小字号、嵌套重复、exception 标签与 `display:none` 对照）、`probe-baseline` / `probe-shift`（含 `.edge-probe-anchor`、`.edge-probe-box` 及 12px→37px margin-top 布局变化）、`broken-image-preview`（拦截预览按钮点击使预览打不开）、`broken-touch-swipe`（捕获阶段拦截 touchstart/touchend 使滑动不翻页）。
- `fixtures/partial-en`：`locales: ['zh-CN', 'en']`，英文缺 `bullets`/`subtitle`/`notes` 等可选字段，验证回退到 `defaultLocale` 且不误报键集合不一致。
- `templates/AGENTS.md`：可复制到新独立课件根目录的 AI 协作规则模板（包含 16 条协作规则与推荐自验证顺序）。
- 测试分层：完整 `npm test`（`node --test --test-concurrency=1 tests/*.test.mjs`）串行跑 `tests/*.test.mjs` 下全部文件（每个文件恰好一次），覆盖语言与内容、QA 失败与报告、离线断网、生产隔离及端口/进程清理、干净临时目录联网 `npm install` 外部 `file:` 安装（`production-install.test.mjs`）、仓库外 tarball 安装全流程集成测试（`tarball-install.test.mjs`，测试超时 900s，`npm install` 超时 600s，含 Edge visual/offline），以及 `sheets`、`typography-probes`、`typography-blueprint`、`snapshot`、`smoke-media-touch` 和全部 `*-unit.test.mjs` 纯单测。`pretest`/`pretest:unit` 会先运行根 `scripts/build-packages.mjs` 确保 `dist` 新鲜。日常快速预检用 `npm run test:unit`（`node --test --test-concurrency=1 tests/*-unit.test.mjs`，只跑以 `-unit.test.mjs` 结尾的纯单测，不开 Edge、不访问外网；新增纯单测须以 `-unit.test.mjs` 命名才会纳入快测层，但它已在 `npm test` 的 `tests/*.test.mjs` 覆盖内，不会漏跑）。完整 `npm test` 涉及全系统无头 Edge 计数与固定端口预占（`process-lifecycle.test.mjs`），不要同时并行运行两套完整 QA 测试或与其他开 Edge 的进程混跑。
