# 外部工程蓝图课件独立工程（external-blueprint）

这是把仓库内置示例 `decks/blueprint/`（9 页、工程蓝图主题 `engineering-blueprint`、`zh-CN` / `ja` / `en` 三语言）完整外置成的**独立 npm 工程**：

- **刻意不加入**根 `package.json` 的 `workspaces`（根 workspaces 仍为 `app`、`packages/*`、`decks/*`），拥有独立的 `package.json`、`package-lock.json`、`node_modules`、`.npmrc`、`vite.config.ts`、`tsconfig.json`、`AGENTS.md` 与 `slidecraft.qa.config.ts`。
- 仓库内 `decks/blueprint` 保留用于开发入口 `?deck=blueprint` 与展示站预览，不受影响；本目录的 `src/deck/slides/`、`src/deck/messages.ts` 与页序、`content`、`messages`、`theme`、`locales` 经自动化测试与原 `decks/blueprint` 逐项 `deepEqual` 核对完全一致。
- 页面组件、`defineSlide` / `defineDeck` / `createSlideCraftApp` / `useSlideI18n` 一律只从 `@slidecraft/core` 公共入口导入；图标 `@lucide/vue` 在自身 `dependencies` 显式声明；构建辅助从 `@slidecraft/core/vite` 导入，模块图守卫从 `@slidecraft/qa/module-graph` 导入（只存在于 Node 构建配置中）。
- 自 `0.2.0` 起上游 core 与 QA 均以预构建 `dist` 分发：本目录 `tsconfig.json` 已移除 `allowImportingTsExtensions`（普通 `tsc` 引用 core 类型也可编译），QA CLI 通过预编译 `dist` 运行。`file:` 安装仍是软链（realpath 指回上游包目录），保留 `resolve.dedupe: ['vue']`；上游修改 `src` 后需先在上游根执行 `npm run build:packages` 刷新 `dist` 再在本目录跑检查。正式分发可用上游 `npm pack` 产出的 `.tgz` 安装（装进 `node_modules` 为真实目录）。

## 快速开始与标准 scripts

环境要求 **Node.js 22.18+**（实测 Node v26.15.0）与本机 **Microsoft Edge**（QA 用 `playwright-core` 驱动，无需下载 Chromium）。

在本目录执行：

```bash
npm install              # 生成/使用本目录独立 package-lock.json，链接 file:../../packages/core 与 file:../../packages/qa
npm run dev              # 仅人工交互预览使用；自动 QA 不需要也不应预启它

npm run typecheck        # vue-tsc --noEmit
npm run check:content    # slidecraft-qa content（ssrLoadModule 加载本目录 src/deck/index.ts）
npm run check            # typecheck + check:content + build:offline（无脚本递归）
npm run check:visual     # visual：27 页×语言截图 + 硬规则 + 蓝图 typography pass + probes 基线比较 + reduced-motion pass
npm run check:smoke      # smoke：键盘/Hash、弹层、全屏、小视口、语言菜单、触屏滑动；本课件无可放大图片故图片预览记 skipped info
npm run check:offline    # build:offline 后 file:// + offline:true 断网遍历三语言 27 页
npm run build:offline    # 调用 build
npm run build            # typecheck + vite build（单文件内嵌 + moduleGraphGuard 拦截 QA/Playwright）
```

本阶段实测（Windows + Node v26.15.0 + 本机 Edge，全部退出码 0）：

| 命令 | 实测耗时 | 结果摘要 |
| --- | --- | --- |
| `npm install`（首次独立安装，55 包） | 27.6s | 生成独立 `package-lock.json`；收尾又做了一次干净 `npm ci`（15.0s）复验，`npm ls` 退出码 0 |
| `npm run check` | 21.74s（其中 `vite build` 6.31–6.52s） | `typecheck`、`content`（9 页三语言）与单文件构建全过 |
| `npm run check:visual` | 21.0–21.2s | `pages=27`（visual + reduced-motion + typography 各 27 项 phase 页面），`0 error / 0 warning`（含 probes 基线比较） |
| `npm run check:smoke` | 7.5–9.2s | `0 error`；图片预览无图明确 `skipped`（1 条 info）；CDP 触屏滑动与阈值负向全过 |
| `npm run check:offline` | 12.3–12.6s（另含 build 约 6s） | `file://` + `offline:true` 三语言 27 页 0 外部请求、0 溢出/异常 |
| `npx slidecraft-qa verify-snapshot` | 1.7s | 与 `qa-snapshot.json` 零差异，不改写快照文件（干净安装后 SHA256 不变） |
| `npx slidecraft-qa probes` | 13.5s | 独立 probes 比较通过，`qa-baseline.json` SHA256 不变 |
| `npx slidecraft-qa sheets` | 1.8–1.9s（不启动浏览器） | 基于 visual 截图生成 6 张按语言分组的 JPG 六宫格与 `sheets.json` |

