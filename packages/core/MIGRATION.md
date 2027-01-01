# `@slidecraft/core` 版本升级与迁移说明

本文件记录 `@slidecraft/core` 公共 API 的升级策略与破坏性变更迁移说明，供通过 `file:`、Git 标签或私有 registry 消费框架的独立课件升级时查阅。

## 版本与兼容性约定

- 遵循语义化版本（SemVer）意识管理公共 API：
  - **PATCH（如 0.1.0 → 0.1.1）**：向后兼容的缺陷修复、样式微调、文档与类型内部修正；不应删除或改名已有公共导出、Props、Slots 或 `theme` / `density` 取值。
  - **MINOR（如 0.1.0 → 0.2.0）**：向后兼容的新增组件、可选 Props/Slots 或新导出；新增可选字段默认值不得改变已有课件默认渲染语义。`0.x` 阶段的小版本如确需调整行为，必须在本文件提前列出影响面。
  - **MAJOR（如 1.0.0 → 2.0.0，或 0.x 期间的显著破坏性调整）**：删除/改名公共导出、收紧 Props 类型、改变 `DeckDefinition`/`SlideDefinition` 结构、调整默认主题视觉契约等。
- **不承诺“升级后课件代码完全不用改”**。破坏性变更会优先保留兼容层或给出迁移路径；不能兼容时，在本文件“按版本迁移记录”一节按版本号倒序列出：变更点、受影响 API/组件、报错表现、最小迁移示例与验证要求。
- 框架通过 `@slidecraft/core` 公共入口导出类型，自 `0.2.0` 起以预构建 `dist`（ESM + `.d.ts` + CSS）分发（`0.1.x` 曾为 TypeScript/Vue 源码导出）；升级后 `npm run typecheck` 是发现 Props/类型不兼容的第一道关口，随后必须运行 `check:content`、`build`、`check:visual`、`check:offline` 与 `check:smoke`。
- `@slidecraft/core` 与 `@slidecraft/qa` 采用**联动 bump**：同步升级两包版本，`@slidecraft/qa` 的 `peerDependencies["@slidecraft/core"]` 使用 `^<当前 minor>`（如 `^0.2.0`）。维护者在发布合入后单独执行 `git tag vX.Y.Z`（如 `v0.2.0`）并推送 tag；本仓库不在普通 PR 实施过程中打 tag。首次提交 `.gitattributes` 时，行尾归一单独执行 `git add --renormalize .` 形成独立格式化提交。

## 标准升级流程（`file:` 本地依赖）

1. 阅读本文件的迁移记录与 [`README.md`](README.md) 的 exports/公共导出契约。
2. 若升级来自本地源码路径或版本号变更，在外部课件目录执行 `npm install`（刷新 `package-lock.json` 与 `file:` 链接），确认 `package.json` 中 `"@slidecraft/core"` / `"@slidecraft/qa"` 指向预期位置。
3. 依次运行：
   ```bash
   npm run typecheck
   npm run check:content
   npm run build
   npm run check:visual
   npm run check:smoke
   npm run check:offline
   ```
4. 若视觉或测量基线（`probes`）因上游样式修复发生预期变化，**先打开截图确认新视觉正确**，再显式运行 `npx slidecraft-qa probes --update-baseline` 更新基线；不要在不看图的情况下机械刷新基线。
5. 检查 `git diff`，确认变更只落在 `package.json`、锁文件、按迁移说明调整的课件代码以及确认过的基线/快照文件。

## 按版本迁移记录

### `0.2.0`（2027-01-01）：源码分发切换为预构建 `dist` 与 QA 预编译

从 `0.1.0` 升级到 `0.2.0` 的必做/建议迁移步骤：

