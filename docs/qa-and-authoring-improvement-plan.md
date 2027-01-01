# SlideCraft 课件体验与 QA 可信性改进方案

> 状态：**待实施方案**（本文只记录分析与计划，合入对应代码 PR 前不代表当前公共契约已变更）
> 基线：`main` @ `b2bff7f`，包版本 `0.1.0`（源码 `file:` 分发）
> 整理日期：2027-01-01
> 依据：外部 AI 两轮课件实测反馈（46 页蓝图课件新旧版 A/B 对比）＋ 对本仓库源码与测试的逐行复核

## 1. 背景与核心判断

两轮实测发现的问题可以分成四类：

1. **QA 自身在失败场景下不可信（最危险）**：真正导致页面崩溃的 `RangeError` 被 `signals.drain()` 丢弃，只报 10 秒 `navigation-failed` 超时；连续失败熔断或恢复失败提前退出后，未测页面既不写 `pages` 也不产生 issue；`reduced-motion`（RM）pass 无单页保护，一次异常冒泡成 session 级 `qa-exception`；CLI 参数预检失败（退出码 2）和配置文件加载/schema 失败（退出码 1）不清旧报告，旧 PASS 会原样残留。
2. **规范与组件同名制造致命碰撞，现有三道关卡全部漏检**：目录约定要求页面文件叫 `slides/<id>/Slide.vue`，布局外壳组件也叫 `Slide`（从 `@slidecraft/core` 导出）。页面 SFC 漏写 `import { Slide }` 时，Vue `<script setup>` 把 `<Slide>` 隐式解析为当前文件自身，同步递归挂载至栈溢出。`vue-tsc`、`check:content`（不执行 `setup`/模板渲染）、`vite build`（只打包不挂载）都会放行。
3. **组件契约、几何与字阶预设不自洽**：
   - `CodeDiff` 只收 `DiffLine[]`，传字符串直接抛 `TypeError`；蓝图预设 `typography` 与 `CodeDiff` 及另外十余个 core 自带组件冲突。
   - `CycleDiagram` 对超过 5 步的 `items` 直接 `slice(0, 5)`，生产构建静默丢步骤。
   - `SequenceDiagram` 自调用消息标签基线与下一条普通消息标签基线仅差 `messageGap - 33`（`messageGap = 44` 时只差 11px，叠字约 54%）；总高度按未过滤的 `messages.length` 计算，非法参与者引用的消息被丢弃却仍留行高（制造假留白）。
   - `tm()` 缺失返回 `undefined` 无告警；`t()` 缺键/非字符串返回 key；`check:content` 不校验模板 `t()/tm()` 路径、不强制 `notes`、不检查页间引用；`tone` 非法值静默退成默认样式。
   - 双屏协议只同步 `{ slideIndex, locale }`，步进/页签/图片预览不同步；QA 没有元素重叠、容器内裁切、SVG `<text>` 互撞、对比度或 CJK 孤字检测，“QA 全绿 ≠ 视觉合格”。
4. **源码 `file:` 分发与版本工程摩擦**：Node ≥22.18 原生类型擦除 + `file:` 软链导致 realpath 解析回上游仓库根 `node_modules`，外部工程隐式依赖上游依赖（`@lucide/vue`、`sharp`、`vite` 等）；tarball 装进 `node_modules` 后 Node 拒绝擦除其中 `.ts`；版本号跨 5 个 Wave 停在 `0.1.0`，无 CHANGELOG/tag；仓库无 `.gitattributes` 且系统 `core.autocrlf=true`，易出现 `git status` 假修改，`npm pack` 也会原样打包工作区 CRLF。

已核实的“当前不改库即可缓解”手段见第 6 节；根治需要按下文 W1–W9 分 PR 落地。

---

## 2. 非目标（明确不做）

- **不做离线 bundle 逆向恢复源码工具，也不默认开启 sourcemap 内联**。离线单文件 HTML 是最终演示交付物，定位是压缩、内联、可直接分发，不是源码归档。个别测试/实验需要保留原始源码时，由消费方自行归档 git commit、源码包或外部 `.map`（`build.sourcemap: true` 且 `.map` 不随交付 HTML 外发）。
- **不把 `density` 改成自动缩字号/缩放内容**。`density: 'auto'` 语义保持只在 `engineering-blueprint` 主题下按填充度切换对齐（`low` 居中 / `regular` 顶对齐，永不自动产出 `full`）；放不下内容的正确解法是精简、拆页、组件几何修正，而非缩到 20px 以下硬塞。需在文档中消除“density 会自动防溢出”的误解。
- **不取消 CLI flag 按命令白名单**。白名单能拦截幻觉参数；只修失败时的报告落盘与错误提示，以及明确 `2`（CLI 参数预检）与 `1`（配置加载/schema 或 session 失败）的语义文档。
- **不放宽蓝图硬规则**：
  - `theme: 'engineering-blueprint'` 与 `typography.preset: 'engineering-blueprint'` 仍只在显式配置时启用；
  - `probes` 基线只在显式 `--update-baseline` 时更新；`verify-snapshot` 绝不写快照；`sheets` 默认不随 `check:visual` 自动生成（消费方脚本可显式串接）；
  - 多屏 Window Management 权限、跨屏全屏与操作系统扩展屏效果仍须实机人工验收，仿真自动化通过不能表述为实机已验收。
- **不破坏包边界与 QA 生命周期纪律**：页面/模板只从公共入口导入；`packages/core` 不反向依赖 QA/课件/Playwright；QA 只在 Node 侧且不进生产 HTML（`moduleGraphGuard` 继续拦截）；QA 自己管理临时 Vite server/端口并在 `finally` 清理。

---

## 3. 关键根因与代码落点索引

