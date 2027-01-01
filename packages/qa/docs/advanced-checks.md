# QA 高级检查契约

本文是 `sheets`、`typography`、`probes` 和 `snapshot` 的完整配置契约；命令、通用参数、基础检查、CLI 参数白名单、退出码（`0`/`1`/`2` 与信号 `130`/`143`）、完整 `bypassRules` 规则清单与生命周期见 [@slidecraft/qa README](../README.md)。

> **规则严重度、`strict` 预设与交互态巡检同步说明**：`strictRules`（`preset: 'strict'`）共 7 项 `'error'`：`console-error`、`dom-overflow`、`settle-timeout`、`slidecraft-warning`、`message-key-invalid`、`text-clipped`、`svg-text-overlap`。合并优先级为 `config.rules` 单项 > `preset: 'strict'` > 子配置传入 severity > 默认。`text-clipped` 与 `svg-text-overlap` 在 `visual` 主 pass 运行，默认均为普通规则 `warning`（复用 `domOverflow.excludeSelectors`/`excludeSlides`、`data-qa-allow-overflow`、`data-qa-ignore`、`aria-hidden` 与可见性过滤豁免）。`interactionStates`（默认 `false`，仅 `visual` 有效，CLI `--interaction-states`/`--no-interaction-states` 覆盖 config）开启后在主 pass 正常完成后自动切换 TabPanel 非默认 tab、推进 StepReveal 至完成态并复测原 `slide-overflow`/`dom-overflow`/`typography` 规则（附 `details.state`，截图写 `screenshots/interaction/`，不调用 `addPage`、不改 `pagesChecked`）。完整判定阈值、选择器、排除项与报告 `details` 结构见 [QA README](../README.md)。

## 缩略拼图 `sheets`

用于 AI 内部走查减少逐张读取 1920×1080 PNG 的成本；**默认不被 `check:visual` 强制生成**（`visual` 保持只产单页 PNG），必须显式运行 `slidecraft-qa sheets`（或配置 `sheets` 后显式运行）。

- 图片来源与是否重开浏览器：
  - 默认源目录为 `<outDir>/screenshots/visual`。该目录已有 PNG 时**直接使用，不启动浏览器和 Vite server**。
  - 传 `--from-dir <dir>` 时只读取指定目录：目录不存在报 `sheets-source-dir-missing`（`bypassRules` `error`，不可被 `rules` 屏蔽）非零退出；目录存在但过滤后无匹配 PNG 报 `sheets-no-screenshots`（同样 `bypassRules` `error`）非零退出，不会静默新开浏览器。
  - 未传 `--from-dir` 且默认目录无 PNG 时，默认自动先运行一次 `visual` 再拼图（传 `--no-visual-fallback` 可关闭自动兜底改为报 `sheets-no-screenshots` 非零退出）；传 `--run-visual` 总是先跑 visual。若自动 visual 有硬失败，`sheets` 仍照常把已生成截图拼好供排查，但追加 `error` 级 `sheets-source-visual-failed` 使退出码非零（该规则本身可被 `rules` 覆盖，默认建议保持 `error`）。
  - **内调 visual 的报告隔离（`--run-visual` 与自动兜底）**：内调 `runVisualCommand` 时传入独立的中间输出目录 `<outDir>/sheets-visual/`，因此 visual 的 `report.json` / `visual-report.json` 写在 `<outDir>/sheets-visual/` 下，**不再覆盖** `<outDir>/report.json`；截图写到 `<outDir>/sheets-visual/screenshots/visual/`。未显式传 `--from-dir` 时，`sheets` 直接把该目录作为 `fromDir`（`sourceDir`）读取 PNG；显式传了 `--from-dir` 时仍从用户指定目录取图。最终 `<outDir>/report.json`（和 `sheets-report.json`）由随后的 `sheets` `runSession` 写出，`command` 恒为 `'sheets'`，其 `details.sourceVisual` 记录内调 visual 的摘要 `{ ok: boolean, runId: string, reportPath: string, pagesChecked: number }`（`reportPath` 指向 `<outDir>/sheets-visual/report.json`）；未内调 visual 时 `details` 不含 `sourceVisual`。