产物 `dist/index.html` 原始 **277,243 B** / gzip **90,154 B**（Vite 报告 277.24 kB / 90.15 kB），QA 截图、报告与拼图全部写入 `.slidecraft-qa/`（已 gitignore），不进入 `src` 或生产 HTML。

## 本工程演示的 P1 配置（`slidecraft.qa.config.ts`）

`slidecraft.qa.config.ts` 只由 QA CLI 在 Node 侧加载，**不要**被 `src/main.ts` 或课件模块 import：

1. **工程蓝图可选字阶 profile**：`typography: { enabled: true, preset: 'engineering-blueprint' }`
   - 允许字重 `400 / 600 / 700 / 800`、正文最小 `20px`；18px 只允许用于页眉 eyebrow/duration、页脚、短标签、TagList、Callout 短标签、编号等语义例外（`.bp-number`、`.slide__footer`、`[data-font-size-exception]` 等）。
   - 蓝图示例的 `.outline-index` 与 `.arch-notes__index` 数字标签带有语义标记属性 `data-font-size-exception`（不改变任何样式）。
   - `ArchitectureDiagram` 内置 SVG 节点的次级说明 `.architecture-diagram__node-description` 是组件固定的 14px 图形内部标签，profile 以显式语义选择器列入例外（并在文档中如实说明），不代表普通正文可低于 20px。所有匹配元素仍检查允许字重。
   - 默认主题或普通 `typography` 未配置时绝不自动套用该 profile。
2. **声明式选择器探针与测量基线**：`probes` + `baselineFile: 'qa-baseline.json'`
   - `slide-title-position` 测第 2、4–9 页 `.slide__title` 的 `top/left/width`；`content-to-title-gap` 测这些页 `.slide__content` 的 `top` 以及它到 `.slide__title` 底边的垂直间距 `spacing`。
   - 测量统一换算到 1920×1080 逻辑坐标（使用 `toLogicalRect` 同一比例公式，不受窗口 CSS scale 影响）。
   - 基线文件 `qa-baseline.json` 放在项目根**可提交进版本管理**（不放在 gitignored 的 `.slidecraft-qa/` 下）。`check:visual` 检测到配置了 `probes` 时自动做比较（可用 `--no-probes` 临时跳过），也可单独运行 `npx slidecraft-qa probes`。
   - 默认容差 `2px`（`--tolerance` 或 `probeTolerancePx` 可调）。超容差报 `probe-baseline-mismatch`（默认 `error`，退出码 1），报告含 `baseline`、`current`、`delta` 与前后数值。找不到选择器报 `probe-selector-not-found` 并非零退出。
   - **只有显式 `--update-baseline` 才会改写基线**（普通比较绝不改写文件，自动化测试断言 mtime 与内容不变）。局部 `--slides`/`--locales` 更新只替换对应范围条目并保留其他范围条目。修改布局导致基线变化时，必须先看截图确认视觉正确，再执行 `npx slidecraft-qa probes --update-baseline` 并审查基线 diff。
3. **内容与页序保真快照**：`snapshot.file: 'qa-snapshot.json'`
   - `npx slidecraft-qa snapshot` 写出运行时解析后的 `deck` 元数据、页 ID 顺序数组 `slideIds`、各页完整多语言 `content`、课件 `messages`、组件引用标识（SFC `__file` 相对 cwd 的路径）与 `allowChanges`。`--update` 可显式传给 `snapshot`。
   - 只改样式的任务：修改前确认 `qa-snapshot.json` 反映基线内容，修改后运行 `npx slidecraft-qa verify-snapshot`。未允许的页序变化、文案/`messages`/组件标识差异会报 `error`（非零退出），并给出具体字段路径（如 `content.cover.zh-CN.title`、`slideIds`）及前后摘要；`snapshot.allowChanges` 允许的路径差异只记 `info`（`snapshot-allowed-change`）。
   - 路径匹配按 `.` 分段：`*` 匹配单段、`**` 匹配任意段数，模式匹配字段路径本身或其任意前缀（例如 `content.*.*.title`、`messages.**`）。`allowChanges` 取快照内记录、verify 时配置 `snapshot.allowChanges` 与 `--allow` 的并集。
   - `verify-snapshot` **绝不写快照文件**；传 `--update` 或 `--update-baseline` 会被 CLI 拒绝并返回退出码 2。