| 编号 | 根因 | 已核实落点 |
| --- | --- | --- |
| R1 | CLI 预检（2）与磁盘配置加载/schema 失败（1）在 `runSession` 前返回，不写新报告不清旧报告 | `packages/qa/src/cli.ts:259-333`；README 提醒在 `packages/qa/README.md:78`；现有单测 `packages/qa/tests/wave1-unit.test.mjs:152-194` 断言“不写报告” |
| R2 | `QaReporter.write` 非原子写；无 `runId`；`report.json` 被后续命令直接覆盖（含 `sheets --run-visual` 串联覆盖） | `packages/qa/src/reporter.ts:135-151`；`packages/qa/src/commands/sheets.ts:163-186` |
| R3 | 导航失败分支 `signals?.drain()` 丢弃返回的 `pageErrors`；`navigation-failed` 不带目标页码 | `packages/qa/src/page-visitor.ts:169-178`；`packages/qa/src/navigation-recovery.ts:57-82`；游标定义在 `packages/qa/src/page-signals.ts:40-55` |
| R4 | 每语言连续 3 次导航失败熔断（`MAX_CONSECUTIVE_NAV_FAILURES = 3`）或 `recoverTargetPage` 返回 false 直接 `break`；剩余页无 `addPage`、无 issue，只表现为 `pagesChecked` 变小 | `packages/qa/src/navigation-recovery.ts:7,30-40,84-98`；`packages/qa/src/page-visitor.ts:186-194`；`packages/qa/src/commands/visual.ts:239-267,466-487` |
| R5 | 主 pass 导航成功后的 settle/测量/截图段无单页 try/catch；RM 内层循环直接用裸 `navigateToPage`、无 `prepareTargetPage`/恢复/保护；异常冒泡成 `qa-exception`，`phase` 写死为 `'visual'` 且未设 `bypassRules`（可被 `rules` 关闭） | `packages/qa/src/commands/visual.ts:270-487,541-633`；`packages/qa/src/page-visitor.ts:127-141`；`packages/qa/src/lifecycle.ts:183-202` |
| R6 | `pagesChecked` 只统计非 RM/typography/sheets 的 `pages` 记录数：`visual` 按语言累加，`content`/`sheets`/`snapshot`/`verify-snapshot` 恒为 0，`smoke` 恒为 1 | `packages/qa/src/reporter.ts:108-132`；`packages/qa/src/commands/smoke.ts:488-497` |
| R7 | QA 无外部期望页数/deck 身份概念（`data-slide-count` 自证自洽）；`validateQaConfig` 不拒绝未知键但运行时不读（如写 `expectedSlides` 会被静默忽略）；展示站非 `?deck=blueprint` 一律静默回退 `demoDeck` | `packages/qa/src/config.ts:22-65`；`packages/qa/src/deck-info.ts:121-133`；`app/src/main.ts:16-19` |
| R8 | `Slide.vue` 页面命名约定 + `<Slide>` 未导入 → Vue `selfName` 自引用递归；`check:content` 只 `ssrLoadModule` 与结构校验，不执行 `setup`/`render` | `docs/authoring.md:28-34`；`packages/qa/templates/AGENTS.md:7`；`packages/qa/src/content-check/check.ts:64-77`、`rules.ts:251-263`；core 布局导出在 `packages/core/src/index.ts:7` |
| R9 | 默认 `console-error`、`dom-overflow`、`settle-timeout`、`slidecraft-warning` 均为 `warning`；无 `strict` 预设；`rules` 未知键名不校验；`reducedMotion`/`domOverflow` 不校验对象类型；程序化 `runContentCommand` 等未调 `validateQaConfig` | `packages/qa/src/commands/visual.ts:355-422`、`offline.ts:240-275`；`packages/qa/src/reporter.ts:63-75,114`；`packages/qa/src/config.ts:22-65` |
| R10 | `content` 静态扫描用字符串状态机而非 AST，只扫 `<Slide>` 字面量 `density`；`:density` 动态值、组件 `tone`、循环引用（无 WeakSet，栈溢出误报 `module-load-failed`）均无正确诊断 | `packages/qa/src/content-check/static.ts:1-80`；`rules.ts:5-33`；`check.ts:109-118` |
| R11 | `CodeDiff` 字号 18/16/13px 不在蓝图预设 16 项例外里；除它之外还有 `SequenceDiagram`（19/13px）、`CycleDiagram`（14/16px）、`ArchitectureDiagram` 边标签（蓝图中 16px）、`TerminalBlock`、`ConfigBlock`、`RequestResponse`、`AttachmentDownload`、`ImageFigure`、`Timeline`、`StepReveal`（还有字重 650）在蓝图预设下违规；`typography.exceptions` 只豁免字号下限不豁免字重；`exceptionMinFontSize` 对所有例外全局生效 | `packages/core/src/components/content/CodeDiff.vue:52-64,86-104`；`packages/qa/src/typography.ts:11-33,35-45,65-70,182-212` |
| R12 | `CodeDiff.lines` 只收 `DiffLine[]`，传字符串 `props.lines.map` 抛错；`SemanticTone` 仅 `'default'|'accent'|'warning'|'success'`（`Callout` 排除 `'default'`，`ArchitectureEdge` 不含 `'accent'`），非法值无运行时警告 | `CodeDiff.vue:5-13,34`；`packages/core/src/components/types.ts:6`；`Card.vue`、`Callout.vue`、`ArchitectureDiagram.vue`；`packages/core/src/index.ts:38,41`（`DiffLine`/`SemanticTone` 已导出） |
| R13 | `CycleDiagram` `items.slice(0, 5)` 截断，仅 DEV 下 `console.warn`（带 `[SlideCraft]`，开发态归入 `slidecraft-warning`）；生产 DOM 无第 6 步；`offline` 信号采集 `warnings: false` 收不到 console warn | `packages/core/src/components/content/CycleDiagram.vue:32,98-105`；`packages/qa/src/page-signals.ts:29-36`；`packages/qa/src/commands/offline.ts:162,317` |
| R14 | `SequenceDiagram` 高度 `164 + props.messages.length * messageGap`（未过滤 `messages`），非法 `from/to` 消息渲染前 `flatMap` 丢弃；自调用路径到 `y+34`、标签 `y+22`，下一条标签 `y+gap-11`；无 `messageGap` 下限保护 | `packages/core/src/components/content/SequenceDiagram.vue:32-68,186` |
| R15 | `ArchitectureDiagram` 节点 `width` 默认 190（节点级 `node.width` 可调，顶层 `width` 只是 SVG viewBox），`description` 单行 `<text>` 14px 不换行（14px 在预设例外内，超框不报字阶错） | `packages/core/src/components/content/ArchitectureDiagram.vue:18-19,37-38,62-63,103,141-153,177-181,245` |
| R16 | `t()` 缺键/非字符串返回 key（DEV 打一次带 `[SlideCraft]` 警告，走 `slidecraft-warning`；生产无警告）；`tm()` 缺失 `undefined as T` 无警告；`check:content` 不查 `t()/tm()` 路径，不强制 `notes`（无 `requireNotes`），不查页间引用/重复文案；自定义 key 含 `.` 会被 `readMessageTree` 拆层 | `packages/core/src/runtime/useSlideI18n.ts:20-51`；`packages/core/src/i18n/messageUtils.ts:9-15`；`packages/qa/src/content-check/rules.ts:291-356` |
| R17 | `PresenterMessage.state` 只有 `{ slideIndex, locale }`，`parsePresenterMessage` 重建对象剥离额外字段；`StepReveal`/`TabPanel`/`ImageFigure` 状态纯本地；`PresenterView` 同时挂当前页与下一页两个 `DeckSlide`（步进状态须按 `slideId` 隔离）；hash 格式 `#/n` 被框架与 QA 硬编码断言 | `packages/core/src/core/presenter.ts:27-32`；`presenterProtocol.ts:33-60`；`usePresenterSession.ts:80-87,164-171,411-413`；`PresenterView.vue:118,131`；`StepReveal.vue:45,79-101`；`TabPanel.vue:9-16,22,61`；`ImageFigure.vue:20-31`；`deckNavigation.ts:7-13`；`packages/qa/src/deck-info.ts:165-166` |
| R18 | QA 编排层（`usePresenterSession` 等）零自动化测试，只有协议/状态机/计时器纯 Node 单测；`smoke` 只测单窗口全屏 | `packages/core/tests/presenter-*.test.mjs`；`packages/qa/src/commands/smoke.ts`；人工清单在 `docs/deployment.md:85-97` |
| R19 | QA `exports`/`bin` 直指 `.ts`（138 处 `.ts` 相对导入），Node 拒擦除 realpath 在 `node_modules` 内的 `.ts`；`core` 含 37 个 `.vue`、21 处 `.ts` 与 72 处无后缀相对导入；QA 用 `import.meta.url` 固定上推 3/4 级算 `REPO_ROOT`；QA 原生 `import('@slidecraft/core/vite')` 与 `import('vite')` 按 realpath 解析到上游根；`@lucide/vue` 在 core `dependencies` 致外部根不安装它 | `packages/qa/package.json`、`packages/qa/bin/slidecraft-qa.mjs:2`；`packages/core/package.json`；`packages/qa/src/content-check/constants.ts:8-13`、`server.ts:30-44,117-140`、`config.ts:80-82`；`docs/deployment.md:50-53` |
| R20 | 缺 `.gitattributes` + 系统 `core.autocrlf=true`（索引 LF、工作区 CRLF/LF/mixed 混杂）；`npm pack` 从工作区打包不归一行尾；版本 `0.1.0` 跨 Wave 不变，无 CHANGELOG/tag/release 流水线 | `packages/core/package.json:3`、`packages/qa/package.json:3`；`packages/core/MIGRATION.md:32-34`；`.github/workflows/pages.yml:30-38` |

---

## 4. 分工作流修改方案

以下 W1–W9 可拆成独立 PR（推荐切分见第 5 节）。所有涉及公共契约的 PR 必须同步对应 README、`docs/`、`packages/core/MIGRATION.md` 与必要语言字典。

### W1. QA 报告与失败归因可信性（P0）

**目标**：任何失败都不会留下可被误读为本次通过的旧 `report.json`；任何已捕获的 `pageerror` 都不丢；任何未测目标页都在报告里有明确记录；任何单页异常不炸掉整个 session。

1. **CLI 预检与配置失败也覆写本轮失败报告**
   - 落点：`packages/qa/src/cli.ts`。
   - 做法：在进入严格 `parseArgs` 前先用容错预扫描提取 `--out-dir`（支持 `--out-dir X` 与 `--out-dir=X`，默认 `<cwd>/.slidecraft-qa`，无效值回退默认目录）；捕获参数解析/白名单错误（退出码 2）与 `loadQaConfig` 失败（退出码 1）时，调用统一的失败报告写出函数覆盖 `report.json`（及对应 `<command>-report.json`，若 command 合法）。
   - 失败报告结构：复用 `QaReport`，`ok: false`，`command` 填解析到的子命令（无法识别时填 `'cli'` 或原始 token 并在 `details` 说明），`startedAt`/`finishedAt` 为本轮真实时间，`runId` 为本轮新生成值，`issues` 含一条 `bypassRules` 的 `error`（参数错误 rule 定为 `cli-args-invalid`，配置错误沿用 `qa-config-invalid`），`message` 含原始错误，`suggestion` 附对应命令允许 flag 列表或 `--help` 指引。
   - 同步更新测试：`wave1-unit.test.mjs:152-194`、`cli-guards-unit.test.mjs` 从“断言 `report.json` 不存在”改为“断言写入了本轮 `ok: false` 报告、退出码正确”；新增“目录预先放旧 PASS 报告 → 触发 exit 2 / 配置 exit 1 → `report.json` 已被覆盖且 `ok: false`”回归用例。
   - 更新 `packages/qa/README.md:53,78` 的残留提醒为“预检失败同样写本轮失败报告覆盖同名报告；但仍建议按运行隔离 `--out-dir` 并先查退出码”。
2. **报告原子写、`runId` 与覆盖信息**
   - 落点：`packages/qa/src/reporter.ts`、`packages/qa/src/types.ts`（`QaReport`）。
   - 做法：写入 `<file>.<pid>.tmp` 后 `rename` 覆盖；`<command>-report.json` 同样原子写，失败时记录一条 `info`/`warning` 而非完全静默（或在 `details` 记录）；`buildReport` 生成 `runId`（`crypto.randomUUID()`）。
   - `summary` 或顶层新增 `coverage` 字段（保持 `summary.pagesChecked` 原公式以免无谓破坏现有读取方，但在文档明确口径）：
     ```ts
     coverage?: {
       slideCount?: number            // 运行时总页数
       targetSlides?: number[]         // 本次要求巡检的页码（1 基）
       testedByLocale?: Record<string, number[]>  // 主 pass 实际完成测量的页码
       skippedByLocale?: Record<string, number[]> // 因熔断/提前 break 未测的页码
       reducedMotionSkipped?: boolean
       reducedMotionSkipReason?: string
     }
     ```
   - `visual.ts` 在进入页面循环前设置 `options.slideCount`（当前在 `visual.ts:200` 才赋值，越界提前 return 时缺失，改为在拿到 `slideCount` 后立即写入）。