1. **同步安装两包 `0.2.0`**：将 `@slidecraft/core` 与 `@slidecraft/qa` 同时升级到 `0.2.0`（QA 的 peer 范围为 `^0.2.0`）。tarball / registry 安装得到的是 `node_modules/@slidecraft/*/dist/` 真实目录；本地 `file:` 安装仍是符号链接（realpath 回上游目录，但入口已指向预构建 `dist`）。
2. **简化消费方 `tsconfig.json`**：外部消费工程可**删除** `"allowImportingTsExtensions": true`（不再需要它；普通 `tsc` 非 `noEmit` 编译引用 core 类型也不会遇到 TS5097）。消费方自身的 `noEmit` 按自己的构建习惯保留即可。仓库内两个外部示例已移除 `allowImportingTsExtensions`。
3. **确认消费方直接安装的依赖**：消费工程仍需显式安装 `vue`（`^3.5.13`）、`@lucide/vue`、`vite`（`^6.0.5`）、`@vitejs/plugin-vue`、`vite-plugin-singlefile`（离线单文件构建时）；`@lucide/vue` 虽在 core `dependencies` 会自动安装，外部 `file:` 工程若自己在页面直接 import 图标也建议显式声明。使用 `@slidecraft/qa` 时建议在 devDependencies 显式安装 `vite`、`@vitejs/plugin-vue`、`@vue/compiler-sfc`、`@vue/server-renderer`、`typescript`、`vue-tsc`（QA 的 optional peer 解析优先面向消费工程，缺失时报 `qa-peer-missing`）。`engines.node` 仍为 `>=22.18`。
4. **Vite 与样式**：浏览器代码继续只从 `@slidecraft/core` 与公开样式子路径导入，构建辅助继续从 `@slidecraft/core/vite` 导入（已是 `dist/vite.js` + `dist/vite.d.ts`）。`createSlideCraftApp()` 的入口会自动副作用加载汇总了全局样式、蓝图主题与组件 scoped 样式的 CSS；`./styles/global.css` 与 `./styles/engineering-blueprint.css` 子路径名不变。消费方 Vite 构建仍需 `@vitejs/plugin-vue`（编译课件自己的 `.vue` SFC），离线交付继续配合 `vite-plugin-singlefile` 与 `cssCodeSplit: false`。
5. **`file:` 过渡期与 tarball 的差异**：`file:` 软链 realpath 仍指回上游 `packages/core`，`resolve.dedupe: ['vue']` 仍必要；且在上游修改 `packages/core/src` 或 `packages/qa/src` 后，必须先跑上游 `npm run build:packages`（根脚本已带基于内容 hash 的自动新鲜度检查 `pre*` 钩子，显式强制构建用 `npm run build:packages`），否则 `file:` 消费方加载的还是旧 `dist`。tarball 安装为真实目录，不再 realpath 回上游根。
6. **QA 行为收紧同步**：本版本同时包含下表 PR 1–PR 4 的 QA/组件契约变更（报告 `runId`/`coverage`/`patrol-incomplete`、exit 1/2 覆盖旧报告、`slide-self-reference` 与 SSR 烟测、`preset: 'strict'` 与 schema 收紧、`expectedSlides`/`expectedDeckId`/`requireNotes`、组件几何/`CodeDiff`/typography 自洽、i18n/`tone`/图形标记规则）。升级后先跑 `check:content` 与 `typecheck`，再跑 `check:visual` 并实看截图；`probes` 基线仅在确认视觉正确后显式 `--update-baseline`，`verify-snapshot` 绝不写快照。

---

以下为 `0.2.0` 中包含的 PR 4 组件契约与几何变更明细：

