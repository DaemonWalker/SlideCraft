# QA 高级检查契约

本文是 `sheets`、`typography`、`probes` 和 `snapshot` 的完整配置契约；命令、通用参数、基础检查、退出码与生命周期见 [@slidecraft/qa README](../README.md)。

## 缩略拼图 `sheets`

用于 AI 内部走查减少逐张读取 1920×1080 PNG 的成本；**默认不被 `check:visual` 强制生成**（`visual` 保持只产单页 PNG），必须显式运行 `slidecraft-qa sheets`（或配置 `sheets` 后显式运行）。

- 图片来源与是否重开浏览器：
  - 默认源目录为 `<outDir>/screenshots/visual`。该目录已有 PNG 时**直接使用，不启动浏览器和 Vite server**。
  - 传 `--from-dir <dir>` 时只读取指定目录：目录不存在报 `sheets-source-dir-missing` 非零退出，目录无匹配 PNG 报 `sheets-no-screenshots` 非零退出，不会静默新开浏览器。
  - 未传 `--from-dir` 且默认目录无 PNG 时，默认自动先运行一次 `visual` 再拼图（传 `--no-visual-fallback` 可关闭自动兜底改为非零报错）；传 `--run-visual` 总是先跑 visual。若自动 visual 有硬失败，`sheets` 仍照常把已生成截图拼好供排查，但追加 error 级 `sheets-source-visual-failed` 使退出码非零。
- 元数据识别：优先读 `<outDir>/visual-report.json`（或 `report.json` 且 `command === 'visual'`）的 `pages[]` 精确映射 `pageIndex/pageId/locale`；外部目录或合成图片回退解析文件名 `NN-<pageId>-<locale>.png`（如 `01-cover-zh-CN.png`），无法解析时按序号与文件名兜底（`locale: 'unknown'`）。支持 `--slides` 与 `--locales` 筛选。
- 网格参数（可用 CLI、`config.sheets` 或默认值）：
  - 默认 `columns: 3`、`rows: 2`、`perSheet: columns × rows`（即 3×2 六宫格），`perSheet` 不能超过 `columns * rows`；`columns`/`rows` 范围 1..8。
  - `thumbWidth` 默认 `640`（16:9 缩略高度自动 `round(thumbWidth * 9/16)`，非 16:9 源图用 `contain` 居中不拉伸变形）；`gap = 24px`，页眉高 `56px`，每格下方标签带高 `38px`。默认整张 JPG 尺寸为 **2016 × 924**（`thumbWidth=640` 时）。
  - 页眉写明 `locale`、当前张序号和页码范围；每格下方标签带显示 `#页码 页面ID (locale)`（过长截断加省略号），避免读图错位。
  - `format` 默认 `'jpeg'`（`quality` 默认 82，mozjpeg），也支持 `'png'`；`groupByLocale` 默认 `true`（按语言分组拼图，不同 locale 不混在一张图里），可用 `--no-locale-group` 或配置关闭。清理旧的 `sheet-*` 拼图文件后再写入，避免残留过期拼图。
- 产物与映射清单（全部在工作产物目录 `<outDir>/sheets/`，默认 `.slidecraft-qa/sheets/`）：
  - `sheet-01-<locale>.jpg`（或 `.png`）等拼图文件；
  - `sheets.json`：`{ version: 1, sourceDir, columns, rows, perSheet, thumbWidth, thumbHeight, format, groupByLocale, sheets: [{ index, file, locale, width, height, pages: [{ pageIndex, pageId, locale, screenshot, file }] }] }`，AI 先看拼图再按 `sheets.json` 里的 `pageIndex` / `file` 回查单页原图。
  - 报告写入 `report.details.sheets` / `sheetsDir` / `manifestFile` / `sheetsCount`，并记录 info 规则 `sheets-generated`；运行报告中 `pagesChecked` 不计拼图产物页。

## 可配置字重与最小字号 `typography`（含蓝图可选 profile）

配置契约（`QaConfig.typography`）：

```ts
typography: {
  enabled: true,                         // 默认 false；只有显式开启（或 CLI --typography）才在 visual 中运行
  preset: 'engineering-blueprint',       // 可选预设名称；默认 undefined（普通配置不套任何主题字阶）
  allowedFontWeights: [400, 600, 700, 800], // 可选；普通配置缺省默认 [400,500,600,700,800]，蓝图 preset 为 [400,600,700,800]
  minFontSize: 20,                       // 逻辑 CSS px（computed font-size 不受 CSS transform scale 影响）
  exceptions: ['[data-font-size-exception]', '.my-footer-label'], // 语义选择器数组
  exceptionMinFontSize: 18,              // 可选：exceptions 内仍需满足的最低字号；不设则 exceptions 豁免 minFontSize
  scopeSelector: '[data-slidecraft-canvas]', // 可选扫描根选择器，默认画布；匹配不到或语法错误直接报错非零退出
  severity: 'error',                     // typography-font-weight / typography-font-size 默认 severity
  excludeSlides: ['interactive-demo'],   // 可选：按页面 id 或 1 起页码排除
}
```