- 网格参数运行时校验（`validateSheetsOptions` 失败报 `sheets-config-invalid`，`bypassRules` `error`，不可被 `rules` 屏蔽）：
  - CLI 预检先于运行时校验：CLI 上传 `--columns`/`--rows` 不在 `1..8`、`--per-sheet` 不在 `1..columns×rows`（未传 `--columns`/`--rows` 时按 `3×2=6`）、非整数、越出 `160..1920` 的 `--thumb-width`、越出 `1..100` 的 `--quality`、非 `jpeg|png` 的 `--format`、非法 `--slides` 语法，都直接在 CLI 层返回退出码 `2`，并写本轮 `ok: false` 失败报告（`cli-args-invalid` `bypassRules` `error`）覆盖同名 `report.json`（及合法 `<command>-report.json`）。
  - 运行时与 schema 校验：来自 `config.sheets` 的字段先由 `validateQaConfig` 在 session 开头按与 `validateSheetsOptions` 一致的数值域校验（`columns`/`rows` `1..8` 整数、`perSheet` `1..columns×rows` 整数、`thumbWidth` `160..1920` 整数、`format` `'jpeg'|'png'`、`quality` `1..100`、`groupByLocale` boolean、`outDir` 非空字符串），不合法发 `qa-config-invalid`（`bypassRules` `error`）退出 `1`，不触发内调 visual。程序化直接传 `options.columns`/`perSheet` 等覆盖值不在 config schema 内，仍由运行时 `validateSheetsOptions` 报 `sheets-config-invalid`（`bypassRules` `error`）退出 `1`（`optionError` 时不启动 visual 兜底）。
- 元数据识别：本次内调了 visual 时优先读 `<outDir>/sheets-visual/visual-report.json`（或其 `report.json`，要求 `command === 'visual'`）的 `pages[]` 精确映射 `pageIndex/pageId/locale`；未内调 visual 时读 `<outDir>/visual-report.json`（或 `report.json` 且 `command === 'visual'`）。外部目录或合成图片回退解析文件名 `NN-<pageId>-<locale>.png`（如 `01-cover-zh-CN.png`），无法解析时按序号与文件名兜底（`locale: 'unknown'`）。支持 `--slides` 与 `--locales` 筛选（`--slides` 在此按页码数字过滤截图元数据，`--locales` 按 locale 字符串精确匹配）。
- 网格默认值与尺寸：
  - 默认 `columns: 3`、`rows: 2`、`perSheet: columns × rows`（即 3×2 六宫格）。
  - `thumbWidth` 默认 `640`（16:9 缩略高度自动 `round(thumbWidth * 9/16)`，非 16:9 源图用 `contain` 居中不拉伸变形）；`gap = 24px`，页眉高 `56px`，每格下方标签带高 `38px`。默认整张 JPG 尺寸为 **2016 × 924**（`thumbWidth=640` 时）。
  - 页眉写明 `locale`、当前张序号和页码范围；每格下方标签带显示 `#页码 页面ID (locale)`（过长截断加省略号），避免读图错位。
  - `format` 默认 `'jpeg'`（`quality` 默认 82，mozjpeg），也支持 `'png'`；`groupByLocale` 默认 `true`（按语言分组拼图，不同 locale 不混在一张图里），可用 `--no-locale-group` 或配置关闭。清理旧的 `sheet-*` 拼图文件后再写入，避免残留过期拼图。
- 产物与映射清单（默认写在工作产物目录 `<outDir>/sheets/`；若配置 `sheets.outDir` 则以其为准，否则默认 `sheets` 子目录）：
  - `sheet-01-<locale>.jpg`（或 `.png`；不分组时为 `sheet-01.jpg` 等）等拼图文件；
  - `sheets.json`（写入 `sheetsOutDir`，即默认 `<outDir>/sheets/sheets.json`）：`{ version: 1, generatedAt, sourceDir, columns, rows, perSheet, thumbWidth, thumbHeight, format, groupByLocale, sheets: [{ index, file, locale, width, height, pages: [{ pageIndex, pageId, locale, screenshot, file }] }] }`。路径字段口径按源码精确说明：拼图项 `sheets[i].file` 为 `path.posix.join(path.basename(sheetsOutDir), fileName)`（默认形如 `sheets/sheet-01-zh-CN.jpg`，是 `outDir` 下的相对路径写法，直接相对 `sheets.json` 所在目录拼接会多一层 `sheets/`；最稳是用 `path.join(path.dirname(sheetsJsonPath), path.basename(item.file))` 或读报告 `details.sheets` 中各项附带的 `absolutePath`）；`pages[j]` 回查单页原图时用 `path.join(sourceDir, pages[j].file)`（`pages[j].file` 为源单页 PNG 纯文件名，`pages[j].screenshot` 为 `<basename(fromDir)>/<文件名>`）。AI 先看拼图再按 `sheets.json` 里的 `pageIndex` / `file` 回查单页原图。
  - 报告写入 `report.details.sheetsDir` / `manifestFile` / `sheets` / `sheetsCount`（以及 `sourceImageCount`、`visualFailed`，内调 visual 时另有 `sourceVisual` 摘要），并记录 info 规则 `sheets-generated`（可被 `rules` 调）；`pages` 数组不添加拼图行，因此 `pagesChecked` 与 `checksRun` 都不计拼图产物页。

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

合并规则与程序化解析函数：