3. **导航失败保留原始 `pageErrors` 并标明目标页**
   - 落点：`packages/qa/src/page-visitor.ts:169-178`、`navigation-recovery.ts:57-82`。
   - 做法：失败分支调用 `const drained = args.signals?.drain()`，把 `drained.pageErrors` 传给 `reportNavigationFailure`；`navigation-failed` 的 `details` 增加 `pageIndex`（目标页码）、`pageId`（若能从 targetSlides/预读列表取得）与 `pageErrors: string[]`；若 `drained.pageErrors` 非空，额外为当前目标页发出对应的 `page-error` issue（保留 error 严重度，不受 `navigation-failed` 文案误导），或者将 `page-error` 详情并入同一条 error 的 `details` 并附 `suggestion: '优先排查页面运行时异常/组件递归，而非路由配置'`。推荐**同时产出 `page-error`（按去重消息合并）和带页码的 `navigation-failed`**，保持现有按 rule 统计与过滤的习惯。
4. **熔断/恢复失败未测页显式记账**
   - 落点：`page-visitor.ts:186-194`、`visual.ts:239-267`、`navigation-recovery.ts`。
   - 做法：`nextNavFailureAction` 的返回值或 visitor 结果携带停止原因（`max-consecutive-failures` / `recovery-failed`）；每次 break 当前 locale 时，计算 `targetSlides` 中尚未成功也未记录失败的剩余页码写入 `coverage.skippedByLocale[locale]`，并发出一条 `bypassRules` 的 `error`（rule：`patrol-incomplete`），`message` 明确“`<locale>` 因 `<原因>` 提前终止，剩余 `<N>` 页未检查：`<页码列表>`”。退出码维持 `1`（已有导航 error 且新增 `patrol-incomplete` error）。
5. **单页异常隔离与 RM pass 保护**
   - 落点：`visual.ts:270-487`（主 pass 测量段）与 `visual.ts:541-633`（RM pass）。
   - 做法：
     - 主 pass `prep.ok` 后的 settle/截图/测量/typography/dom-overflow 段整体包进单页 `try/catch`：捕获到异常时发 `page-evaluation-failed`（默认 `error`，带 `pageIndex`、`pageId`、`details.stack`）并继续下一页；若页面已因崩溃不可用，下一页循环会走正常导航恢复。
     - RM pass 循环改用与主 pass 一致的 `prepareTargetPage` + `handleSlideNavigationFailure`（或 RM 专用 rule 名 `reduced-motion-navigation-failed`），外层包单页 `try/catch`；失败记带 `pageIndex` 的 error 后继续，连续失败阈值复用 `MAX_CONSECUTIVE_NAV_FAILURES`。
     - 主 pass 在某 locale 未完整覆盖（存在 `skippedByLocale` 非空或该 locale 导航失败次数 > 0）时，RM pass 仍允许执行但在受保护模式下进行；若 `probeDeckRuntimeInfo` 初始外壳探测已失败，则不进入主/RM 循环。比“一刀切跳过 RM”更稳的是：保留 RM 覆盖能力但确保单页失败不再终结其他页/locale，并在报告中如实记录 RM 覆盖数。最终选定此方案。
   - `lifecycle.ts:195-201` 的 `qa-exception`：加 `{ bypassRules: true }`，`phase` 用 session 当前传入的实际 phase（可在 `runSession` options 或 reporter 上下文中记录当前 phase），补单测验证 `rules: { 'qa-exception': 'off' }` 无法屏蔽运行时异常。
6. **`sheets --run-visual` 报告覆盖清理**
   - 落点：`packages/qa/src/commands/sheets.ts:163-186`。
   - 做法：内调 `runVisualCommand` 时把 visual 的中间报告写到 `<outDir>/sheets-visual/`（独立子目录），截图仍供 `sheets` 读取或复用原有 `screenshots/visual`（只隔离 `report.json` 输出目录，截图路径参数对齐即可）；或在最终 `sheets` 报告的 `details.sourceVisual` 中记录内调 visual 的 `ok`、`runId`、报告路径与 `pagesChecked`。同时实施两者：独立中间报告目录 + `details.sourceVisual` 摘要，避免 `report.json` 归属歧义。

### W2. `Slide.vue` 自引用拦截与 content 渲染烟测（P0）

1. **静态规则 `slide-self-reference`（默认 error，bypassRules）**
   - 落点：`packages/qa/src/content-check/static.ts`（新增 `checkSlideSelfReference` 并在 `rules.ts` 或 content 检查管线中接入）。静态检查目前只通过 `__file` 读 SFC 文本，可保持纯 Node 文件读取 + `@vue/compiler-sfc`（core/QA 链路已具备 Vue 编译器依赖；若 QA 需直接声明依赖，将 `@vue/compiler-sfc` 加入 QA `dependencies` 或 `peerDependencies`，优先用 `createRequire` 从已加载的 Vue/Vite 上下文解析）。
   - 判定逻辑：
     - 解析 SFC，取文件名 basename 去扩展名 `stem`（如 `Slide`）；
     - 收集 `<script setup>` 顶层绑定（`compileScript` 产物的 `bindings` 键，或直接解析 AST 提取 import 本地名与顶层声明名）；
     - 扫描模板 AST 的组件标签名，若 `capitalize(camelize(tag)) === capitalize(camelize(stem))` 且该绑定不在 `<script setup>` 绑定集合中 → 报 `slide-self-reference`，`message` 指明文件会自递归挂载，修复建议给出两种写法：补 `import { Slide } from '@slidecraft/core'` 或推荐别名 `import { Slide as SlideLayout } from '@slidecraft/core'` 并写 `<SlideLayout>`。
     - 该规则设为不可通过 `rules` 关闭（配置/前置类 `bypassRules` error）或至少默认 `error`；为防误伤确实故意自递归的组件（如树节点），允许在模板根组件上标注 `<!-- slidecraft-allow-self-reference -->` 注释豁免并在规则中识别该注释。
2. **content 增加 SSR 渲染烟测（`renderToString`）**
   - 落点：`packages/qa/src/content-check/check.ts` 或独立 `ssr-smoke.ts`。
   - 背景：当前 `ssrLoadModule` 只执行模块顶层代码，`setup()` 与模板 render 都不跑，导致 `<Slide>` 自递归、`CodeDiff` 传错 `lines`、`tm` 返回 undefined 后 `.map` 等问题全部漏到 visual。
   - 做法：对校验通过的 deck，逐页逐语言调用 `@vue/server-renderer` 的 `renderToString`（外层包 `h(DeckSlide 等价 provider 容器)` 或直接 `h(slide.component)`，需提供 `useSlideI18n` 所需 inject——最稳妥是挂载框架提供的轻量 `DeckSlide`/`slideContextKey` provider 包装组件，确保 `useSlideI18n()` 不因缺少 inject 误报；需在实现时核对 `DeckSlide.vue` 与 `slideContextKey` 的 provide 结构）。每页渲染包独立 `try/catch` 与单页超时/长度保护：
     - 捕获到异常 → 发 `slide-render-failed`（默认 `error`），带 `slideId`、`locale`、`file` 和原始 error message（含 `Maximum call stack size exceeded`、`props.lines.map is not a function` 等第一手原因）。
     - 结果 HTML 中若出现字面 key 形态暂不做字符串猜测（避免误伤正文），由后面的 `i18n-key-missing` 规则负责。
   - 明确边界写进 README：SSR 烟测不执行 `onMounted`、`ResizeObserver`、真实 DOM 尺寸测量和浏览器事件，不能替代 `visual`；只做“模块加载 + setup/render 不抛异常”前置门禁。若发现现有内部页面在 SSR 下因浏览器 API 顶层调用而不兼容，改为默认开启、可用 `content.ssrSmoke: false` 显式关闭（但必须先修 core 让公共组件兼容 SSR 渲染）。
3. **目录命名与别名约定**
   - 规范改为首选 **`slides/<id>/<PageName>Slide.vue`**（与 `templates/slides/` 的 `CoverSlide.vue` 等源文件名一致，复制时不再改名成 `Slide.vue`）；`slides/<id>/index.ts` 用 `import PageComponent from './<PageName>Slide.vue'`。
   - 若消费方坚持文件名 `Slide.vue`，AGENTS 模板要求使用 `import { Slide as SlideLayout } from '@slidecraft/core'` + `<SlideLayout>`。
   - 同步文件：`docs/authoring.md`、`docs/engineering-blueprint.md`、`README.md`、`packages/qa/templates/AGENTS.md`、`examples/external-minimal/AGENTS.md`、`examples/external-blueprint/AGENTS.md`、`templates/slides/*.ts` 中的示例路径字符串、`app/tests/templates.test.mjs`（若断言目录/文件名）。
   - 注意：`packages/core/src/core/Slide.vue` 组件本身不改名（保持公共导出 `Slide` 兼容），`templates/slides/` 源文件命名不变。

### W3. `strict` 预设与配置 schema 收紧（P0 小项并入 W1，其余 P1）

1. **严格规则预设**
   - 落点：`packages/qa/src/types.ts`（`QaConfig.preset?: 'strict'`）、新增导出常量 `strictRules`（从 `packages/qa/src/index.ts` 导出）、`reporter.ts` 构造或 `resolveSeverity`。
   - 内容：
     ```ts
     export const strictRules = {
       'console-error': 'error',
       'dom-overflow': 'error',
       'settle-timeout': 'error',
       'slidecraft-warning': 'error',
     } satisfies Record<string, RuleSetting>
     ```
   - 合并优先级：`config.rules`（用户显式单项设置）> `preset: 'strict'` 的 `strictRules` > `domOverflow.severity` 等子配置传入值 > 规则默认 severity。`typography` 是否开启不由 `strict` 自动翻转（避免蓝图 profile 与非蓝图例外默认冲突），只控制规则严重度。
   - 默认不加 `preset` 时维持现有默认行为（兼容性平滑过渡）；仓库内部与蓝图模板配置可显式开启 `preset: 'strict'`。