合并规则：`preset: 'engineering-blueprint'` 提供预设默认字段，显式配置的 `allowedFontWeights` / `minFontSize` / `scopeSelector` / `severity` / `exceptionMinFontSize` 覆盖预设对应字段；`exceptions` 为**预设例外 ∪ 用户 `exceptions`**（追加，便于在保留蓝图标准标签例外的同时补充自定义语义标签）。CLI `--typography` / `--no-typography` 覆盖 `enabled`。`severity` 也可被 `rules['typography-font-weight']` / `rules['typography-font-size']`（含 `'off'`）按规则覆盖。

扫描规则（浏览器内 `collectTypographyFindingsInBrowser`）：

- 在 `scopeSelector` 根及其所有后代中查找**含非空直属文本节点**的元素（支持 HTML 与 SVG `<text>`/`<tspan>`）。
- 跳过不可见元素：`display: none`、`visibility: hidden/collapse`、任一祖先链 `opacity < 0.05`、`getClientRects()` 为空或宽高为 0，以及带 `data-qa-ignore` 或位于 `aria-hidden="true"` 内的元素。
- 直接读取 `window.getComputedStyle(el)` 的 `font-size`（逻辑 CSS px，CSS transform 不影响 computed 值）与 `font-weight`（解析数值，非数值兜底 400）。
- 父子/祖孙同文本去重：若某候选元素的祖先候选与其规范化 `textContent` 完全相同，只保留最内层（最具体）候选；候选本身按直属文本判定，避免父容器与子 `span` 重复报告同一段文本；同一 `(selector, rule)` 去重。
- 违规报告：`typography-font-weight` 与 `typography-font-size`（`phase: 'typography'`），`severity` 取配置（默认 `error`，开启后硬失败退出码 1）。每条 issue 带 `pageId`/`slideId`、`pageIndex`、`locale`、`selector`、`screenshot` 与 `details: { fontWeight, fontSize, allowedFontWeights / minFontSize, text }`，消息同时写明实际值与期望值。

**工程蓝图可选 profile**（导出常量 `engineeringBlueprintTypographyProfile`，也可在 `typography.preset: 'engineering-blueprint'` 引用；定义在 `src/typography.ts` 并从包根导出）：

- 对应[工程蓝图主题 §2.3](../../../docs/engineering-blueprint.md) 规范：`allowedFontWeights: [400, 600, 700, 800]`、`minFontSize: 20`、`severity: 'error'`。
- 语义例外（`exceptions`）覆盖规范允许的 18px 标签/页脚/编号位置：`.slide__eyebrow`、`.slide__duration`、`.slide__footer`、`.title-layout__eyebrow`、`.tag-list`、`.callout strong`、`.metric__label`、`.process-layout__number`、`.bp-number`、`.code-block__caption`、图表 `figcaption`（`.architecture-diagram` / `.sequence-diagram` / `.cycle-diagram__figure`）、`.sequence-diagram__message-label`、通用语义标记 `[data-font-size-exception]`，以及组件内置 SVG 次级图形说明 `.architecture-diagram__node-description`。
- **关于 `.architecture-diagram__node-description` 的如实说明**：实测发现 `ArchitectureDiagram` 组件内部 SVG 节点次级描述固定为 `14px / 400`（组件内部固定图形排版，非普通正文或 HTML 标签；设为 18px 会撑破节点框）。profile 未篡改文档 20px 正文标准，也未把它当正文放行，而是把这一个具体组件内部 SVG 次级说明类名显式列入语义例外；其余任何非例外元素 `< 20px`（包括放入例外元素内部的更小字号若配置了 `exceptionMinFontSize`）与任何白名单外字重仍按 `error` 报错。蓝图课件的自定义编号标签（如 `outline-index`、`arch-notes__index`）通过添加语义属性 `data-font-size-exception` 纳入 18px 标签例外，而不是写业务 class 通配。
- 内置 `decks/blueprint` 和外置 `examples/external-blueprint` 均已启用该预设并通过 visual；默认主题与未声明 preset 的课件完全不加载此 profile。

## 自定义选择器探针与测量基线 `probes`

配置契约：