- `resolveTypographyOptions(config = {}, overrides = {})` 中 `overrides` 支持 `{ enabled?: boolean, preset?: 'engineering-blueprint' }`：`overrides.preset` 优先于 `config.preset`；`enabled` 字段**现在由 `isTypographyEnabled(config, overrides.enabled)` 计算返回**（`overrides.enabled` 不再被忽略；未传 override 时仅 `config.enabled === true` 为 `true`）。返回类型 `ResolvedTypographyOptions.enabled?: boolean`，运行时恒为 boolean；返回对象还含合并后的 `scopeSelector`（默认 `'[data-slidecraft-canvas]'`）、`allowedFontWeights`、`minFontSize`（默认 `20`）、`exceptions`、`exceptionMinFontSize` 与 `severity`。
- `preset: 'engineering-blueprint'` 提供预设默认字段，显式配置的 `allowedFontWeights` / `minFontSize` / `scopeSelector` / `severity` / `exceptionMinFontSize` 覆盖预设对应字段；`exceptions` 为**预设例外 ∪ 用户 `exceptions`**（`[...preset.exceptions, ...config.exceptions]` 顺序拼接，便于在保留蓝图标准标签例外的同时补充自定义语义标签）。CLI `--typography` / `--no-typography` 覆盖 `enabled`。`severity` 也可被 `rules['typography-font-weight']` / `rules['typography-font-size']`（含 `'off'`）按规则覆盖。
- `isTypographyEnabled(config, override)` 判定：`override !== undefined` 时直接用 `override`，否则 `config?.enabled === true`。`shouldSkipTypographySlide(excludeSlides, pageId, pageIndex)` 按 `excludeSlides` 中命中页面 id 或字符串页码跳过该页 typography 检查。

扫描规则（浏览器内 `collectTypographyFindingsInBrowser`，自包含函数）：

- 在 `scopeSelector` 根及其所有后代中查找**含非空直属文本节点**的元素（支持 HTML 与 SVG `<text>`/`<tspan>`）。`scopeSelector` 语法无效或未匹配到元素、以及 `exceptions` 中含无效选择器时会在 visual 主 pass 单页测量段内抛错，被单页 `try/catch` 捕获记为 `page-evaluation-failed`（默认 `error`，带 `pageIndex`/`pageId`/`details.stack`）并继续检查后续页，最终非零退出。
- 跳过不可见元素：`display: none`、`visibility: hidden/collapse`、任一祖先链 `opacity < 0.05`、`getClientRects()` 为空或宽高为 0、屏读专用 1×1 绝对定位裁剪文本（如 `clip: rect(0,0,0,0)` 的 `.sr-only`），以及带 `data-qa-ignore` 或位于 `aria-hidden="true"` 内的元素。
- 直接读取 `window.getComputedStyle(el)` 的 `font-size`（逻辑 CSS px，CSS transform 不影响 computed 值）与 `font-weight`（解析数值，非数值兜底 400）。
- 父子/祖孙同文本去重：若某候选元素的祖先候选与其规范化 `textContent` 完全相同，只保留最内层（最具体）候选；候选本身按直属文本判定，避免父容器与子 `span` 重复报告同一段文本；同一 `(selector, rule)` 去重。
- 违规报告：`typography-font-weight` 与 `typography-font-size`（`phase: 'typography'`），`severity` 取配置（默认 `error`，开启后默认硬失败退出码 1）。每条 issue 带 `pageId`/`slideId`、`pageIndex`、`locale`、`selector`、`screenshot` 与 `details: { fontWeight, fontSize, allowedFontWeights, minFontSize, text }`（字重违规带有效 `allowedFontWeights`，字号违规带有效 `minFontSize`），消息同时写明实际值与期望值。`pages` 中 `phase: 'typography'` 条目独立汇总（`ok`/`issueCount`/`warningCount`），不计入 `summary.pagesChecked`。

**工程蓝图可选 profile**（导出常量 `engineeringBlueprintTypographyProfile`，也可在 `typography.preset: 'engineering-blueprint'` 引用；定义在 `src/typography.ts` 并从包根导出）：

- 对应[工程蓝图主题 §2.3](../../../docs/engineering-blueprint.md) 规范：`allowedFontWeights: [400, 600, 700, 800]`、`minFontSize: 20`、`severity: 'error'`。
- 预设 `exceptions` 数组与 `src/typography.ts` 逐字一致，**共 37 项**（覆盖 HTML 元信息 caption/标签与 SVG 内部几何标签；CSS 选择器原样匹配，不是前缀简写）：
  .slide__eyebrow、.slide__duration、.slide__footer、.title-layout__eyebrow、.tag-list、.callout strong、.metric__label、.process-layout__number、.bp-number、.code-block__caption、.code-diff__caption、.code-diff__versions、.terminal-block__header、.terminal-block__exit、.config-block__header、.config-block__secret、.request-response__caption、.http-panel__label、.http-panel__method、.http-panel__duration、.http-panel__section h3、.attachment-download__meta、.image-figure__caption、.timeline__meta、.example-flow__unified-heading、.architecture-diagram figcaption、.sequence-diagram figcaption、.cycle-diagram__figure figcaption、.cycle-diagram__truncation、.sequence-diagram__message-label、.sequence-diagram__participant-subtitle、.architecture-diagram__edge-label、.architecture-diagram__node-description、.cycle-diagram__number、.cycle-diagram__description、.bp-svg-subtext、[data-font-size-exception]。
