# 组件参考

所有公共组件（含 `Slide`、`SlideViewport`、`LanguagePicker` 和全部布局、内容组件）与相关类型都从 `@slidecraft/core` 公共入口导出：

```ts
import { Slide, TwoColumn, Card, BulletList } from '@slidecraft/core'
import type { ComparisonMetric, ArchitectureNode } from '@slidecraft/core'
```

源码位于 `packages/core/src/components/` 与 `packages/core/src/core/Slide.vue`，`packages/core/src/index.ts` 统一导出组件值以及数据项、事件载荷和字段联合类型（如 `ArchitectureNode`、`CycleStep`、`DiffLine`、`StepItem`、`SemanticTone`，不导出 `XxxProps` 接口）。外部独立课件、`decks/*` 和 `templates/slides/` 都只使用包公共入口，禁止深引组件 `.vue` 文件路径。

本页是索引；查询具体 Props、Slots 或事件时只打开对应类别子文档：

| 类别 | 组件 | 参考文档 |
| --- | --- | --- |
| 核心页面组件（3） | `Slide`、`SlideViewport`、`LanguagePicker` | [核心页面与布局组件](components/core-and-layouts.md) |
| 布局组件（8） | `TwoColumn`、`Grid`、`Stack`、`TitleLayout`、`SectionLayout`、`ComparisonLayout`、`ProcessLayout`、`TabPanel` | [核心页面与布局组件](components/core-and-layouts.md) |
| 文本与信息组件（5） | `BulletList`、`TagList`、`Metric`、`Card`、`Callout` | [内容与媒体数据组件](components/content-media.md) |
| 媒体与数据组件（10） | `AttachmentDownload`、`CodeBlock`、`ExampleFlow`、`DataHighlight`、`CodeDiff`、`TerminalBlock`、`ConfigBlock`、`RequestResponse`、`ImageFigure`、`DataTable` | [内容与媒体数据组件](components/content-media.md) |
| 图形组件（5） | `ArchitectureDiagram`、`SequenceDiagram`、`CycleDiagram`、`FlowDiagram`、`Timeline` | [图形与动效组件](components/diagrams-motion.md) |
| 动效组件（2） | `StepReveal`、`TypewriterText` | [图形与动效组件](components/diagrams-motion.md) |

## 共同类型与易混 Prop 约定

- **`StepItem`**：`{ title: string; description?: string }`（从 `@slidecraft/core` 导出）。`CycleStep`、`FlowItem`、`StepRevealStep`、`ProcessStep` 四个 `interface` 均 `extends StepItem`、字段不变，原类型名仍从公共入口导出。
- **`SemanticTone`**：`'default' | 'accent' | 'warning' | 'success'`（蓝用 `'accent'`、绿用 `'success'`）。用于 `Card.tone`（默认 `'default'`）和 `SequenceParticipant.tone`（默认 `'default'`）；`Callout.tone` 为 `Exclude<SemanticTone, 'default'>`（即 `'accent' | 'warning' | 'success'`，默认 `'accent'`，不含 `'default'`）；`ArchitectureEdge.tone` 为 `'default' | 'warning' | 'success'`。`Card`/`Callout` 内置 prop `validator`；QA `content` 另做静态字面量 `invalid-tone` 校验（动态非字面量表达式跳过）。`CodeDiff.lines` 支持原始代码字符串或 `DiffLine[]`（详见各组件子页）。
- **`activeStep` 命名差异（同名不同义）**：`CycleDiagram` 和 `ProcessLayout` 的 `activeStep` 是 **1 起始的高亮序号**（`0` 表示不高亮任何步骤，默认 `0`）；`StepReveal` 的 `activeStep`（含 `v-model:active-step`）是**当前已显现的步骤数量**（`0` 表示全部隐藏，`steps.length` 表示全部显现，默认 `0`）。

## 动效组件共同约定

`StepReveal` 和 `TypewriterText` 的具体 Props/Events 见[图形与动效组件](components/diagrams-motion.md)，两者共同遵循：