```ts
export default {
  baselineFile: 'qa-baseline.json',   // 可提交路径（相对 cwd 解析）；默认 'qa-baseline.json'，也可 CLI --baseline-file 覆盖
  probeTolerancePx: 2,                // 默认 2px；CLI --tolerance 优先
  probes: [
    {
      name: 'slide-title-position',   // 必填，非空且唯一
      selector: '.slide__title',      // 必填，非空 CSS 选择器
      pages: [2, '4', 'concept'],      // 页码数字、页码字符串或页面 id（不支持区间字符串 '4-5'）；省略则全部页适用
      fields: ['top', 'left', 'width'], // 可选：top/bottom/left/width/height/right 任意非空子集，默认 ['top','left','width','height']
      spacing: { selector: '.slide__header', axis: 'vertical' }, // 可选单个对象或对象数组
    },
  ],
}
```

> `pages` 数组元素支持 `number | string`（如 `[2, '4', 'concept']`），按页码字符串相等或 `pageId` 相等匹配；省略 `pages` 表示所有巡检页都测量该探针（前提是该选择器在这些页都存在，否则报 `probe-selector-not-found` 非零退出）。**不要把某一套蓝图课件的第 4 页坐标、`.flow-steps`、`.llm-basics-slide`、`calloutMarginTop` 写进框架默认配置**——框架默认实现不含任何业务选择器或页码。

测量与间距定义：

- 在 `applyCaptureCss` 后的 1920×1080 视口测量，通过 `toLogicalRect` 同一换算公式（`scale = canvasRect.width / 1920`，相对画布原点 `(r.left - cRect.left)/scale` 等，保留 2 位小数）转为逻辑坐标；在 `visual` 中于 `settlePage()` 后执行。
- `vertical` 间距（默认）定义为 `target.top - other.bottom`（参照元素底边到被测元素顶边的间距）；`horizontal` 间距为 `target.left - other.right`（参照元素右边到被测元素左边的间距）。间距也写入 `values`，同样参与容差比较。
- `spacing` 为单个对象且未写 `label` 时基线字段名为 `spacing`；写了 `label` 时为 `spacing.<label>`；`spacing` 数组多项未写 `label` 时自动命名 `spacing.<axis>.<序号>`（保证唯一）。

执行契约：

- 独立命令 `slidecraft-qa probes`：内置临时 server + Edge（或显式 `--base-url`），按 `locales` × `slides` 测量，支持 `--update-baseline`、`--baseline-file`、`--tolerance`。
- 挂在 `visual` 中：当 `config.probes` 非空且未传 `--no-probes` 时自动测量并在本轮统一做基线比较（或 `--update-baseline` 更新）；probe 问题记录的 `phase` 均为 `'probes'`，并携带当页 visual 截图路径。
- **只有显式 `--update-baseline` 才写基线文件**（原子写：先写临时文件再 rename）。普通比较只读基线文件，绝不改写其内容或 mtime；自动化测试断言了前后 `mtimeMs` 与字节完全一致。
- 基线 JSON 格式 `{ version: 1, updatedAt, tolerancePx, entries: { "<locale>#<pageIndex>:<pageId>:<probeName>": { probe, selector, pageId, pageIndex, locale, values } } }`（key 含 locale，因此不同语言的布局分别存基线，不会跨语言误比）。
- `--update-baseline` 时：若任一 probe 找不到目标或 spacing 选择器（`probe-selector-not-found` / `probe-spacing-selector-not-found`），报 `error`、返回非零且**拒绝写入/污染已有基线文件**。部分范围更新（传了 `--slides` 或 `--locales`，或子集页数少于总页数）只替换该范围条目并保留其余范围旧条目；全量更新则重写整个 `entries`。成功后记 info 规则 `probe-baseline-updated` 与 `details.probes.baselineUpdated: true`。
- 普通比较时：
  - 基线文件不存在或 JSON 格式无效 → `probe-baseline-file-missing`（`error`，退出码 1），不自动创建文件。
  - 当前测量项在基线中无记录 → `probe-baseline-missing-entry`（默认 `error`）。
  - 字段超容差 → `probe-baseline-mismatch`（默认 `error`，`rules['probe-baseline-mismatch']` 可改为 `warning`/`off`），`details` 输出 `{ probe, key, field, baseline, current, delta, tolerancePx }`，消息同时打印 `baseline=... current=... delta=...`。
  - 测量失败项（选择器不存在）同样记 `error`（默认）并令退出码非零。`probe-baseline-missing-entry` / `probe-selector-not-found` / `probe-spacing-selector-not-found` 等规则也可通过 `rules` 调整严重级别，但建议保持 `error`。

## 内容与页序保真快照 `snapshot` / `verify-snapshot`

用于「只改样式、不改文案和页序」等任务的前后保真验证。不使用 `cp -r` 整目录备份、不使用 `mtime` 判断修改、也不用正则抽取 Vue 文本冒充内容对比。