2. **schema 收紧与一致性**
   - 落点：`packages/qa/src/config.ts` 与各 `commands/*.ts` 入口。
   - 已知 rule 名集合：维护一份常量 `KNOWN_RULE_NAMES`（或从规则定义处集中注册导出），`validateQaConfig` 检查 `rules` 的每个键是否在集合中；未知键报配置 schema 错误（走 W1 的 `qa-config-invalid` 落盘失败报告 + 退出码 1），错误信息给出最接近的合法 rule 名（编辑距离提示），杜绝 `'console-erorr'` 静默无效。
   - 补校验 `reducedMotion`、`domOverflow` 必须是普通对象，`enabled` 为 boolean，`severity`/`rules` 值为合法 `RuleSetting`，`excludeSelectors`/`excludeSlides` 为对应类型数组；`typography` 内部 `enabled` boolean、`minFontSize` 正数、`exceptions` 字符串数组、`allowedFontWeights` 数字数组；`sheets.format` 限 `'jpeg'|'png'` 等；`sheets.columns`/`rows` 限 `1..8`（与 `validateSheetsOptions` 对齐）。
   - CLI `--columns`/`--rows`/`--per-sheet` 上限校验与 `validateSheetsOptions` 对齐（`1..8`），并修正 `HELP_TEXT`：`visual` 的布尔列表补列 `--probes`（同时说明 `--probes` 只在配置了非空 `probes` 时开启，不会凭空开启空配置）；在帮助/README 注明 `smoke --settle-timeout` 只改等待预算不发 `settle-timeout` 规则。
   - 所有程序化 `run*Command`（`runContentCommand`、`runSheetsCommand`、`runSnapshotCommand`、`runVerifySnapshotCommand` 含在内）统一在 session 开头执行 `validateQaConfig`，失败发 `bypassRules` 的 `qa-config-invalid` 并写 `ok: false` 报告返回 1。

### W4. 外部真值（页数/deck 身份/notes）与交互态覆盖（P1 / P2）

1. **新增显式配置项并纳入 schema**
   - `expectedSlides?: number`（正整数）：`visual`、`smoke`、`offline`、`probes` 在拿到运行时 `slideCount` 后立即比对，不等时报 `bypassRules` 的 `slide-count-mismatch` error（带期望/实际值）并中止本次 session（退出码 1，写报告），避免对残缺的 1 页课件自证自洽 PASS；`content` 在 SSR 加载 deck 后同样比对 `deck.slides.length`。
   - `expectedDeckId?: string`（非空字符串）：`content` 比对 `deck.id`；浏览器类命令若运行时能读到 deck id 则比对，读不到时先用运行时 `data-slide-id` 列表与 `snapshot`/入口校验（见下）；同时给运行时根节点补一个非侵入数据属性 `data-deck-id`（在 core 外壳 `App.vue` 根节点输出 `:data-deck-id="deck.id"`），QA `readDeckRuntimeInfo` 一并读取比对，不等报 `deck-id-mismatch`（`bypassRules` error）。
   - `requireNotes?: boolean`（默认 `false` 保持兼容）：作用于 `content`，为 true 时要求基础语言及 `deck.locales` 声明的每个语言 `content[locale].notes` 均为非空字符串（或至少 trim 后非空，具体非空策略在 README 写明），缺失报 `content-notes-missing`（默认 error）。
   - 三个配置键全部加入 `validateQaConfig` 类型校验（杜绝“写了不生效也不报错”）。
2. **展示站未知 `?deck=` 不再静默回退 demo**
   - 落点：`app/src/main.ts:16-19`。
   - 做法：无 `deck` 参数默认 `demoDeck`；`deck=blueprint` 挂 `blueprintDeck`；显式传了其它非空 `deck` 值时渲染明确的“未知课件参数 `<值>`”提示页（或抛出带 `[SlideCraft]` 前缀的错误并退出挂载），让 QA `page-error`/外壳检查直接拦截，而不是拿 demoDeck 跑全绿。`?deck=` 合法映射抽成纯函数并补 `*-unit.test.mjs`。
3. **交互态巡检（P2）**
   - 背景：`TabPanel` 未激活面板是 `v-show="false"`，`StepReveal` 后续步 `opacity: 0; visibility: hidden`，`visual` 主 pass 与 `sheets` 只看初始态。
   - 做法（最小可用版）：`visual` 增加可选项 `interactionStates?: boolean`（config）与 CLI `--interaction-states` / `--no-interaction-states`（加入 `visual` 白名单与 `COMMON` 说明）：
     - 在主 pass 正常测量完成后，对当前页 DOM 中的 `TabPanel` 逐个点击未激活 tab（通过现有 ARIA `role="tab"` / 按钮选择器定位）并在每次切换后 settle + 复测 `slide-overflow`/`dom-overflow`/`typography`（issue rule 用原规则但 `details.state` 标 `tab:<id>`，截图存到 `screenshots/interaction/`）；
     - 对 `StepReveal` 点击其“下一步”按钮直至完成态，再做一次溢出/文本可见性复测；
     - 完成后恢复初始状态或直接进入下一页导航（下一页导航本身会重置状态）。
     - 成本只对显式开启者收取，默认 `false` 不改变现有 `visual` 运行时长与基线。

### W5. 组件契约、几何根修与 typography 自洽（P1）

#### 5.1 `CodeDiff` 输入兼容与字号治理

- `lines` prop 类型改为 `string | DiffLine[]`（`CodeDiff.vue`）：
  - 内部 normalize：`typeof props.lines === 'string'` 时按 `props.lines.replace(/\r\n/g, '\n').split('\n').map(content => ({ content }))` 转为 `DiffLine[]`，后续统一走现有高亮/过滤逻辑；数组元素若为字符串（容错）也规范成 `{ content: item }`。
  - 空字符串输入返回 `[]` 或单行空 context 需固定一种行为并写文档（推荐 `''` → `[]`）。
  - 同步更新 `CodeDiff.vue` prop 类型、`packages/core/src/index.ts` 类型导出说明（`DiffLine` 已导出）、`docs/components/content-media.md` 与 `packages/core/README.md` 示例（注明可直接传字符串代码或结构化 `lines`）。
- 字号治理原则（全组件统一执行，避免头疼医头）：
  - **HTML 代码正文/正文段落**：蓝图下 ≥20px（`CodeDiff` 代码区与 `CodeBlock` 对齐为 22px；`TerminalBlock`/`ConfigBlock`/`RequestResponse` 代码正文对齐 20–22px）；
  - **HTML 元信息 caption/标签/版本号**：18px 允许，但对应类选择器必须进入蓝图 typography 预设 `exceptions`（如 `.code-block__caption` 已有的做法扩展到 `.code-diff__caption`、`.code-diff__versions` 等）；
  - **SVG 图形内部几何标签**：允许 14–18px 以容纳图形坐标，统一进入预设例外（已有 `.architecture-diagram__node-description`、`.sequence-diagram__message-label` 先例），不再零散要求用户手写 `data-font-size-exception`。
  - `CodeDiff` caption 13px 版本标签调整到 14–16px 并入例外（或直接 18px 视觉更协调，实施时对照截图定）；字重保持白名单 `[400,600,700,800]` 内（把 `StepReveal` 的 `650` 改为 `600`）。

#### 5.2 typography 预设与 core 全组件对齐（杜绝“官方预设打不过官方组件”）

- 先建立**组件全量回归夹具**：在展示站或专用 QA fixture（建议放 `packages/qa/fixtures/typography-blueprint/` 或基于 `app` 的 blueprint 预览加一个全组件页，注意不要破坏现有展示站视觉基线——用独立 fixture 更干净）渲染所有收文本的 core 组件典型配置（含 `CodeDiff`、`SequenceDiagram`、`CycleDiagram`、`ArchitectureDiagram` 带边标签、`TerminalBlock`、`ConfigBlock`、`RequestResponse`、`AttachmentDownload`、`ImageFigure`、`Timeline`、`StepReveal`、`ExampleFlow`、`TypewriterText`、`.bp-svg-subtext` 等）。
- 按 5.1 的分类原则修组件 CSS（正文/代码正文调达标）并把剩余合法的图形标签/元信息选择器补进 `engineeringBlueprintTypographyProfile.exceptions`（`packages/qa/src/typography.ts:14-31`）。
- 在 `packages/qa/tests/` 增加自动化测试：对该 fixture 跑 `visual` + `preset: 'engineering-blueprint'`，断言 `typography-font-size` 与 `typography-font-weight` 均为 0 issue（即官方主题 + 官方组件 + 官方预设开箱自洽）；再补一条断言 `typography.exceptions` 中每项选择器都是合法非空字符串。
- 文档 `docs/engineering-blueprint.md:98-113` 同步更新例外清单与“`exceptionMinFontSize` 只豁免字号、字重仍需白名单、且会作用于全部例外”的提醒。

#### 5.3 `CycleDiagram` 不再生产静默丢步骤

- 落点：`packages/core/src/components/content/CycleDiagram.vue`、`packages/qa` 静态/visual/offline 规则。
- 运行时契约：
  - 保留环形最多 5 节点的几何（避免直接改布局算法引发大面积版式漂移），但当 `props.items.length > 5` 时：
    - 根元素输出 `data-cycle-truncated="true"` 与 `data-item-count="<实际数>"`；
    - 在 figure 内渲染一个**生产构建也可见**的截断提示（如右下角 caption/badge：“仅显示前 5 步，共 N 步，请拆页”），让演讲现场和观众也能察觉，而不是无声吞掉内容。
  - `items.length < 3` 降级横向布局同样加 `data-cycle-degraded="linear"` 便于审计（DEV 警告保留）。