| 范围 | 变化 | 是否 breaking / 迁移建议 |
| --- | --- | --- |
| `CodeDiff` `lines` | TS 类型由 `DiffLine[]` 放宽为 `string \| DiffLine[]`；字符串按 CRLF→LF 拆行（`''` → `[]`），数组内字符串项容错转 `{ content }`；非法类型/元素抛带 `[SlideCraft]` 的 `TypeError` | **类型向后兼容**（扩大输入范围）。原先用 `as any` 传字符串已能工作的代码不变；传错非字符串/非数组的报错文案由 `props.lines.map is not a function` 变为明确 `TypeError`，如有测试断言旧报错文案请更新。字符串行默认 `context`，需要增删色请传结构化数组。默认代码字号 18→22px、caption 16→18px、versions 13→16px（`strong` 显式 700），自定义行数排版请复跑 `visual`。 |
| `SequenceDiagram` | 新增纯模块 `sequenceLayout.ts` 统一坐标与总高；`messageGap < 56` 收敛 56；自调用槽位 `max(effectiveGap, 72)`；总高改为 `164 + Σ 有效消息 slot`；非法 `from`/`to` 消息仍过滤但新增 `data-sequence-dropped-messages` 与 QA `diagram-invalid-reference`（默认 `error`）；参与者标题 19→22px、副标题 13→14px | **对合法默认页（gap=76、消息全合法）坐标与总高不变**（`y = 128 + index*76`，`height = 164 + n*76`）。含非法引用消息或过小 `messageGap` 的旧页总高/间距会收紧且 QA 默认报错——这是修复“假留白/叠字”的有意行为变更；修复 `from`/`to` 匹配参与者 `id`，或临时用 `rules` 调整规则严重度。 |
| `ArchitectureDiagram` | 新增 `wrap?: boolean`（默认 `true`），`title`/`description` 按 `node.width` 最多折 2 行，超出加 `…` 并输出 `data-node-text-truncated`；默认高度 112/86 不变；SVG 文字 `letter-spacing: 0` | **默认行为微调**：单行放得下的标题/说明位置不变；超长文字由“单行溢出节点”变为“折 2 行/省略号”。若必须保留旧单行渲染，显式传 `:wrap="false"`。多行文字块在默认 112/86 内放不下时 DEV 建议调大 `node.height` 或 `node.width`。 |
| `CycleDiagram` | `>5` 增加生产可见的本地化截断提示条（新字典键 `app.cycleDiagram.truncated`，zh/ja/en 已齐）及根节点 `data-cycle-truncated` / `data-item-count`；`<3` 增加 `data-cycle-degraded="linear"`；QA 新增 `diagram-items-limit`（静态字面量）、`diagram-items-truncated`（visual/offline DOM） | 原 `>5` 也会截断但只在 DEV 警告；现在生产可见提示且 QA 默认报 `error`（普通规则，非 `bypassRules`）。迁移方式是将步骤拆页或减到 ≤5 步。内置字典经 `WidenStrings` 类型化，外部无需补翻译，若自定义覆盖 `app.cycleDiagram` 命名空间请带上 `ariaLabel` 与 `truncated`。 |
| `Card` / `Callout` `tone` | 改用带 `PropType` 的 runtime props 并加 `validator`；TS prop 类型、`withDefaults` 默认行为不变 | **非 breaking**。合法值不变；非法运行时值在 DEV 触发 Vue prop 校验警告。QA `content` 新增普通规则 `invalid-tone`（默认 `error`，可 `rules` 降级），静态字面量误写（如 `'blue'`/`'green'`）会在 `check:content` 提前失败。 |
| 组件字号与字重收敛 | `TerminalBlock`/`ConfigBlock`/`RequestResponse`/`AttachmentDownload`/`ImageFigure`/`Timeline`/`StepReveal`/`ExampleFlow`/`TypewriterText` 的代码/正文调至 ≥20px、元信息调至 16–18px；非白名单字重 650/740/750/760 收敛到 600/700；SVG 几何标签保持 14–18px 并补入蓝图 `typography` 预设例外（37 项） | 代码/正文变清晰同时部分面板更占垂直空间（已同步收紧代码周边列表间距），升级后跑 `check:visual` 并实看截图。蓝图预设下官方组件不再需要为它们手写 `data-font-size-exception`；`exceptionMinFontSize` 会作用于全部例外且只豁免字号不豁免字重。`density` 自动缩字号语义**未改变**（仍不做自动缩放）。 |
| 新增 QA 规则（均普通规则、非 `bypassRules`、默认 `error`） | `invalid-tone`、`diagram-items-limit`（`content`）；`diagram-items-truncated`、`diagram-invalid-reference`（`visual` 与 `offline`） | 全部已登记 `KNOWN_RULE_NAMES`，可在 `rules` 中设为 `'error'/'warning'/'info'/'off'`；不在 `strictRules` 中（默认已是 `error`）。 |

以下为 `0.2.0` 内 PR 6（W7 / W4.3 / W8）新增的向后兼容增量与视觉注意点：