- 内容加载方式：复用 `content` 的 Vite SSR 加载机制（`createContentCheckServer(cwd)`：`configFile: false`、`attachmentLimits()` + `vue()`、`resolve.dedupe: ['vue']`、系统分配空闲端口、`ssrLoadModule`）。server 登记到统一 `runSession` 生命周期：正常/异常/`finally`/`SIGINT`/`SIGTERM` 均幂等关闭。加载后先运行 `validateDeckDefinition`，结构不合法直接报错非零且不写快照。
- 快照内容（`version: 1` JSON，`DeckSnapshotFile`）：
  - `slideIds`：运行时解析后的页面 `id` 顺序数组；
  - `content`：按 `<slideId>` 键保存每页**各语言完整 `content` 纯数据**（深拷贝为纯 JSON，无函数/组件实例）；
  - `messages`：课件级 `messages` 完整对象；
  - `components`：按 `<slideId>` 记录稳定组件引用标识——优先取 SFC 编译产物的 `__file` 转为相对 `cwd` 的 POSIX 路径（如 `src/deck/slides/cover/Slide.vue`），无 `__file` 时回退 `name:<组件名>`，不做脆弱哈希猜测；
  - `deck`：`{ id, theme?, defaultLocale, locales? }`；以及 `entry`（相对路径）、`createdAt` 与写入时记录的 `allowChanges`。
- 文件与参数：
  - 快照路径取 `--file` → `config.snapshot.file` → 默认 `qa-snapshot.json`（相对 `cwd` 解析，建议放可提交位置）。
  - 入口取 `--entry`（只允许一个）→ `config.snapshot.entry` → 默认入口解析（仅当默认入口唯一，如外部课件 `src/deck/index.ts`；仓库根同时匹配 demo+blueprint 两个默认入口时报 `snapshot-entry-ambiguous` 非零退出，要求显式 `--entry`）。
  - `snapshot` 本身就是写快照命令（覆盖写目标文件），同时支持显式 `--update` 标记；`verify-snapshot` 只读快照与源码、只写 `.slidecraft-qa/report.json` 报告，**绝不写快照文件**（测试断言快照 mtime 与字节不变）。`verify-snapshot` 传 `--update` 或 `--update-baseline` 被 CLI 拒绝返回退出码 `2`；快照文件不存在报 `snapshot-file-missing` 非零退出且不创建文件。
- `allowChanges` 匹配器（`matchesAllowPath`）：
  - 路径按 `.` 分段：`content.<slideId>.<locale>.<字段>[.<子键或数组下标>]`（如 `content.cover.zh-CN.bullets.0`），另有 `slideIds`、`components.<slideId>`、`messages.<...>`、`deck.<...>`。
  - 模式也按 `.` 分段：`*` 匹配恰好一段，`**` 匹配零或多段，其余 token 精确匹配段名。只要模式匹配字段路径本身**或它的任意前缀段**即视为命中（例如 `content.*.*.bullets` 命中 `content.cover.zh-CN.bullets.0`，`messages.title` 前缀匹配 `messages.title` 本身）。常用写法：`content.*.*.subtitle`、`content.cover.**`、`messages.zh-CN.title`、`components.cover`；页序本身默认严格保护，除非显式写 `slideIds`（或在 pattern 中写 `**`）才会被允许。
  - 生效的 `allowChanges`：`snapshot` 写入时为「`config.snapshot.allowChanges` ∪ CLI `--allow`（可重复或逗号分隔）」并存入快照；`verify-snapshot` 比较时取「快照内 `allowChanges` ∪ verify 时 `config.snapshot.allowChanges` ∪ verify CLI `--allow`」的并集。
- 对比规则与报告（`phase: 'snapshot'`）：
  - 页序数组 `slideIds` 不一致 → `snapshot-slide-order-changed`（单独报告一次，不按页序错位连坐刷出大量假 `content` 差异，因为 `content`/`components` 按 `slideId` 对齐比较）。
  - 组件标识差异 → `snapshot-component-changed`；`messages` 差异 → `snapshot-messages-changed`；`deck` 元数据差异 → `snapshot-meta-changed`；其余 `content` 差异 → `snapshot-content-changed`（未覆盖时默认 `error` → 非零退出，规则名均可被 `rules` 覆盖）。
  - 每条差异带 `path`、消息中的前后摘要以及 `details: { diffKind: 'changed'|'added'|'removed'|'order', before, after }`，相关字段问题附带 `slideId`/`pageId`。
  - 被 `allowChanges` 命中的差异不报错，写为 `severity: 'info'` 的 `snapshot-allowed-change`（含命中的 `allowRule`），并在报告 `details.snapshot` 汇总 `totalDiffs`、`allowedDiffs`、`disallowedDiffs`、`written: false`。