- QA 自动拦截：
  - `visual` 与 `offline` 主检查增加 DOM 标记检查：发现 `[data-cycle-truncated="true"]` 即产生 `diagram-items-truncated`（默认 `severity: 'error'`，允许通过 `rules` 显式降级），覆盖 DEV 和**生产 HTML / `offline`** 两条路径（不依赖 console warn）。`CycleDiagram` 的 `<3` 横向降级保持 warning 或不发新规则。
  - 静态/content 检查：扩展 `static.ts`（或基于编译后 props 表达式做保守字面量分析），对模板中静态 `:items="[...]"` 数组字面量长度 >5 提前在 `check:content` 报 `diagram-items-limit` error；动态绑定交给运行时 DOM 标记与 SSR/浏览器巡检兜底。

#### 5.4 `SequenceDiagram` 几何与高度根修

- 落点：`packages/core/src/components/content/SequenceDiagram.vue`。
- 做法：
  1. 先计算有效消息列表 `validMessages`（过滤掉 `from`/`to` 不在 `participants` 中的消息）。凡发生过滤，根节点写 `data-sequence-dropped-messages="<丢弃条数>"` 并在 DEV 打 `[SlideCraft]` 警告（提示检查 `from`/`to` 是否匹配参与者 `id`）；QA 像 `CycleDiagram` 一样把该 DOM 标记纳入 `diagram-invalid-reference` error（`visual` 与 `offline` 均查），杜绝“悄悄少一条消息还多一块空白”。
  2. 纵坐标改为**累加游标 `y`**：起始 `y = 128`；每条消息计算自身占用槽位 `slot = isSelf(message) ? Math.max(effectiveGap, 72) : effectiveGap`；普通消息连线画在当前 `y`，自调用回路画在 `y` 到 `y + 34`；自调用标签放在 `y + 20`（或回路右侧居中且确保下一槽位起点 `y + slot` 与其行盒底部至少留 12px 净距）；下一消息游标 `y += slot`。`messageGap` 有效值 `effectiveGap = Math.max(props.messageGap, 56)`（传更小值时收敛到 56 并 DEV 警告）。
  3. 总高度 `height = 164 + 所有消息 slot 之和`（无消息时保持最小合理高度，与原逻辑一致）；渲染坐标计算与 `height` 共用同一个计算函数（放进纯函数模块如 `sequenceLayout.ts` 便于 Node 单测，不依赖 DOM）。
- 测试：补纯函数单测覆盖“自调用紧跟普通消息时最小标签间距 ≥ 阈值”“非法参与者消息不占高度”“messageGap=44 收敛到安全值”；现有截图基线若有 `SequenceDiagram` 默认页面（gap 76、无自调用紧邻）理论上坐标不变（需跑 `visual` 与 `probes`/`snapshot` 比对确认；`sequence-diagram__message-label` 16px 本就在预设例外内，字重检查不变）。
- 顺带检查参与者标题 19px/副标题 13px：参与者标题在 5.2 中调至 ≥20px（如 22px，注意 box 高 68 与两行布局容量）或副标题/标签入例外，避免挤压节点框高度。

#### 5.5 `ArchitectureDiagram` 折行与宽度提示

- 落点：`packages/core/src/components/content/ArchitectureDiagram.vue`。
- 做法：
  - 给节点 `title`/`description` 增加基于 `node.width` 的简易 `<tspan>` 折行（按估算字符宽度折行：`description` 最多 2 行、`title` 最多 2 行，行距固定，超出最大行数时末行加 `…` 并在根节点写 `data-node-text-truncated`）；新增可选 prop `wrap?: boolean`（默认 `true`）与 `node.width` 自适应建议，节点高度 `node.height` 未显式指定时根据行数适当增加（保持默认无折行时原 112/86 不变，以免打乱现有节点坐标——现有节点 `y` 是中心坐标，高度变化需居中对称扩展 `rect` 且箭头端点按新高度计算；若箭头偏移风险大，则只在超框时折行而不自动改高度，超高度则提示）。
  - 保守落地首选：**只折行不自动改默认 `node.height`**（默认节点高 112/86 已可容纳 2 行短说明；`title` 2 行 + `description` 2 行超出节点高度时输出警告），并提供明确的 `node.height` 覆盖。文档与 AGENTS 强调：加宽文字空间改 **`node.width`**，调顶层 `width` 只会缩放整张 SVG。
  - 文档 `docs/components/diagrams-motion.md` 同步说明 `node.width` 与折行行为；对 `.architecture-diagram__edge-label` 按 5.1 原则补入蓝图 typography 例外或调字号（推荐入例外，与 `sequence-diagram__message-label` 一致）。

#### 5.6 `tone` 与静态 props 校验

- 落点：`packages/qa/src/content-check/static.ts` 从单一 `checkStaticDensity` 扩展为通用 `checkStaticProps`（保留 `static.ts` 中现有扫描器，泛化提取标签属性字面量）：
  - `<Slide density>`：保持现有 `invalid-density` 行为；
  - `Card tone`：校验 `'default'|'accent'|'warning'|'success'`；
  - `Callout tone`：校验 `'accent'|'warning'|'success'`；
  - `SequenceDiagram` 参与者 `tone`：校验 `SemanticTone`（在对象字面量数组字面量中解析成本可控，可做；复杂表达式跳过交给运行时）；
  - `ArchitectureDiagram` edge `tone`：校验 `'default'|'warning'|'success'`。
  - 非法字面量报 `invalid-tone`（默认 `error`），message 列出该组件的合法值并提示“蓝色用 `'accent'`，绿色用 `'success'`”。
- core 侧给 `Card`、`Callout` 的 `tone` 加 Vue `prop` validator（对非法运行时值在 DEV/生产 console 警告一次或仅 DEV warn，但因 QA 已静态+SSR 前置，core 警告只作补充；若加 console.warn，注意只在非法值时触发，不影响正常页面）。

### W6. i18n 与 `content` 接缝一致性（P1）

1. **`tm()` 缺失 DEV 告警**
   - 落点：`packages/core/src/runtime/useSlideI18n.ts`。
   - 做法：仿照 `t` 的实例内 `Set` 去重逻辑，当 `tm(path)` 在 `[当前 locale, defaultLocale]` 都解析为 `undefined`/`null` 时，在 DEV 下 `console.warn('[SlideCraft] 页面 ... 缺少字段 "<path>"（tm）')`（带 `[SlideCraft]` 前缀，自动归入 QA 的 `slidecraft-warning`）。若 `tm` 解析到了非 null 原始值（如数组/对象/数字）则保持静默，不检查 `as T` 泛型（运行时无法知泛型类型）。
2. **模板 `t()`/`tm()` 路径与类型静态校验**
   - 落点：`packages/qa/src/content-check/`（新增 `i18n-check.ts`，输入为 SFC 模板源码 + 各语言 `content`/`messages` 树）。
   - 做法：
     - 用 `@vue/compiler-sfc` 的模板 AST 遍历文本插值 `{{ t('...') }}`、属性绑定 `:title="t('...')"` 等表达式，提取字符串字面量首参的 `t('path')`/`tm('path')` 调用（非字面量首参跳过）；
     - 对照 `defaultLocale` 的 `content`（以及 `messages` 字典若 `t` 也合并读 messages——实现前先核对 `useSlideI18n` 的 `readMessage` 只读 `slide.content` 还是也读 `messages`，按实际查找源校验）查找路径：
       - `defaultLocale` 路径不存在 → `i18n-key-missing`（默认 `error`）；
       - 路径存在但 `t` 对应的最终回退值不是 string，或 `tm` 对应值为 `undefined` → `i18n-value-type-mismatch`（默认 `error`）；
       - 非 default 语言缺键但 default 有值 → 不报错（框架本身支持回退 defaultLocale），若未来加“漏翻提示”另设 `info` 级可选规则，默认关。
   - 同时检查 `content` 自定义业务 key：键名含 `.` 时发 `message-key-invalid`（默认 `error` 或 `warning`——为兼容存量先 `warning` 并在 strict 预设中升 `error`；建议在文档声明自定义 key 只用字母数字/短横线/下划线，点号仅用于层级分隔）。基础必填字段 `title`/`section` 已存在的不受影响。
3. **循环引用安全**
   - 落点：`packages/qa/src/content-check/rules.ts:5-33` 的 `findInvalidMessageValue`。
   - 做法：加 `seen = new WeakSet<object>()`（递归进入普通对象/数组前检查 `seen.has`，重复引用同一非循环对象可放行——所以用“当前递归栈 `Set`”更准确：进入时 add，离开时 delete，只有当前祖先链重复才判循环引用），命中循环直接返回路径报 `message-value-invalid`，不再抛 `RangeError` 被外层误报成 `module-load-failed`。补单测覆盖自引用对象与共享非循环子对象两种情况。

### W7. 布局辅助检测与防断词（P2）