| 范围 | 变化 | 迁移建议与影响 |
| --- | --- | --- |
| 新增 QA 规则 `text-clipped`、`svg-text-overlap` | 均在 `visual` 主 pass 执行，默认 `warning`（普通规则、非 `bypassRules`），已登记 `KNOWN_RULE_NAMES`，并加入 `strictRules`（`preset: 'strict'` 下升为 `'error'`，优先级仍为 `rules` 单项 > `strict` > 子配置 > 默认） | 默认只增加 warning 报告，不单独翻转 `report.ok`；开 `preset: 'strict'` 的工程若此前有容器裁切或 SVG 标签互撞会从 PASS 变为退出码 `1`，请先实看对应截图修复或临时用 `rules` 单项调整。豁免沿用 `domOverflow.excludeSelectors`/`excludeSlides`、`data-qa-allow-overflow`、`data-qa-ignore`、`aria-hidden` 与隐藏可见性过滤（画布根与 `.slide`/`data-slide-id` 根不在 `text-clipped` 内）。 |
| `interactionStates` 交互态巡检 | `QaConfig.interactionStates?: boolean` 与 CLI `visual --interaction-states` / `--no-interaction-states`（CLI > config，默认 `false`，只对 `visual` 有效） | 默认 `false` 完全不改默认 `visual` 时长、报告 `details`、截图目录或 issue 行为。开启后在每页主 pass 完成且正常后逐 tablist 点击未激活 tab 并跑到 `StepReveal` 完成态（上限 50 步），用原规则名（`slide-overflow`/`dom-overflow`/typography）报问题并附 `details.state`（`tab:<标签>` 或 `step-reveal:complete`），截图写 `screenshots/interaction/`；不调 `addPage`，`summary.pagesChecked` 与 `coverage.testedByLocale` 不变。图片预览打开态未纳入自动点击，仍需人工抽查。 |
| CJK 防孤行 `text-wrap` | `global.css` 与 `engineering-blueprint.css` 给标题类加 `text-wrap: balance`、正文/卡片正文/列表项/Callout 正文等加 `text-wrap: pretty`；未改 `word-break` | 纯折行视觉微调，长标题/正文换行位置可能更均衡。升级后按纪律跑 `check:visual`（含 RM）并实看代表页截图；若 `probes` 位置基线出现合理偏移，实看 PNG 确认后再显式 `--update-baseline`。 |
| `TabPanel` 受控 props | 新增可选 `activeId?: string`（`v-model:active-id`）与 `tabGroupKey?: string`（默认 `''`），新增 emit `'update:activeId'` | 向后兼容：未传 `activeId` 行为与之前完全一致；无效 `activeId` 忽略保留当前项。需要父级受控或双屏精确分组时可显式传 `activeId`/`tabGroupKey`。 |
| `StepReveal` / `ImageFigure` store 接线 | `StepReveal` 补齐受控 `activeStep` 跟随 store 同步（RM 下仍全展开）；`ImageFigure` 接入按 `previewSeq` 驱动的预览指令 | 孤立组件/SSR 无 provider 时回退纯本地行为，无需修改现有页面。若自定义封装组件在 `DeckSlide` 外且想同步，需自行保证键一致或不依赖框架 store。 |
| 演讲者协议扩展 | `state` 增加可选 `steps`、`activeTabs`、`preview`、`previewSeq`；同步方向仍为 presenter → audience | 向后兼容旧发送方（只发 `slideIndex`/`locale` 也能同步页码与语言）；hash 仍为 `#/n`。观众本地 Esc 关闭预览仅本端生效，下次 presenter `previewSeq` 变更再同步；观众本地点击 tab 在 presenter 未改该项时不会被心跳冲掉。 |

### 0.1.x 源码演进明细（现已随 `0.2.0` 预构建包分发）

以下为 `0.1.0` 基线之后在源码主线上积累的向后兼容增量与行为修正（当时版本号仍为 `0.1.0` 源码分发，现已一并纳入 `0.2.0` 预构建版本）。多数改动对正确使用的课件透明，但以下几处依赖旧内部行为的地方需要升级时确认：

**公共导出增量与路径收敛（无删除根导出）**

