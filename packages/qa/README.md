# @slidecraft/qa

SlideCraft 的官方 Node.js 侧质量检查包（**绝不进入浏览器运行时或离线 `dist/index.html`**）。通过 `playwright-core` 驱动本机 Microsoft Edge，在进程内通过 Vite Node API 创建临时开发服务器或断网打开 `file://` 单文件构建产物执行检查。

## 安装、依赖与 bin

- 包入口：`@slidecraft/qa`（源码 `.ts` 导出，要求 **Node.js 22.18+**，无需预编译 `dist`，通过 `file:` 符号链接安装后可直接运行）。
- CLI bin：`slidecraft-qa`（`./bin/slidecraft-qa.mjs`，npm 安装后自动生成 POSIX shim 与 Windows `.cmd`/`.ps1` shim）。
- 运行时硬依赖（声明在本包自身 `dependencies`）：
  - `playwright-core`（不使用完整 `playwright` 包，不下载 Chromium，驱动本机 Edge）；
  - `sharp`（用于 `sheets` 纯 Node 拼图，自带 libvips 预编译二进制，不需要 Python/Pillow，也不使用外部 `.qa/node_modules` 绝对路径 `createRequire`）。
- `vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue` 作为 optional `peerDependencies` 从消费课件项目依赖中解析。新增运行时代码全部位于 `src/`，`package.json` 的 `files` 覆盖 `bin`、`src`、`templates`、`README.md`。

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
  - 可选 **`typography`** pass（`phase: 'typography'`）：仅当 `config.typography.enabled === true`（或显式传 CLI `--typography`）时执行；默认主题与默认配置**绝不开启**，也不自动套用蓝图 profile。详见下方「字重与最小字号规则」。
  - 可选 **`probes` 基线比较**：当 `config.probes` 非空时随 `visual` 主巡检执行（`--no-probes` 可跳过），使用刚生成的截图作为失败截图路径；`visual --update-baseline` 显式更新基线。详见下方「自定义探针与测量基线」。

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

## P1 功能详细契约

### 缩略拼图 `sheets`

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

### 可配置字重与最小字号 `typography`（含蓝图可选 profile）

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

- 对应 `docs/engineering-blueprint.md` §2.3 规范：`allowedFontWeights: [400, 600, 700, 800]`、`minFontSize: 20`、`severity: 'error'`。
- 语义例外（`exceptions`）覆盖规范允许的 18px 标签/页脚/编号位置：`.slide__eyebrow`、`.slide__duration`、`.slide__footer`、`.title-layout__eyebrow`、`.tag-list`、`.callout strong`、`.metric__label`、`.process-layout__number`、`.bp-number`、`.code-block__caption`、图表 `figcaption`（`.architecture-diagram` / `.sequence-diagram` / `.cycle-diagram__figure`）、`.sequence-diagram__message-label`、通用语义标记 `[data-font-size-exception]`，以及组件内置 SVG 次级图形说明 `.architecture-diagram__node-description`。
- **关于 `.architecture-diagram__node-description` 的如实说明**：实测发现 `ArchitectureDiagram` 组件内部 SVG 节点次级描述固定为 `14px / 400`（组件内部固定图形排版，非普通正文或 HTML 标签；设为 18px 会撑破节点框）。profile 未篡改文档 20px 正文标准，也未把它当正文放行，而是把这一个具体组件内部 SVG 次级说明类名显式列入语义例外；其余任何非例外元素 `< 20px`（包括放入例外元素内部的更小字号若配置了 `exceptionMinFontSize`）与任何白名单外字重仍按 `error` 报错。蓝图课件的自定义编号标签（如 `outline-index`、`arch-notes__index`）通过添加语义属性 `data-font-size-exception` 纳入 18px 标签例外，而不是写业务 class 通配。
- 蓝图示例 `decks/blueprint` 实测：三语言 `zh-CN`/`ja`/`en` × 9 页共 27 个页面语言组合，启用该 profile 的 `visual` 全部通过，typography 0 error / 0 warning（`errors=0 warnings=0`）。默认主题与未声明 preset 的课件完全不加载此 profile。