4. **缩略拼图 `sheets`**：
   - 默认读取 `.slidecraft-qa/screenshots/visual/` 的已有截图拼 3 列 × 2 行六宫格，按 `locale` 分组避免不同语言混在一张图里；单张宽 2016px、高 924px（含顶部 locale/页码范围页眉与每格 `#页码 页面ID (locale)` 标签）。
   - 有截图时 `sheets` 不启动浏览器；若指定 `--from-dir` 则只读该目录（无图直接非零退出）。默认目录无缓存截图时会自动先跑一次 `visual` 再拼图（可用 `--no-visual-fallback` 改为直接报错），也可显式 `--run-visual` 强制先跑 visual。
   - 输出 `.slidecraft-qa/sheets/sheet-XX-<locale>.jpg` 与 `sheets.json`（记录每张拼图包含的页码、pageId、locale 与原截图相对路径）。**`check:visual` 默认不会自动生成 sheets。**

## AI 走查推荐闭环

- **视觉/布局任务**：先 `npm run check:visual`。失败时优先打开 `report.json` 指向的单页 1920×1080 截图；做整体风格/版式走查时用 `npx slidecraft-qa sheets` 生成拼图，配合 `sheets.json` 索引回查具体单页，减少逐张读图成本。
- **只改样式、不改文案和页序的任务**：开工前确认 `qa-snapshot.json` 为预期内容基线，收尾运行 `npx slidecraft-qa verify-snapshot`；布局不允许漂移的部分配合 `probes` / `qa-baseline.json`。
- **触屏与图片预览**：`smoke` 已自动验证 core `.deck-stage` 的水平滑动翻页（`|dx| > 60` 且 `|dx| > |dy| * 1.3`，通过 CDP `Input.dispatchTouchEvent` 模拟）；图片预览若课件使用了 `ImageFigure` 会自动验证 `dialog[open]` 可见性、Escape 与关闭按钮关闭及焦点归还触发按钮。

## 升级 `@slidecraft/core` / `@slidecraft/qa` 与迁移说明

迁移说明位置固定在 [`packages/core/MIGRATION.md`](../../packages/core/MIGRATION.md)（也在 `packages/core/README.md` 链接），包含 SemVer 兼容性约定与按版本迁移记录。**不承诺升级后课件代码完全不用改**。

### 标准上游升级流程

1. 修改上游版本或 `package.json` 依赖后，在本目录运行 `npm install`（更新 `file:` 链接与 `package-lock.json`）。
2. 运行 `npm run typecheck`、`npm run check:content`、`npm run build`。
3. 运行 `npm run check:visual`、`npm run check:smoke`、`npm run check:offline`。
4. 若上游有真实 API 变化，按 `MIGRATION.md` 的迁移说明修改本课件代码；若上游样式修复导致 probes 预期变化，先看截图确认再显式 `--update-baseline`。
5. 检查 `git diff`（源码包升级时先检查包内版本记录与依赖变更范围）。

### 本工程真实升级演练结果（0.1.0 → 临时 0.1.1 → 恢复 0.1.0）

本次在 Windows + Node v26.15.0 实测了上述标准上游升级完整闭环（脚本 `try/finally` 恢复，演练数据也记录在 `packages/core/MIGRATION.md`）：

1. 初始锁文件 `../../packages/core` 版本与解析版本均为 `0.1.0`；临时把 `packages/core/package.json` 版本改为 `0.1.1`（源码无破坏性变更）。
2. 本目录执行 `npm install`（0.69s），锁文件 `../../packages/core.version` 与 `node_modules/@slidecraft/core/package.json` 均刷新为 **`0.1.1`**。
3. `0.1.1` 状态下以下命令全部真实退出码 **0**：
   - `npm run typecheck`：4.39s
   - `npm run check:content`：3.22s
   - `npm run build`：11.43s
   - `npm run check:visual`：22.28s（蓝图 profile + probes + reduced-motion 全过）
   - `npm run check:smoke`：8.94s
   - `npm run check:offline`：26.22s
   - `npm ls @slidecraft/core`：0.63s（退出码 0）
4. 恢复现场：还原 `packages/core/package.json` 原始内容与外部 `package.json`/锁文件，重跑 `npm install` 同步安装树（0.68s）并核对锁文件逐字节与原始一致；恢复后锁文件与 `node_modules` 中 core 版本均为 `0.1.0`，根 `package-lock.json` 全程未变，外部 `npm ls` 与根 `npm ls --depth=0` 退出码均为 0，现场无残留版本改动。

## 人工 / 实机验收边界

无头自动化已覆盖键盘、弹层、语言选择、原生全屏进出与框架 class 同步、触屏 swipe 翻页阈值、视觉/字阶/测量基线和离线断网；以下仍需有头浏览器或真实硬件人工验收：

- Window Management 多屏权限、真实副屏弹窗、双屏演讲者同步、指定屏幕全屏与用户激活限制（本工程不提供夸大覆盖的结论）。
- 有头模式下全屏视觉观感与真实触屏设备手感。