1. **容器内文本裁切规则 `text-clipped`**
   - 落点：`packages/qa/src/metrics.ts` 与 `visual.ts`（主 pass 执行）。
   - 判定：遍历 `[data-slidecraft-canvas]` 下计算样式 `overflow-y: hidden` 或 `overflow-x: hidden`（或 `-webkit-line-clamp` 非空）的元素，若其 `scrollHeight - clientHeight > 2`（垂直裁切）或 `scrollWidth - clientWidth > 2`（`overflow-x: hidden` 且含文本时），且不在 `excludeSelectors`/`data-qa-allow-overflow` 内，记为候选。
   - 排除项：明确设计为裁剪的装饰容器（无文本子元素）、`overflow: hidden` 用于圆角裁剪且子元素是图片/SVG（只对含文本节点且文本未被 `aria-hidden` 的情况判定）。
   - 默认 `severity: 'warning'`，纳入 `strictRules` 升为 `'error'`，观察一轮真实课件误报后再评估是否默认 error。
2. **SVG `<text>` 互撞检测规则 `svg-text-overlap`**
   - 落点：`metrics.ts` + `visual.ts`。
   - 做法：收集画布内可见的 SVG `<text>`（含多 `<tspan>` 的外层 text 包围盒，`getBBox()` 后转换到画布逻辑坐标），做两两包围盒相交检测；只比较 `<text>` 与 `<text>`，重叠面积占较小 text 面积比例 > 0.15 记为候选（排除同一 `<text>` 内部、故意主副标题紧贴但在不同文本块有 padding 的情况——包围盒贴边不相交即不报）。
   - 默认 `severity: 'warning'`，加入 `strictRules` 升 `'error'`。此规则能自动抓住本次 `SequenceDiagram` 54% 叠字（在修几何前能拦住负样本），也能抓自定义 SVG 图标签重叠。
3. **CJK 防孤行 CSS（渐进增强）**
   - 落点：`packages/core/src/styles/global.css` 与 `themes/engineering-blueprint.css`。
   - 给页标题/卡片标题类选择器加 `text-wrap: balance`，给正文段落、卡片正文、列表项、Callout 正文加 `text-wrap: pretty`（仅作用于文本块，不改 `word-break`；**禁止全局使用 `word-break: keep-all`**，以免中文整句无法断行横向撑爆）。
   - 改样式会改变部分长标题/正文折行，属于视觉变化：按验证矩阵跑 `check:visual`、实看代表页截图、在确认预期后由维护者决定是否更新相关 `probes` 基线（带显式 `--update-baseline` 并审查 diff）。
4. **对比度与 HTML 通用重叠**
   - HTML 任意两元素重叠因 badge/装饰叠层误报率高，**不新增通用 HTML overlap 硬规则**；对比度计算受半透明/渐变背景干扰，先修正主题语义 token 配对（如深绿序号配浅底/白字），QA 对比度检查只作为后续可选 warning 调研，不进本期承诺。

### W8. 演讲者交互同步与分层验收（P2）

1. **协议扩展（BroadcastChannel，不改 hash）**
   - 落点：`packages/core/src/core/presenter.ts`（`PresenterMessage`）、`presenterProtocol.ts`（`parsePresenterMessage`）、`usePresenterSession.ts`。
   - `state` 消息扩展可选字段（保持向后兼容旧发送方只发 `slideIndex`/`locale`）：
     ```ts
     { type: 'state', slideIndex: number, locale: Locale,
       steps?: Record<string, number>,        // key = slideId -> activeStep
       activeTabs?: Record<string, string>,   // key = slideId -> TabPanel id/activeId（同页多个 TabPanel 用 tabGroupKey 组合键）
       preview?: { slideId: string, src: string } | null }
     ```
     `parsePresenterMessage` 的 `state` 分支在保留原有字段校验的同时显式解析/校验并透传这些可选字段（不再被 `54` 行重建逻辑剥掉）；未知字段继续丢弃。版本兼容测试：旧消息不带新字段解析通过且为 `undefined`。
   - 同步方向保持 presenter → audience 单向权威（`usePresenterSession.ts:164-171`）：audience 收到后调用 `goTo`/`setLocale` 并下发 steps/tabs/preview 到当前页面状态；audience 在 `App.vue:95` 的 hash 不反向驱动规则保持不变。
2. **页面交互状态受控化（按 `slideId` 键控）**
   - 新建轻量页面交互上下文（如 `packages/core/src/runtime/slideInteraction.ts` + provider 挂在 `App.vue`/`useDeck` 层），内部用 `Map<slideId, { step?, activeTabs?, preview? }>` 或按 `slideId` 键控的响应式状态；不能做成单一全局 `step`，因为 `PresenterView.vue:118,131` 同时挂载当前页与下一页预览两个 `DeckSlide`（另外演讲者预览当前页的 StepReveal 若共享状态会同步步进——这正是期望效果，但下一页预览不能被误写当前页 step，所以按 `slideId` 键控最稳）。
   - `StepReveal`：已有 `initialStep`/`update:activeStep` 基础上补齐受控支持——props 增加/对齐 `activeStep?: number`，`currentStep` 优先跟随受控 prop 更新（防循环 emit），`nextStep/previousStep` 同时更新本地并 emit；在 DeckSlide 上下文中自动从 `slideInteraction` 读写按 `slideId` 记录的步进（无 presenter 会话的普通演讲模式也复用同一 store，使本地键盘翻步进与同步共用一条数据流）。处理 `prefersReducedMotion` 下 `isComplete` 默认全展开与显式 step 的优先级（显式同步值优先或按现有 RM 行为统一，写单测固定）。
   - `TabPanel`：props 新增 `activeId?: string`，emits 新增 `'update:activeId': [id: string]`（支持 `v-model:active-id`），未传受控 prop 时行为与现状完全一致；`activeId` 受控变化时切换内部激活项。
   - 观众端预览同步：`preview` 非 null 时 audience 的 `ImageFigure` 打开对应预览（若按 `src` 匹配当前页对应图），null 时关闭；观众端本地按 Esc 关闭只影响本地，下一次 state 同步以对 presenter 为准（需避免观众 Esc 与 presenter 心跳状态互相打架：只在收到新 `preview` 状态值变化时应用，而不是每次心跳重开，给 `preview` 附带单调递增 `previewSeq` 序号解决重复应用问题）。
3. **测试与验收分层**
   - 纯单测扩充 `packages/core/tests/presenter-protocol.test.mjs`、`presenter-session.test.mjs` 覆盖新字段解析、坏 payload 拒绝、旧消息兼容、按 `slideId` 隔离与 `previewSeq` 去重。
   - 新增 Playwright 浏览器编排层测试（放 `packages/core/tests/` 或 `app/tests/` 对应浏览器测试入口，遵守串行与生命周期规则）：
     - 预注入 mock `window.getScreenDetails`（伪造主/副屏矩形、`screens` 列表、权限 resolve/reject）并拦截 `requestFullscreen`（记录参数 `{ screen }` 并模拟成功/拒绝）；
     - 在真实双页面（原窗口 audience + `window.open` presenter 弹窗）间走真实 `BroadcastChannel`，验证：授权后先副屏跨屏全屏后主屏开弹窗的调用顺序、翻页/语言/step/tab 同步、拒绝权限或全屏失败回退手动双窗口、刷新演讲者弹窗同 `sessionId` 重连、心跳超时熄灯/本端恢复（测试可通过注入时钟或缩短常量配置避免真实等 9 秒——若常量写死，可把计时参数作为内部可测试注入点，默认仍用 `presenterSessionMachine.ts:1-6` 常量）。
   - 报告与文档措辞：自动测试结论统一表述为“多屏逻辑与同步仿真通过”；Window Management 真实权限弹窗、跨屏全屏实际落屏与 OS 扩展模式仍按 `docs/deployment.md:85-97` 8 项清单实机人工勾选验收。可在文档附一份可复制的“实机验收记录表”模板（日期/浏览器版本/屏幕环境/8 项勾选/验收人），供 AI 在报告中显式声明 `hardware-verified` 是否完成。

### W9. 预构建 `dist`、tarball 分发、SemVer 与仓库工程化（P1）

这是解除 `file:`/Node 22.18/realpath/`allowImportingTsExtensions` 全套约束的根治项，同时支持第 5 点的版本化升级。建议作为独立 PR 在 W1–W3 稳定后合入，避免与 QA 逻辑修复互相干扰。

#### 9.1 `@slidecraft/qa` 预编译

- 构建方式：优先用 `tsc` 编译 `src/**/*.ts` → `dist/**/*.js` + `dist/**/*.d.ts`（保留目录结构以便 `import.meta.url` 相对资源定位与源码栈可读），开启 TS 5.7 的 `rewriteRelativeImportExtensions` 与 `declaration`、`sourceMap: true`、`declarationMap: true`，把 138 处显式 `.ts` 相对导入在 JS 和 `.d.ts` 中统一改写为 `.js`；确认源码内没有任何不可擦除 TS 语法（现有规范已禁 `enum`/namespace/参数属性，`tsc` 编译也自然支持全部）。
  - 若选择 esbuild 打 bundle 方案，必须 external `vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue`、`playwright-core`、`sharp` 和全部 `node:*`；`tsc` 目录输出方案对 QA 内部动态 import 和文件路径假设改动更小，优先选 `tsc` 目录输出。