- 新增公开导出：函数 `registerMessages`、类型 `MessageTree`、`StepItem`、`SemanticTone`。根入口导出符号集合未删（只去掉了一行重复的 `LanguagePicker` 显式导出，`export * from './components'` 仍导出它，`LanguagePicker` 导入不受影响）。组件相关导出类型仍是数据项、事件载荷和字段联合类型，没有 `XxxProps` 接口。
- 深引路径 `src/core/define` 不再额外 re-export `DeckMessages`、`Locale`、`LocaleMessages`、`SlideContent` 这 4 个类型：若外部曾从 `@slidecraft/core/src/core/define`（或相对深路径）导入它们，请改为 `import type { ... } from '@slidecraft/core'`；公共入口这 4 个类型一直正常导出。
- `Locale` 定义移至 `src/core/locales.ts`（`locales = ['zh-CN', 'ja', 'en'] as const` 推导），`src/core/types.ts` 与 `src/i18n/index.ts` 转发导出，从 `@slidecraft/core` 导入 `Locale` 不变。`LocaleMessages<T>` 仍为 `Partial<Record<Locale, T>>`。
- core 初始 i18n 消息树不再内置 `showcase` 命名空间（原 `src/i18n/showcase.ts` 已删除，迁移至仓库 `app/src/showcase/messages.ts`）。core 公共 `t('app.*')` 不受影响；若外部代码曾依赖内置 `t('showcase.*')` 读取展示站文案，需自行导入或提供字典并调用 `registerMessages('showcase', messages)`。

**i18n 行为修正**

- **`t` 只接受字符串候选**：`useI18n().t` 在 `[当前 locale, 'zh-CN']` 中找第一个字符串值，全缺返回 `path`（无 `console.warn`）；`useSlideI18n().t` 在 `[当前 locale, defaultLocale]` 中找第一个字符串，全缺返回 `path` 并输出 `[SlideCraft]` DEV 警告（实例内按 `locale:path` 去重）。修复了当前语言字段是数字/对象等非字符串时 `??` 不触发回退的问题。各家族最终缺失返回值保持不变：`useI18n().t` / `useSlideI18n().t` 返回 `path`，`useDeckContent` 的 `deckT`/`slideText` 返回 `''`（空字符串，不返回 key path）。`tm<T>` 仍为 nullish（`??`）回退、不插值、返回类型 `T`；**行为增量**：`useSlideI18n().tm(path)` 在当前 locale 与 `defaultLocale` 均解析为 `null`/`undefined` 时，DEV 下新增输出带 `[SlideCraft]` 前缀与 `（tm）` 标识的 `console.warn`（同一 composable 实例内按 `tm:<locale>:<path>` 去重，QA 开发态会归入 `slidecraft-warning`，strict 预设下会升级为 error）；解析到非 null 值时不告警。若业务代码用 `tm` 探测可选字段并依赖“绝不打警告”，改为先确保默认语言有字段或按 QA 警告排查。
- **`registerDeckMessages` 不再预填 `defaultLocale`**：旧版会把 `defaultLocale` 内容拷进缺失语言的 `decks.<deck.id>`；现在只写入各语言实际提供的课件 `messages` 与页面 `content`，并整体替换 `decks.<deck.id>`（该语言两者皆无时删除旧条目，不残留旧字段）。运行时缺字段由 `useSlideI18n` / `useDeckContent` 沿路径回退到课件 `defaultLocale`。若外部直接读 `readMessage('decks.<id>...', lang)` 期待预填好的 `defaultLocale` 字段，改为通过 `t`/`deckT` 或自行回退。
- **`getDeckLocales` 保证非空返回**：对省略 `locales` 或显式传 `locales: []` 空数组均返回 `[defaultLocale]`。注意 `locales: []` 在 QA `content-check` 中仍不合法（报 `invalid-locales` / `locales-missing-default`）。
- **locale 持久化 watcher 惰性启动**：模块 import 时不再立即写 `localStorage` 或改 `<html lang>`；改为首次调用 `useI18n()` 时幂等启动（detached `effectScope(true)` + 立即同步一次），脱离单个组件生命周期。存储键 `slidecraft-locale` 不变；SSR 无 `window`/`document` 时不启动。
- 新公开 API `registerMessages(namespace, namespaceMessages)` 按语言整体写入/替换普通对象字典，未提供或值非普通对象时删除该语言同名 namespace；命名空间禁止空串、含 `.` 及 `app`/`decks`/`__proto__`/`constructor`/`prototype`（违反抛 `Error`）。

**稳定 DOM 契约增量**

- `.app-shell` 根节点新增 `:data-deck-id="deck.id"`（与既有 `data-locales`/`data-default-locale`/`data-slide-count` 并列），供 QA `expectedDeckId` 等外部真值校验读取；对样式与现有选择器无破坏性影响。