- **例外与字重的关系**：`exceptions` 只豁免 `minFontSize`（若用户另行配置了 `exceptionMinFontSize`，则所有例外——预设与自定义合计——统一改用该字号下限，见 `exceptionMinFontSize` 说明），**不豁免字重白名单**：例外内文字仍须满足 `allowedFontWeights: [400, 600, 700, 800]`。例如 `.code-diff__versions`（16px）与 SVG 标签（14–18px）可豁免字号，但若内部 `strong` 因 `bolder` 计算出 900 字重仍会报 `typography-font-weight`。内置 `CodeBlock`/`CodeDiff` 代码正文在蓝图下为 22px（≥20px 无需例外）。自定义 18px 短标签仍推荐用 `data-font-size-exception` 或具体 class 追加，不用业务通配。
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
      pages: [2, '4', 'concept'],     // 正整数页码、正整数字符串或无首尾空白的页面 id（非区间展开）；省略则全部页适用
      fields: ['top', 'left', 'width'], // 可选：top/bottom/left/width/height/right 任意非空子集，默认 ['top','left','width','height']
      spacing: { selector: '.slide__header', axis: 'vertical' }, // 可选单个对象或对象数组
    },
  ],
}
```

`pages` 与 `validateProbesConfig` 校验：

- `pages` 若提供必须是非空数组；元素合法性（`isValidProbePageItem`）：
  - `number`：必须是整数且 `>= 1`（`2` 合法，`0`、`-1`、`1.5`、`NaN` 拒绝）；
  - `string`：非空且无首尾空白（`item.trim() === item`）。若字符串是数字形态（`Number(item)` 有限），还必须匹配纯数字 `/^\d+$/` 且数值 `>= 1`（因此 `'4'`、`'01'` 合法，而 `'0'`、`'-1'`、`'1.5'`、`'1e2'`、`'0x10'`、`' 4'`、`'4 '`、`''` 均非法）；非数字形态的非空字符串视为页面 id（如 `'concept'`）合法。
  - `'4-5'` 这类字符串虽然能通过“非数字字符串 pageId”形式校验，但**不会被当作区间展开**（匹配页码或 `pageId` 相等，所以只有课件里恰好存在 id 为 `'4-5'` 的页面才会命中），不要写区间字符串表达页码范围。
  - 只选部分页（如 `pages: [1]` 或 `pages: [2, 4]`）完全合法，`validateProbesConfig` **不会**要求探针覆盖全部巡检页；省略 `pages` 才表示对所有目标巡检页适用（前提是对应选择器在这些页都存在）。
- 其他静态配置校验：每个探针 `name` 非空且唯一、`selector` 非空、`fields` 若提供为非空且仅含 `top/bottom/left/width/height/right`、`spacing.selector` 非空且 `axis` 只能为 `'vertical' | 'horizontal'`（省略默认 `'vertical'`）。失败统一报 `probes-config-invalid`（`bypassRules` `error`）在起 server/browser 前退出 `1` 写报告。容差必须是非负有限数；`probes` 独立命令要求 `probes` 非空；`--update-baseline` 在 `visual` 中要求 probes 已启用（`config.probes` 非空且未传 `--no-probes`）。
- **运行时前置保护（测量前/基线评估前拦截）**：
  - `probe-pages-out-of-range`（`bypassRules` `error`）：探针 `pages` 中的数字或纯数字字符串元素对应页码不在 `1..slideCount` 内时，在取得 `slideCount` 后、正式测量前发出（`details` 含 `{ probe, entry, pageIndex, slideCount }`），不测量、不评估/写基线，退出码 `1`。
  - `probe-pages-unmatched`（`bypassRules` `error`）：仅在**全量巡检**（未显式传 `--slides`，且目标页码数量等于 `slideCount`）且测量完整、未收到中断信号时检查：探针 `pages` 中的非纯数字字符串页面 id（`!/^\d+$/`）若不在实际访问到的 `slideId` 集合中，按 `(probe, pageId)` 去重逐条发出（`details: { probe, pageId }`），不做基线评估/写入，退出码 `1`（`visual` 中还会直接结束 body 不再进入 RM pass）。局部 `--slides` 子集或测量不完整时不做这项全量集合判定。

测量与间距定义：

- 在 `applyCaptureCss` 后的 1920×1080 视口测量，通过 `toLogicalRect` 同一换算公式（`scale = canvasRect.width / 1920`，相对画布原点 `(r.left - cRect.left)/scale` 等，保留 2 位小数）转为逻辑坐标；在 `visual` 中于 `settlePage()` 后执行。
- `measureProbeInBrowser` 查找元素顺序为画布内 `canvas.querySelector(selector)` 找不到再回退 `document.querySelector(selector)`。`[data-slidecraft-canvas]` 画布本身不存在、或主选择器未命中（`!el` 或画布缩放 `scale <= 0`）都归 `errorKind: 'selector-not-found'`（`probe-selector-not-found`），不归语法错误。
- `vertical` 间距（默认）定义为 `target.top - other.bottom`（参照元素底边到被测元素顶边的间距）；`horizontal` 间距为 `target.left - other.right`（参照元素右边到被测元素左边的间距）。间距也写入 `values`，同样参与容差比较。
- `spacing` 为单个对象且未写 `label` 时基线字段名为 `spacing`；写了 `label` 时为 `spacing.<label>`；`spacing` 数组多项未写 `label` 时自动命名 `spacing.<axis>.<序号>`（若重复再追加 `.2`、`.3` 保证唯一）。

### 探针测量错误与基线比较规则（分清 `rules` 可调与不可屏蔽）

基线条目 key 格式 `probeEntryKey` 仍为 `` `${locale}#${pageIndex}:${pageId}:${probeName}` ``，基线 JSON 顶层格式仍为 `{ version: 1, updatedAt, tolerancePx, entries: { ... } }`（entry 为 `{ probe, selector, pageId, pageIndex, locale, values }`）。**两者完全未变，现有 `version: 1` 基线文件无需重生成。**