- `package.json` 调整：
  - `exports`：`"."` / `"./content"` / `"./module-graph"` 改为 `{ "types": "./dist/....d.ts", "default": "./dist/....js" }`（同步改 `./module-graph` 对应 `src/module-graph.ts` 的输出路径），`"./package.json": "./package.json"` 保留；
  - `bin.slidecraft-qa` 指向的 `bin/slidecraft-qa.mjs` 内改为 `import { runCli } from '../dist/cli.js'`（或 bin 直接指向 `./dist/cli.js` 配 `#!/usr/bin/env node`，推荐保留薄 `bin/slidecraft-qa.mjs` 包装以保留统一未捕获异常处理）；
  - `scripts` 增加 `"build": "tsc -p tsconfig.build.json"` 与 `"prepack": "npm run build"`；新增 `tsconfig.build.json`（`noEmit: false`、`allowImportingTsExtensions: false`、输出 `dist`）；根与包 `typecheck` 继续使用 `tsconfig.json`（`noEmit: true`）不变；
  - `files` 改为 `["dist", "bin", "templates", "docs", "README.md"]`（确认运行时没有读取 `src` 文本文件的地方——若有字符串模板或 fixture 文件，单独列入 `files` 并改读取路径）；
  - `engines.node`：首版切 dist **保持 `>=22.18`**（减少一次变更里同时改 Node 支持矩阵的变量；后续确认无 strip-types 依赖后再单独评估放宽到 `>=20.19`）。
- `import.meta.url` 根目录假设修复（必须同 PR 做，否则 dist 上移层级后算错路径）：
  - `packages/qa/src/content-check/constants.ts:8-13` 与 `packages/qa/src/server.ts:30` 不再靠固定上推 3/4 级找“上游仓库根”。
  - 默认入口解析改为显式探测：优先 `<cwd>/src/deck/index.ts`、`<cwd>/index.ts + slides`；只有这些都不存在且 `<cwd>` 确实在含 `packages/qa` 的 SlideCraft 工作区根时，才回退 `<cwd>/decks/demo/index.ts` 与 `decks/blueprint/index.ts`（通过查找 `package.json` `name === 'slidecraft-workspace'` 或显式配置 `entry` 决定，禁止把 `node_modules` 上推拼出来的死路径塞进默认 entry）。
  - `server.fs.allow` 加入消费方 `root`（或 `cwd`）与 `findCoreRoot()` 精确目录即可，不再默认把整个上游仓库根放进 `fs.allow`；`findCoreRoot()` 改为读解析到的 `@slidecraft/core/package.json`（需 core `exports` 暴露 `./package.json`）所在目录，而不是依赖目录 basename 恰好叫 `core`（当前 `server.ts:32-44` 依赖 basename `'core'`，在 pnpm/npm 非标准目录结构下脆弱）。

#### 9.2 `@slidecraft/core` 预编译与双入口分离

- 多入口产物（浏览器运行时入口 vs Node `./vite` 入口严格分离）：
  - **Node 辅助入口 `./vite`**：用 `tsc` 或 esbuild 把 `src/vite.ts` + `src/attachment-limits.ts` 编成 `dist/vite.js` + `dist/vite.d.ts`（external `vite`、`node:*`，无 `.ts` 后缀说明符）。
  - **浏览器运行时入口 `.`**：用 Vite library mode / Rollup + `@vitejs/plugin-vue`（或 `vue-tsc` 生成声明 + Vite 打 JS）编译 37 个 `.vue` 与 TS 模块为 ESM JS（如 `dist/index.js` 或保留模块结构的 ESM 文件，优先保留模块结构的 ESM 或单文件 ESM——注意 `.vue` 单文件组件用 `@vitejs/plugin-vue` 编成 JS 后内部不能再依赖运行时编译模板，plugin-vue 默认已预编译 render 函数，符合要求），external `vue`、`@lucide/vue`（保持与消费方共享同一份 Vue 与 lucide 解析）。
  - **类型声明 `.d.ts`**：用 `vue-tsc` 生成声明到临时目录后整理成 `dist/index.d.ts`（及被引用的组件类型声明）；**关键检查**：所有发布的 `.d.ts` 中 `import ... from './xxx.ts'` 或 `'./xxx.vue'` 必须处理成 TS 可解析且不要求消费方开 `allowImportingTsExtensions` 的形式——`.ts` 说明符统一重写为 `.js`（或去掉后缀），`.vue` 默认导出类型通过 `vue-tsc` 生成的组件类型声明文件正确指向。在 tarball 集成测试里用**不开启 `allowImportingTsExtensions`、不开启 `noEmit`（跑 `tsc` 普通类型检查）**的消费方 tsconfig 做硬性验证，确保消费方 tsconfig 彻底松绑。
  - **CSS**：把 `src/styles/global.css` 和 `src/styles/themes/engineering-blueprint.css` 原样拷入 `dist/styles/`（路径可保持 `dist/styles/global.css` 与 `dist/styles/themes/engineering-blueprint.css`），`exports` 的 `"./styles/global.css"`、`"./styles/engineering-blueprint.css"` 指向对应 `dist` 文件；`createSlideCraftApp.ts` 内的 CSS 副作用 import 在构建产物中保持指向这两份 CSS（不内联进 JS，让消费方 Vite + `viteSingleFile()` 继续负责 CSS 内联与 `cssCodeSplit: false` 收敛）。
  - `exports` 增加 `"./package.json": "./package.json"`（配合 `findCoreRoot` 修复）；`files` 改为 `["dist", "README.md", "MIGRATION.md"]`；新增 `"build"`、`"prepack"` 脚本。
- QA 内部 peer 依赖解析改为优先面向消费工程：
  - 当前 `packages/qa/src/config.ts:80`、`server.ts:117,135-136`、`content-check/server.ts:36-38` 在 QA 模块内直接 `await import('vite')` / `import('@slidecraft/plugin-vue')` / `import('@slidecraft/core/vite')`，在 symlink 场景按 QA realpath 找上游根。
  - 改为先用 `createRequire(path.join(cwd, 'package.json'))` 尝试 `require.resolve('vite')` / `require.resolve('@vitejs/plugin-vue')` / `require.resolve('@slidecraft/core/vite')` 得到从**消费工程根**解析的入口路径，再动态 `import(pathToFileURL(resolved).href)`；解析失败再回退 QA 自身上下文并输出清晰的安装提示（报 `QaSetupError` 指明哪个包未在消费方安装，而不是等深层报错）。
  - 消费方仍需在 `package.json` 直接安装 `vue`、`vite`、`@vitejs/plugin-vue`、`vite-plugin-singlefile`；预编译后 `@lucide/vue` 在 core 产物里仍是外部 bare import（`external: ['vue', '@lucide/vue']`），因此 core 的 `dependencies: { "@lucide/vue": ... }` 在 tarball 正常安装时会自动装进消费方树（npm 扁平提升或嵌套 node_modules 都能由 Vite 从 core dist 文件位置正确解析），**此时 `dedupe: ['vue']` 与不强 dedupe `@lucide/vue` 的规则依然安全**（因为 tarball 不再是软链 realpath 指回上游根，而是正常落在 `node_modules/@slidecraft/core/dist/` 下，向上找必命中消费方自己的 `node_modules`）。把这条因果写进 `docs/deployment.md` 与 core README。

#### 9.3 SemVer、CHANGELOG、`.gitattributes` 与 tarball CI

- 版本策略：
  - 结束长期停留 `0.1.0`：本次包含行为变更（默认规则预设、组件几何、QA 失败报告契约、dist 切换）的首个预构建版本建议升为 **`0.2.0`**（0.x 阶段破坏性契约按 SemVer 用 minor 位承载，并在 `packages/core/MIGRATION.md` 与 CHANGELOG 单列迁移步骤）。
  - 引入 Changesets（或轻量脚本 + PR 内维护 `CHANGELOG.md`）生成各包 `CHANGELOG.md`、同步 bump `packages/core` 与 `packages/qa`（两包保持同版本联动或各自独立需选定——因 QA `peerDependencies` 写 `@slidecraft/core ^0.1.0`，联动 bump 并同步 peer range 最简单），打 git tag `vX.Y.Z`。
- 行尾根治：根目录新增 `.gitattributes`：
  ```gitattributes
  * text=auto eol=lf
  *.png binary
  *.jpg binary
  *.jpeg binary
  *.gif binary
  *.webp binary
  *.ico binary
  *.woff binary
  *.woff2 binary
  ```
  单独一次格式化提交执行 `git add --renormalize .` 并一次性提交（不与功能改动混杂，避免 diff 噪音）。
- CI 与发布验证：
  - 扩展 `.github/workflows/pages.yml`（或新增 `ci.yml`）在 PR/push 跑 `typecheck`、`test:unit`、`check:content`、`build` 以及 QA/核心包 `npm run build` 与 tarball 冒烟；
  - 新增慢速集成测试 `packages/qa/tests/tarball-install.test.mjs`（归入完整 `npm test`，非快速单测）：
    1. 对 `packages/core`、`packages/qa` 执行 `npm pack --pack-destination <tmpDir>`（触发各自 `prepack` 构建）；
    2. 在**仓库目录树之外**的临时目录初始化 `package.json`（`"type": "module"`），`npm install` 两个 `.tgz` 加 `vue`、`@vitejs/plugin-vue`、`vite`、`vite-plugin-singlefile`、`typescript`、`vue-tsc`（联网安装走独立临时 lock，或复用缓存）；
    3. 验证消费方 `tsconfig.json` **不开** `allowImportingTsExtensions`、跑 `vue-tsc` 通过；
    4. 跑 `slidecraft-qa content`、`slidecraft-qa visual`（本机 Edge 层）与 `vite build` 全通过，并断言 `node_modules/@slidecraft` 是真实目录而非 symlink；
    5. 检查 tarball 内 JS/MJS 文件行尾为 LF。
  - 完整 `npm test` 涉及本机 Edge 与公网 registry，遵守“QA 测试串行且不并行跑两套”的硬规则。

---

## 5. 推荐 PR 切分与实施顺序

每个 PR 独立可审查、独立可回滚；后一个 PR 基于前一个合入后的主线。