### 自定义选择器探针与测量基线 `probes`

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

### 内容与页序保真快照 `snapshot` / `verify-snapshot`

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

## AI 走查与样式保真推荐闭环

1. **视觉/样式修改日常走查**：运行 `check:visual`。失败项优先按 `report.json` 的 `screenshot` 打开对应单页 1920×1080 PNG 定位细节；需要整体把握版式一致性时运行 `slidecraft-qa sheets` 生成按语言分组的六宫格，用 `ReadMediaFile` 等看图工具查看拼图和标签，再按 `sheets.json` 回查有疑点的单页。`sheets` 不进 `check:visual` 默认步骤。
2. **只改样式、不改文案/页序的任务**：修改前在干净状态确认基线快照（或先用 `slidecraft-qa snapshot --entry src/deck/index.ts` 建立本次任务的基线快照并妥善保存路径）；修改后跑 `slidecraft-qa verify-snapshot`。确有个别计划内字段允许改时用 `--allow` 或 `snapshot.allowChanges` 精确限定 dot-path，不要图省事写 `**`。
3. **布局稳定性回归**：在 `probes` 中声明需要锁定的标题/内容块位置与间距，首次确认设计正确后运行一次 `--update-baseline` 并把 `qa-baseline.json` 提交版本管理；之后 `check:visual`（或 `probes`）自动做容差比较。布局调整属预期时先看截图确认再更新基线。
4. **上游升级**：按 `packages/core/MIGRATION.md` 执行安装刷新、`typecheck`、`check:content`、`build`、`check:visual`、`check:smoke`、`check:offline`，不承诺零代码改动升级。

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
- `fixtures/zh-only`：`locales: ['zh-CN']`、3 页，含本地 SVG、`ImageFigure`、`?attachment` 附件与 `EdgeProbe.vue` 的 `?case=...` 负向探针：`overflow`、`infinite-animation`、`reduced-motion-hidden`、`fake-overview`、`leftover-language-option`、`remote-image`、`runtime-error`、`broken-smoke`、`broken-language-menu`，以及阶段 5 新增的 `typography-bad`（禁用字重 500、13px/12px 小字号、嵌套重复、exception 标签与 `display:none` 对照）、`probe-baseline` / `probe-shift`（含 `.edge-probe-anchor`、`.edge-probe-box` 及 12px→37px margin-top 布局变化）、`broken-image-preview`（拦截预览按钮点击使预览打不开）、`broken-touch-swipe`（捕获阶段拦截 touchstart/touchend 使滑动不翻页）。
- `fixtures/partial-en`：`locales: ['zh-CN', 'en']`，英文缺 `bullets`/`subtitle`/`notes` 等可选字段，验证回退到 `defaultLocale` 且不误报键集合不一致。
- `templates/AGENTS.md`：可复制到新独立课件根目录的 AI 协作规则模板（覆盖方案 §12 全部 11 条与推荐自验证顺序）。
- 测试：`npm test`（`node --test --test-concurrency=1 tests/*.test.mjs`）覆盖方案 §15 用例 1–16、§9.5 进程/端口测试、干净临时目录 `npm install` 外部 `file:` 安装（含 `sheets` 与 `snapshot`/`verify-snapshot` 外部实测），以及阶段 5 新增的 `sheets.test.mjs`（已知尺寸/颜色 PNG 拼图网格尺寸与清单断言）、`typography-probes.test.mjs`（蓝图 profile 27 组合实测、字重/字号负向真实非零与容差基线全流程）、`snapshot.test.mjs`（匹配器单测、快照/保真正负向与 mtime 不变断言、`external-blueprint` 与原 blueprint 三语言内容一致性）、`smoke-media-touch.test.mjs`（图片预览有/无图与焦点/Escape/按钮路径、CDP 触屏滑动与两个负向拦截探针真实非零退出）。