| 规则名 | 默认 severity | `rules` 可否调 `warning`/`off` | 触发条件、`issue.selector` 与 `details` |
| --- | --- | --- | --- |
| `probe-selector-invalid` | `error` | **不可**（`bypassRules: true`） | 主选择器（`errorKind: 'selector-invalid'`）或 spacing 选择器（`errorKind: 'spacing-invalid'`）抛出 CSS `SyntaxError`（`querySelector` 抛异常）。普通比较与 `--update-baseline` 都会发出，update 拒绝写基线。`issue.selector` 为出错的选择器本身（主错为主 selector，spacing 错为出错 spacing selector）；`details` 为 `{ mainSelector, spacingSelector, probe, errorMessage, errorKind }`（`spacingSelector` 在主选择器出错时为 `null`，`spacing-invalid` 时为出错 spacing 选择器） |
| `probe-selector-not-found` | `error` | 可（建议保持 `error`） | 选择器语法合法但 canvas 不存在或主选择器未命中（`errorKind: 'selector-not-found'`）。`issue.selector` 为目标主选择器 `record.selector`；`details: { mainSelector, probe }` |
| `probe-spacing-selector-not-found` | `error` | 可（建议保持 `error`） | 主选择器命中，但 spacing 参照选择器语法合法未命中（`errorKind: 'spacing-not-found'`）。`issue.selector` 为缺失的 spacing 选择器（`missingSelector`）；`details: { mainSelector, spacingSelector, probe }`（`spacingSelector` 为首个缺失 spacing 选择器） |
| `probe-baseline-file-missing` | `error` | 可（不推荐） | 普通比较读取基线文件失败、JSON 解析失败或缺少 `version: 1`/`entries` 对象；不自动创建文件。注意此项**不是** `bypassRules`：若把 `rules['probe-baseline-file-missing']` 设为 `'off'` 且没有其他 error，报告可能判为 `ok: true`，生产回归不建议关闭 |
| `probe-baseline-missing-entry` | `error` | 可 | 普通比较中当前测量项 key 在基线 `entries` 中不存在（新增探针/页面/语言需显式 `--update-baseline` 写入） |
| `probe-selector-changed` | `error` | 可 | 普通比较中基线同 key 条目存在，但 `baseEntry.selector` 字符串与当前 `record.selector` 不一致。表示“换了选择器导致的位置差异”而非纯布局偏移：`mismatchCount + 1` 并**跳过该项字段级 `probe-baseline-mismatch` 数值 delta 报告**。`issue.selector` 为当前选择器，`details: { probe, key, baselineSelector, currentSelector, baseline, current }`。确认选择器变更符合预期后显式运行 `probes --update-baseline`（或 `visual --update-baseline`）更新基线；`--update-baseline` 模式本身不发此规则，直接写入新 selector |
| `probe-baseline-mismatch` | `error` | 可 | 选择器一致且基线条目存在时，参与比较的字段（当前与基线字段并集）数值差 `delta` 绝对值超过 `tolerancePx`（或一方非数值/缺失导致 `delta: null`）。`details: { probe, key, field, baseline, current, delta, tolerancePx }`，消息含 `baseline=... current=... delta=...` |

补充两条探针结果类规则：