**组件 Props 与行为（向后兼容扩展）**

- 新增可选 Prop（默认值不变或回退字典）：
  - `TagList` 新增 `ariaLabel?: string`（默认 `''`，空时回退 `app.tagList.ariaLabel`：zh `标签`/ja `タグ`/en `Tags`），`items` 改可选 `string[]`（默认 `[]`）。
  - `ConfigBlock` 新增 `secretLabel?: string`（默认 `''`，空或显式 `''` 均回退字典 `app.configBlock.secretLabel`：zh/en `secret`、ja `シークレット`，替代原硬编码英文）。
  - `RequestResponse` 新增 `headersLabel?`、`bodyLabel?`（省略时取字典 `Headers`/`Body`，ja `ヘッダー`/`ボディ`）；`requestLabel`/`responseLabel` 省略时改为字典回退（zh/en `Request`/`Response`，ja `リクエスト`/`レスポンス`）。四个 label 均用 `??` 解析，显式传 `''` 得到空文本；根 `aria-label` 未传 `caption` 时为解析后 `` `${requestLabel} / ${responseLabel}` ``。
  - `ArchitectureDiagram`、`CycleDiagram`、`SequenceDiagram` 各新增 `ariaLabel?: string`（默认 `''`），SVG `role="img"` 的 `aria-label` 按 `ariaLabel || caption || t('app.<name>.ariaLabel')` 保证非空。
- **`items` 由 TS 必填改可选**：`TagList`、`FlowDiagram`、`Timeline` 的 `items` 类型从 `items: ...[]` 改为 `items?: ...[]`（默认 `() => []`，向后兼容）。`FlowDiagram`、`Timeline` 列表 key 改为 `` `${item.title}-${index}` ``，标题重复也能正常渲染。
- **类型别名收敛（值域与字段不变）**：`CycleStep`、`FlowItem`、`StepRevealStep`、`ProcessStep` 改为 `extends StepItem`（原接口名仍导出）；`Card.tone`、`SequenceParticipant.tone` 类型写为 `SemanticTone`，`Callout.tone` 为 `Exclude<SemanticTone, 'default'>`（不含 `'default'`，默认值不变）。注意 `activeStep` 同名不同义：`CycleDiagram`/`ProcessLayout` 是 1 起始高亮序号（`0` 不高亮），`StepReveal` 是已显现步骤数量。
- **`TypewriterText`**：`update:progress` 只是事件，不支持 `v-model:progress`（无 `progress` prop）。`tokens` 变化时 `autoPlay: true` 重置重播，`autoPlay: false` 保持全量静态显示（修复切语言后空白）；动态切 `autoPlay` 为 `false` 停止计时器并立即补满显示，切回 `true` 播放；`reset()` 仍回 0（`autoPlay: true` 时重播）。
- **`StepReveal`**：`restartOnEnter: true` 在 KeepAlive 重新激活时重置回挂载时初始 `activeStep`；`restartOnEnter: false` 保留内部当前步进进度，不再强行回退旧 `props.activeStep`（父级后续显式改 `activeStep` 仍由 watch 同步）；`reset()` 统一回到挂载时初始 `activeStep`。
- `SectionLayout` 的 `description` 补 `withDefaults` 运行时默认值 `''`（与文档一致）；`ExampleFlow` 的 `showArrows` 仍只在 `variant="unified"` 生效。

**运行时交互与演讲者会话行为修正**