- **按页面挂载实例播放**：框架的每个 `DeckSlide` 内以 `<component :is="slide.component" :key="slide.id" />` 渲染页面（普通演示只挂载当前页，演讲者视图在当前页和下一页各自的 `DeckSlide` 上下文中分别挂载）。普通演示切走页面即卸载，再进入会重新挂载并从头播放；若未来框架引入 `<KeepAlive>`，组件会按 `onActivated` / `onDeactivated` 语义恢复或暂停。
- **减少动态效果降级**：系统开启 `prefers-reduced-motion: reduce` 时直接全量静态显示，不启动 JS 计时器、不播放过渡动画，并隐藏步进控件或光标。
- **深浅色与离线**：复用 `global.css` 主题变量，支持 `<Slide dark>`，不依赖远程资源。

## 维护与使用约定

- [在线组件库](https://daemonwalker.github.io/SlideCraft/)提供布局与内容组件的真实预览和示例代码。
- 新增或修改公共组件时，按以下真实文件清单同步维护，并按 [`docs/development.md`](development.md) 的任务验证矩阵执行检查（命令细节见该文档）：
  1. **组件 SFC**：放在 `packages/core/src/components/content/` 或 `layout/`，props 使用内联 `defineProps` / `withDefaults`。
  2. **`packages/core/src/components/index.ts`**：导出组件值（`export { default as X } ...`，此处只导出组件值，不自动带出类型）。
  3. **`packages/core/src/index.ts`**：组件值已由 `export * from './components'` 带出；若新增数据项/事件载荷等导出类型，需在此手动 `export type`。
  4. **`app/src/showcase/catalog.ts`**：`CatalogId` 联合类型加入新 `id` 字面量，并在 `componentCatalog` 增加条目（`props` 字符串与 `defineProps`/`withDefaults` 及字典默认值对齐；有 i18n 字典回退的 label 不写死字符串默认值）。
  5. **`app/src/showcase/exampleFixtures.ts`**：`supportedComponentIds` 补同名键——它带 `satisfies Record<CatalogId, true>`，漏配会直接报 TS 错。
  6. **`app/src/showcase/ComponentExample.vue`**：模板加对应的 `v-else-if` 分支（放在单个 `<Slide>` 外壳内，不要嵌套 `<Slide>`）。需要 `tm` 的字典示例数据在 `app/src/showcase/messages.ts` 三语 `showcase.examples`（或组件简介 `showcase.components`）中维护：非数组 key 受宽化形状 `ShowcaseShape` 约束，漏加 `ja`/`en` 会被 `tsc` 抓住（允许数组元素数量因语言分词不同而不同）。
  7. **文档与计数**：同步本页分类清单与计数、`docs/components/*.md` 对应子页的 Props 表和类型代码块；若列了全量组件名单或数量，同步核对 `packages/core/README.md` 与根 `README.md` 的计数。
  8. **按需（蓝图样式与小字号例外）**：需要蓝图映射时维护 `packages/core/src/styles/themes/engineering-blueprint.css`（新选择器必须带 `.slide-canvas[data-theme='engineering-blueprint']` 前缀，优先使用 `--diagram-*` / `--panel-*` 变量）及 [工程蓝图主题](engineering-blueprint.md) 映射表。若组件含 `<20px` 的小字号文本 class 且蓝图开启 `typography` preset，需在 `packages/qa/src/typography.ts` 的 `engineeringBlueprintTypographyProfile.exceptions` 中显式列出，或给元素加 `data-font-size-exception` 属性，并同步例外说明文档。
- 颜色和字体优先引用 `packages/core/src/styles/global.css` 主题变量；间距数值 Props 默认按 px 处理，不传带单位字符串。
- 列表、表格和流程数组若来自字典，用 `computed(() => tm<T>(path))`；语言与回退细节见[多语言](internationalization.md)。
- 组件不满足设计时可在页面内写局部 HTML/CSS，或新增通用组件并从 `packages/core/src/components/index.ts` 导出。