- `probe-skipped-by-scope`（默认 `info`，可 `rules` 调）：普通比较时 `probeCount > 0` 且 `measured.length === 0` 且属于局部范围（传了 `--slides` 或 `--locales`，或目标页数少于 `slideCount`，即 `partialScope === true`）时不比较基线，记 `details.probes.skippedByScope: true`，默认 `info` 不影响通过。
- `probe-empty-measurement`（默认 `error`，**不可调**，`bypassRules`）：普通比较时 `probeCount > 0` 但在全量范围（非局部 `partialScope`）却 `measured.length === 0`，拒绝判为通过，退出码非 0。

### 执行、页级回写与 `--update-baseline` 写入门禁

- 独立命令 `slidecraft-qa probes`：内置临时 server + Edge（或显式 `--base-url`），按 `locales` × `slides` 测量，支持 `--update-baseline`、`--baseline-file`、`--tolerance`、`--settle-timeout`。CLI flag 白名单与 `visual` 不同（如不支持 `--typography`），跨命令参数返回 `2`。
- 挂在 `visual` 中：当 `config.probes` 非空且未传 `--no-probes` 时自动测量并在本轮统一做基线比较（或 `--update-baseline` 更新）；probe 问题记录的 `phase` 均为 `'probes'`，并携带当页 visual 截图路径（失败截图相对路径）。
- **visual 内 probes 页级回写**（`applyProbeIssuesToVisualPages`）：visual 把 `evaluateProbesAndBaseline` 调用前后新增的 issue 中，满足 `phase === 'probes'` 且带数值 `pageIndex`、非空 `pageId` 与 `locale` 的 `error`/`warning` 按 `${locale}|${pageIndex}|${pageId}` 分组，**回写到已有的 `phase: 'visual'` 页条目**：`issueCount += errors`、`warningCount = (warningCount ?? 0) + warnings`、`page.ok = (page.issueCount === 0)`（存在 probe error 时该 visual 页 `ok` 变为 `false`）。**不往 `pages` 新增 `phase: 'probes'` 行，也不改变 `summary.pagesChecked` 或 `summary.checksRun`**。没有页信息的文件级 probe issue（如 `probe-baseline-file-missing`、`probe-empty-measurement`、`probe-baseline-write-refused`）只影响 report 级 `ok` 和 `summary.errors`/`warnings`。
- **独立 `probes` 命令的 `pages` 汇总**：按实测记录的 `(locale, pageIndex, pageId)` 去重各生成一条 `phase: 'probes'` 页记录；统计该页相关 issue 时同时过滤 `i.phase === 'probes' && i.severity !== 'info' && i.pageId === record.pageId && i.pageIndex === record.pageIndex && i.locale === record.locale`（新增按 `pageIndex` 过滤防跨页串扰），`issueCount` 为其中 `error` 数、`warningCount` 为 `warning` 数、`ok: issueCount === 0`。
- **普通比较下 `rules` 的承诺保持不变**：`probe-baseline-mismatch` / `probe-selector-changed` / `probe-baseline-missing-entry` / `probe-selector-not-found` / `probe-spacing-selector-not-found` 等普通比较规则默认 `error`，仍可通过 `rules` 改成 `warning` 或 `'off'`（改为 `warning` 且无其他 error 时 `report.ok` 为 `true`）。但上表中 `bypassRules` 的 `probe-selector-invalid` 与配置/前置/门禁规则不受 `rules` 屏蔽。只有 `--update-baseline` 模式下的**基线写入门禁**看的是原始测量事实（`errorKind` 等）而非降级后的 issue 级别，见下。
- **只有显式 `--update-baseline` 才写基线文件**（原子写：先写同目录 `.文件名.pid.时间戳.tmp` 临时文件再 rename，finally 清理临时文件）。普通比较只读基线文件，绝不改写其内容或 mtime。
- **`--update-baseline` 写入门禁（`evaluateProbesAndBaseline` + `canWriteProbeBaseline`）**——保证不会写入空基线、不会被中断的部分测量全量覆写抹掉未测页、也不会在测量失败时把基线刷成坏数据：
  1. **先发测量错误 issue**：对 `measured` 逐条发 `probeMeasurementErrorIssue`（`probe-selector-invalid` 不可屏蔽；`probe-selector-not-found`/`probe-spacing-selector-not-found` 若被 `rules` 调成 `warning`/`off` 则按对应级别或不发）。注意 `--update-baseline` 不做基线 diff，不发 `probe-baseline-mismatch`/`probe-baseline-missing-entry`/`probe-selector-changed`。
  2. **原始测量门禁 `canWriteProbeBaseline`**（直接看 `measured` 与 `incomplete`/`signalAborted`，**不看 issue 是否被 `rules` 降级/off**）拒绝以下任一情况：
     - `signalAborted`（收到中断信号，`AbortSignal.aborted` 为真）；
     - `incomplete` 不完整测量（如调用方显式传 `incomplete: true`）；
     - `measured` 非数组或 `measured.length === 0`（空测量——对应 rule 名为 `probe-baseline-empty-measurement`）；
     - 任一 `record.errorKind` 非空（存在 `'selector-not-found'`/`'spacing-not-found'`/`'selector-invalid'`/`'spacing-invalid'` 测量失败，**哪怕对应 issue 被 `rules` 降级为 `warning` 或 `off`**——对应 rule 名为 `probe-baseline-write-refused`）。
     拒绝时发出 `probe-baseline-empty-measurement`（`measured.length === 0` 时）或 `probe-baseline-write-refused`（其余门禁拒绝时），均为 `bypassRules` `error`（不可被 `rules` 屏蔽），`file` 指向基线路径，写 `details.probes = { baselineFile, updateBaseline: true, baselineUpdated: false, abortedDueToMeasurementError: true, reason }`，返回 `baselineUpdated: false`，**不写目标基线文件**。
  3. **已有 probes error issue 二次兜底**：若 `reporter.issues` 中已存在 `phase === 'probes'` 且 `severity === 'error'` 的 issue，同样拒绝写入（`details.probes.baselineUpdated: false`、`abortedDueToMeasurementError: true`，已有 error issue 保证 `report.ok: false`）。
  4. **部分范围合并**：`partialScope` 为 true（传了 `--slides` 或 `--locales`，或目标页数少于总页数）且基线文件已存在可读时，用 `mergePartialBaselineEntries` 保留“不在本次目标 `targetLocales` 或不在本次 `targetSlideNumbers` 内”的旧条目、覆盖本次范围的新条目；若旧文件损坏/不可读（catch 分支），用本次新测量值全量重写。
  5. **rename 前中断复核**：写临时文件前若 `options.signal?.aborted` 报 `probe-baseline-write-refused` 拒写；`writeBaselineFileAtomic` 在写临时文件后、原子 `rename` 前再次检查 `signal?.aborted`，一旦中断取消 rename 并清理临时文件，发 `probe-baseline-write-refused`（`bypassRules` `error`）且 `details.probes.baselineUpdated: false`。所有拒绝路径均使 `report.ok: false`、返回非 0 退出码（信号中断为 `130`/`143`，其余为 `1`）。
  6. **成功写入**：写 `{ version: 1, updatedAt, tolerancePx, entries: mergedEntries }`（`mergedEntries` 只含 `probe/pageId/pageIndex/locale/selector/values` 等基线字段），`details.probes` 记 `{ baselineFile, updateBaseline: true, baselineUpdated: true, entryCount, measuredCount, probeCount }` 并发 info `probe-baseline-updated`（可 `rules` 调，不影响成功）。