| 顺序 | PR 范围 | 包含工作流 | 关键验证 |
| --- | --- | --- | --- |
| PR 1 | QA 诚实性与预检报告兜底 | W1 全部；W3 中 `qa-exception` `bypassRules` 与 schema 未知 rule 名校验 | `npm run test:unit` + QA 单测/浏览器测试（串行）；构造“旧 PASS 残留 + exit 2/exit 1”“坏页栈溢出 + 熔断跳 37 页”负样本确认报告含 `page-error`、真实原因和未测页列表 |
| PR 2 | 防自递归与 content 烟测、AI 规则模板补强 | W2 全部；第 6 节消费方规则合入 `packages/qa/templates/AGENTS.md` 与示例 AGENTS | `npm run check`（含新增 content 规则）、`npm run test:unit`；对故意漏 import 的 `Slide.vue` fixture 断言 `content` 直接报 `slide-self-reference`/`slide-render-failed` 退出 1 |
| PR 3 | `strict` 预设、外部真值配置与 i18n/content 规则 | W3 剩余；W4 的 `expectedSlides`/`expectedDeckId`/`requireNotes` 与 `app/src/main.ts` 未知 deck 处理；W6 | `npm run check` + 相关单测 + `check:visual`；验证 `slidecraft.qa.config.ts` 开 `preset: 'strict'` 后注入 `console.error` 退出 1 |
| PR 4 | 组件几何、CodeDiff 兼容与 typography 自洽 | W5 全部 | 新增纯函数几何单测、typography 全组件 fixture `visual` 零字号/字重 issue；`npm run check:visual` + `check:smoke` + `check:offline` 并实看受影响组件代表页截图；必要时人工确认后 `--update-baseline` |
| PR 5 | 预构建 `dist`、tarball、SemVer、`.gitattributes` | W9（`git add --renormalize` 拆成独立纯格式提交放在功能提交前） | `npm run check` + `npm run typecheck` + `npm test`（完整串行，含 tarball 仓库外安装测试）+ `npm run build` + `check:visual` + `check:offline`；确认外部 `file:` 示例过渡期文档同步 |
| PR 6 | 演讲者交互同步、交互态与布局辅助规则 | W8、W4 交互态巡检、W7 | `npm run test:unit` + 编排层 Playwright 测试 + `check:smoke` + `check:visual` + `npm test`（串行）；多屏实机项明确标注仍需人工验收 |

> PR 5（分发形态切换）也可根据优先级提前到 PR 2 之后；若提前，注意在 PR 3/4 改动 QA `src` 与 core 组件时同步维护构建配置。推荐按上表先稳 QA 与组件行为再切 dist，定位问题更容易二分。

---

## 6. 消费方过渡期立即可用配置与约定（不改库时）

以下内容可先行沉淀进外部课件的固定配置与 `AGENTS.md`，也可作为 PR 2 更新官方 `packages/qa/templates/AGENTS.md` 的底稿。

### 6.1 `slidecraft.qa.config.ts`（蓝图课件起步模板）

```ts
export default {
  rules: {
    'console-error': 'error',
    'dom-overflow': 'error',
    'slidecraft-warning': 'error',
    'settle-timeout': 'error',
  },
  domOverflow: { enabled: true },
  typography: {
    enabled: true,
    preset: 'engineering-blueprint',
    // 官方修复前临时豁免 CodeDiff；使用其它含 <20px 字号的官方组件时按已核实类名补充，
    // 或给具体自定义元素加 data-font-size-exception。不要设置 exceptionMinFontSize。
    exceptions: [
      '.code-diff__caption',
      '.code-diff__versions',
      '.code-diff__pre',
    ],
  },
}
```

非蓝图课件去掉 `typography.preset`（只保留需要的 `enabled` 与自定义 `exceptions`），其余 `rules` 不变。

### 6.2 外层运行包装与覆盖断言口径（伪代码，可直接翻成 Node/shell）

- 每次使用独立 `--out-dir .slidecraft-qa/runs/<timestamp>-<pid>`；**先看子进程退出码，非 0 直接判失败**；再读本次 `--out-dir` 下的 `report.json`（不要跨次固定读默认目录）。
- `visual` 通过条件：`exitCode === 0 && report.ok === true`，并且（当要求全量 46 页时）`report.options.slideCount === 46`、`report.options.targetSlides.length === 46`，且 `report.pages.filter(p => p.phase === 'visual')` 中按 `(locale, pageIndex)` 去重后的数量等于 `46 × 巡检语言数`。
- `smoke` 通过条件：`exitCode === 0 && report.ok === true`，且 `details.smokeChecks` 中 `name === 'slide-order-count-and-ids'` 项的 `details.slideCount === 46`。
- `content` / `sheets` / `verify-snapshot` 只看 `exitCode` 与 `report.ok`（它们的 `pagesChecked` 恒为 0）；要锁定页集合与页序，事先在健康版本生成并提交快照基线，验收跑 `slidecraft-qa verify-snapshot --file <已提交快照>`（不把 `slideIds` 放进 `allowChanges`）。
- 跑完 `check:visual` 后显式跑 `slidecraft-qa sheets`（不带 `--run-visual`，复用 PNG 零浏览器开销）看六宫格，再对可疑页 `ReadMediaFile` 看原图。发现 `navigation-failed` 且报告无 `page-error` 时（PR 1 前），用独立 Playwright 监听 `pageerror` 抓真实异常栈，不要按超时文案盲目查路由。

### 6.3 写入课件 `AGENTS.md` 的硬约定

- 页面文件命名 `<PageName>Slide.vue`（不命名 `Slide.vue`）；若坚持用 `Slide.vue`，强制 `import { Slide as SlideLayout } from '@slidecraft/core'` 并写 `<SlideLayout>`。任何页面使用 `<Slide>` 必须能从显式 import 追溯，禁止依赖隐式解析。
- 各命令 flag 白名单差异：`smoke` 无 `--slides`/`--locales`；`offline` 无 `--base-url`/`--root`；`content` 只有 `--entry`（加通用 `--out-dir`/`--config`）；退出码 2 是参数预检失败。
- `content` 只放纯数据（字符串/有限数字/布尔/数组/普通对象）：函数、组件、图标组件引用留在页面 SFC；图标用字符串 key 或 `ArchitectureDiagram` 内置 icon key + SFC 内 `iconMap` 映射 `<component :is="...">`；自定义图形走插槽。
- `t('...')` 只取字符串；`tm('...')` 取数组/对象时必须包在 `computed(() => tm<T>('...'))` 里以保持响应式；自定义 key 不含 `.`。
- `tone` 合法值：蓝用 `'accent'`、绿用 `'success'`（`Card` 另有 `'default'`，`Callout` 无 `'default'`，`ArchitectureDiagram` 边 tone 无 `'accent'`）；`CodeDiff` `lines` 传 `{ type: 'added'|'removed'|'context', content }[]`（PR 4 前也可先在 SFC 内把字符串 `split` 转换）。
- `CycleDiagram` `items` 控制在 3–5 个（超 5 拆页）；`SequenceDiagram` 消息里的 `from`/`to` 必须等于某个参与者的 `id`，有自调用且消息超过约 7 条时优先拆页或调大 `messageGap`（≥76），不要压到 44；`ArchitectureDiagram` 加宽文字空间用 `node.width` 不是顶层 `width`。
- 所有幻灯片显式填写 `notes`；页间引用尽量在 `content` 用 `relatedSlideIds: ['slide-id']` 或按 slide `id` 记录，不硬编码易过期的 `'P-36'` 页码字符串。
- `content` 静态检查与 `vue-tsc`、`vite build` 通过不代表页面能渲染；必须跑 `visual` + `sheets` 看截图。六宫格只覆盖主 pass 初始状态：使用 `TabPanel`、`StepReveal`、图片预览的页面需额外检查非初始状态。
- 多屏演讲者模式自动化未覆盖真实 Window Management 权限与跨屏全屏，未经副屏实机按 `docs/deployment.md` 清单验收前，汇报只能写“未做实机多屏验收”。

---

## 7. 验证与协作纪律（实施时逐 PR 遵守）

按 `docs/development.md:46-60` 验证矩阵合并执行，同一 PR 命中多行时取并集：

- 纯文档/纯注释：检查 Markdown 相对链接与引用路径有效，无需浏览器 QA。
- 纯函数、状态机、协议、静态扫描规则：`npm run test:unit`；新 QA 纯单测命名 `packages/qa/tests/<name>-unit.test.mjs`。
- 公共 API、core 组件行为、QA 逻辑或构建配置变更：`npm run check` + `npm run typecheck` + 完整 `npm test` + `npm run build`（涉及 Pages 时先 `npm run build:pages` 再 `npm run build` 恢复普通离线产物）+ `npm run check:visual` + `npm run check:offline`；布局/样式变更必须实际打开失败项与代表页 PNG 截图查看，样式收尾跑 `verify-snapshot`。
- 涉及 `file:` 外部链路的变更：验证 `examples/external-minimal` 与 `examples/external-blueprint`；涉及公共导出或契约时同步 `packages/core/README.md`、`packages/qa/README.md`、`docs/`、`packages/core/MIGRATION.md` 与必要语言字典。
- 生命周期与基线硬规则：不预启长期 `npm run dev`、不按端口查杀进程；`npm test` 需本机 Edge 与公网 npm registry，QA 测试串行、不并行跑两套；`probes` 基线只在人工看过截图确认符合预期后用显式 `--update-baseline` 更新并审查 diff，`verify-snapshot` 绝不写快照。