- 快捷键：忽略带 `Ctrl`/`Meta`/`Alt` 修饰键的翻页快捷键；语言菜单（`LanguagePicker`）展开时方向键、Home/End、Enter/Space、Escape 等在菜单内消费，不穿透触发翻页。
- 触摸与导航：多指触摸、`touchcancel` 不再误触发滑动翻页；观众角色（`role === 'audience'`）下外部 `hashchange` 会被拉回当前页（`canSyncHash` 在观众角色返回 `false`）；空课件（`slides` 为空）、`NaN` 页码做了防御（`clampSlideIndex`、空标题不崩）。
- 演讲者会话（详见 [`docs/architecture.md` 的「演讲者模式与多屏同步」](../../docs/architecture.md#演讲者模式与多屏同步)）：
  - 会话 URL 参数改为在会话期间保留，仅主动退出时 `stripPresenterQueryParams` 清理（刷新页面不再意外丢会话参数）。
  - 不再在 `beforeunload` 发送 `exit`（组件卸载清理会话也不发 `exit`）；只有显式退出演讲者窗口/结束观众会话才通知对端 `exit`。
  - 改为心跳＋活性宽限检测：心跳间隔 1.5s（演讲者发）/2s（观众发），演讲者判观众掉线宽限 8s，观众判演讲者掉线宽限 9s，并在每次巡检中检查 `presenterWindow.closed` 以立即发现对方关窗；握手超时 8s。

**样式接口与着色规则变化**

- 新增 40 个语义 CSS 变量接口 `--panel-*` / `--diagram-*`（默认主题在 `.slide-canvas` 与 `.slide-canvas .slide--dark` 声明，蓝图在对应主题作用域覆盖）。自定义主题优先改这些变量，不必写高特异性子元素 `fill`/`stroke` 覆盖；蓝图对内置图形只保留非颜色排版覆盖。详见[工程蓝图主题](../../docs/engineering-blueprint.md)的「2.4 面板与图形语义变量接口」一节。
- `SequenceDiagram` 在 `<Slide dark>` 与蓝图深色页改用 `--panel-*` 深底亮字可读配色；`CycleDiagram` 在蓝图深色下的 `figcaption` 背景/边框同步深色；连线与对应箭头 marker 共享变量保持同色（多色 `<marker>` 方案，不用 `context-stroke`）。
- `.code-token--keyword/string/comment/number/property/tag` 6 个 token 颜色类移入全局 `packages/core/src/styles/global.css`（非 scoped，单类选择器，通过 `--code-*` 变量着色）。若外部自定义样式曾手写同名 class 或依赖 scoped 样式特异性（如 `.parent .code-token--string`）覆盖 token 颜色，注意现在基础规则是全局单类，同特异性后加载规则会覆盖或需相应提高自定义规则特异性。数字高亮现在支持负数与科学计数法（`-12`、`1.5e-3`），不拆 `foo123` 与 `1.2.3`，CRLF 归一化为 `\n`；因此 `CodeBlock`/`DataHighlight` 内部 token span 切分位置可能与旧版略有差异（负数整体一个 token），若有基于字符偏移的自定义 `highlightRanges` 请在升级后核对截图。`DataHighlight` 的 `highlightPaths` 新增引号括号键名（如 `["a.b"]`）与根路径 `''`，非法/纯空白路径逐条静默忽略。

**源码分发 tsconfig 要求**

- 源码内部（含 `.vue` 与 `.ts`）使用了一批显式 `.ts` 后缀相对值 import（如 `./svgGeometry.ts`、`../core/locales.ts`、`./messageUtils.ts` 等）。消费方 `tsconfig.json` 需配置 `"allowImportingTsExtensions": true` 与 `"noEmit": true`（本仓库 `packages/core`、`app`、`examples/external-*` 均已配置，根 `npm run typecheck` 已覆盖）。Vite 构建与离线交付不受影响；仍只从 `@slidecraft/core`、`@slidecraft/core/vite` 与 `@slidecraft/core/styles/...` 公共子路径导入。

### 0.1.0（当前基线）

- 首个按包边界源码导出的 `@slidecraft/core` 版本：提供 `./`（`./src/index.ts`）、`./vite`（`attachmentLimits`）与两个样式子路径导出；不包含破坏性迁移项。
- 多屏演讲者模式、Window Management 权限、跨屏全屏和用户激活顺序相关能力，升级后仍需在有副屏的环境按[离线验收清单](../../docs/deployment.md#离线验收清单)做实机验收，不能仅靠无头自动化结论放行。

上述流程已在 `examples/external-blueprint` 执行过 `0.1.0 → 临时 0.1.1 → 恢复 0.1.0` 的升级与回退验证，确认锁文件刷新、完整回归和现场恢复可用；逐步骤记录见 [`examples/external-blueprint/README.md`](../../examples/external-blueprint/README.md#标准上游升级流程)。若未来升级为预构建 `dist` 或 tarball/Git 依赖，流程相同，但上游需先产出对应发布产物。