- **命令层在测量不完整或中断时的前置跳过**（在进入上述 `evaluateProbesAndBaseline` 之前就拦住）：
  - `visual` 主 pass 只要 `measurementIncomplete`（含部分页导航/切语言失败或信号中断导致的不完整）且 `probesEnabled`，就不调用基线比较/写入，写 `details.probes = { baselineFile, updateBaseline, baselineUpdated: false, skipped: true, skippedReason: 'incomplete-measurement' }`；非信号中断时再发 info 级 `probe-evaluation-skipped`（普通规则可调）。剩余页与后续 locale 以及 RM pass（非信号中断时）照常继续；由于 `navigation-failed`/`locale-switch-failed` 等 `bypassRules` error 已发出，`report.ok` 仍为 `false`。
  - 独立 `probes` 在 `!session.signal.aborted && !measurementIncomplete` 时做全量 `probe-pages-unmatched` 检查；`measurementIncomplete` 时在非信号中断下写同样的 `details.probes.skipped` 并补发 `probe-evaluation-skipped`，跳过基线评估；若 `signal.aborted` 则直接跳过基线评估（`report.ok` 由中断标记保证为 `false`，退出码 `130`/`143`）。

## 内容与页序保真快照 `snapshot` / `verify-snapshot`

用于「只改样式、不改文案和页序」等任务的前后保真验证。不使用 `cp -r` 整目录备份、不使用 `mtime` 判断修改、也不用正则抽取 Vue 文本冒充内容对比。

- 内容加载方式：复用 `content` 的 Vite SSR 加载机制（`createContentCheckServer(cwd)`：`configFile: false`、`attachmentLimits()` + `vue()`、`resolve.dedupe: ['vue']`，随后 `listen` 系统分配空闲端口，`ssrLoadModule`）。server 登记到统一 `runSession` 生命周期：正常/异常/`finally`/`SIGINT`/`SIGTERM` 均幂等关闭。加载后先运行 `validateDeckDefinition`，结构不合法直接抛错记 `qa-exception`（`bypassRules` `error`，不可被 `rules` 关闭）非零且不写快照。
- 快照内容（`version: 1` JSON，`DeckSnapshotFile`）：
  - `slideIds`：运行时解析后的页面 `id` 顺序数组；
  - `content`：按 `<slideId>` 键保存每页**各语言完整 `content` 纯数据**（深拷贝为纯 JSON，无函数/组件实例）；
  - `messages`：课件级 `messages` 完整对象；
  - `components`：按 `<slideId>` 记录稳定组件引用标识——优先取 SFC 编译产物的 `__file` 转为相对 `cwd` 的 POSIX 路径（如 `src/deck/slides/cover/Slide.vue`），无 `__file` 时回退 `name:<组件名>`（再退匿名标识），不做脆弱哈希猜测；
  - `deck`：`{ id, theme?, defaultLocale, locales? }`；以及 `entry`（相对路径）、`createdAt` 与写入时记录的 `allowChanges`。
- 文件与参数：
  - 快照路径取 `--file` → `config.snapshot.file` → 默认 `qa-snapshot.json`（相对 `cwd` 解析，建议放可提交位置）。
  - 入口取 `--entry`（CLI 只允许一个，多个返回 `2`）→ `config.snapshot.entry` → 默认入口解析（仅当默认入口唯一，如外部课件 `src/deck/index.ts`；仓库根同时匹配 demo+blueprint 两个默认入口时无法唯一确定，报 `snapshot-entry-ambiguous`）。
  - `snapshot` 本身就是写快照命令（覆盖写目标文件），同时支持显式 `--update` 标记（`--update` 传给其他命令会被 CLI 拒绝返回 `2`）；`verify-snapshot` 只读快照与源码、只写 `.slidecraft-qa/report.json` 报告，**绝不写快照文件**（测试断言快照 mtime 与字节不变）。`verify-snapshot` 传 `--update` 或 `--update-baseline` 被 CLI 拒绝返回退出码 `2`。
  - **入口与快照文件前置错误均不可被 `rules` 屏蔽**（`bypassRules` `error`）：
    - `snapshot-entry-ambiguous`：无法唯一确定课件入口（`snapshot` 与 `verify-snapshot` 都可能发），非零退出不写快照。
    - `snapshot-file-missing`：`verify-snapshot` 快照文件不存在（不创建文件），非零退出。
    - `snapshot-file-invalid`：`verify-snapshot` 快照 JSON 解析失败或缺少 `version: 1`/`slideIds` 数组/`content` 对象，非零退出。
- `allowChanges` 匹配器（`matchesAllowPath`）：
  - 路径按 `.` 分段：`content.<slideId>.<locale>.<字段>[.<子键或数组下标>]`（如 `content.cover.zh-CN.bullets.0`），另有 `slideIds`、`components.<slideId>`、`messages.<...>`、`deck.<...>`。
  - 模式也按 `.` 分段：`*` 匹配恰好一段，`**` 匹配零或多段，其余 token 精确匹配段名。只要模式匹配字段路径本身**或它的任意前缀段**即视为命中（例如 `content.*.*.bullets` 命中 `content.cover.zh-CN.bullets.0`，`messages.title` 前缀匹配 `messages.title` 本身）。常用写法：`content.*.*.subtitle`、`content.cover.**`、`messages.zh-CN.title`、`components.cover`；页序本身默认严格保护，除非显式写 `slideIds`（或在 pattern 中写 `**`）才会被允许。
  - 生效的 `allowChanges`：`snapshot` 写入时为「`config.snapshot.allowChanges` ∪ CLI `--allow`（可重复或逗号分隔）」并存入快照；`verify-snapshot` 比较时取「快照内 `allowChanges` ∪ verify 时 `config.snapshot.allowChanges` ∪ verify CLI `--allow`」的并集。
- 对比规则与报告（`phase: 'snapshot'`）：
  - 页序数组 `slideIds` 不一致 → `snapshot-slide-order-changed`（单独报告一次，不按页序错位连坐刷出大量假 `content` 差异，因为 `content`/`components` 按 `slideId` 对齐比较）。
  - 组件标识差异 → `snapshot-component-changed`；`messages` 差异 → `snapshot-messages-changed`；`deck` 元数据差异 → `snapshot-meta-changed`；其余 `content` 差异 → `snapshot-content-changed`（未覆盖时默认 `error` → 非零退出）。**这 5 个 diff 比较规则名均可被 `rules` 覆盖**（如改为 `'warning'` 或 `'off'`），但不要与上面不可屏蔽的 `snapshot-file-missing` 等前置规则混淆。
  - 每条差异带 `path`、消息中的前后摘要以及 `details: { diffKind: 'changed'|'added'|'removed'|'order', before, after }`，相关字段问题附带 `slideId`/`pageId`。
  - 被 `allowChanges` 命中的差异不报错，写为 `severity: 'info'` 的 `snapshot-allowed-change`（含命中的 `allowRule`），并在报告 `details.snapshot` 汇总 `totalDiffs`、`allowedDiffs`、`disallowedDiffs`、`written: false`。
