# 组件参考

所有公共组件（含 `Slide`、`SlideViewport`、`LanguagePicker` 和全部布局、内容组件）与相关类型都从 `@slidecraft/core` 公共入口导出：

```ts
import { Slide, TwoColumn, Card, BulletList } from '@slidecraft/core'
import type { ComparisonMetric, ArchitectureNode } from '@slidecraft/core'
```

源码位于 `packages/core/src/components/` 与 `packages/core/src/core/Slide.vue`，根出口 `packages/core/src/index.ts` 统一导出组件与 Props/数据接口类型。外部独立课件、内置示例（`decks/*`）和公共模板（`templates/slides/`）都必须使用该包公共入口，不得深层导入组件 `.vue` 文件路径。

[在线组件库](https://daemonwalker.github.io/SlideCraft/)提供全部布局与内容组件的真实预览和示例代码（`app/src/showcase/` 本身也通过 `@slidecraft/core` 导入组件）。新增或修改公共组件时，同步维护 `packages/core/src/components/index.ts`（如含新类型也在 `src/index.ts` 补充 `export type`）、`app/src/showcase/catalog.ts`、`ComponentExample.vue` 和 `packages/core/src/i18n/showcase.ts` 字典。

## 核心页面组件

### Slide

标准 1920 × 1080 页面容器，提供标题区、内容区、页脚和溢出检测。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `string` | `''` | 页面标题；为空时按封面页处理 |
| `subtitle` | `string` | `''` | 副标题 |
| `eyebrow` | `string` | `''` | 标题上方引导文字 |
| `duration` | `string` | `''` | 顶部右侧时长或标签 |
| `footer` | `string` | `''` | 页脚左侧文字 |
| `footerRight` | `string` | `'SlideCraft'` | 默认页脚右侧文字 |
| `dark` | `boolean` | `false` | 是否使用深色页面 |
| `contentAlign` | `'start' \| 'center'` | `'center'` | 内容区垂直对齐方式（默认主题下生效；蓝图 `density="auto"` 下传 `start` 会使其解析为 `regular`） |
| `density` | `'auto' \| 'low' \| 'regular' \| 'full'` | `'auto'` | 页面密度与空间分配提示，在工程蓝图主题下控制成组居中或顶部对齐；默认主题忽略此布局提示 |

Slots：

- 默认插槽：页面主体。
- `footer`：完整自定义页脚；提供该插槽后不再显示默认页脚内容。

`density` 计算结果会输出到根元素的 `data-density` 属性（`low` / `regular` / `full`）。`auto` 按内容自然高度与内容区可用高度之比（阈值 78%）判断，且测量输入不随对齐方式改变。蓝图主题下页脚固定，结论条建议用 `<Callout>` 与主内容并列放置以跟随内容。完整规则见[工程蓝图主题](engineering-blueprint.md#3-页面密度-density-与空间分配)。

### SlideViewport

测量可用空间、计算缩放比例并居中画布，仅提供默认插槽。通过 `defineExpose` 暴露 `scale` 和 `updateScale`，普通课件页面通常无需直接操作。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `theme` | `DeckTheme`（`'default' \| 'engineering-blueprint'`） | `'default'` | 输出为画布 `.slide-canvas` 上的 `data-theme` 属性；演示外壳、演讲者视图和观众视图已自动传入 `deck.theme`，课件内一般无需手动指定 |

## 布局组件

### TwoColumn

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `ratio` | `string` | `'1fr 1fr'` | 直接作为 `grid-template-columns` 的两列比例 |
| `gap` | `number` | `48` | 列间距，单位 px |
| `align` | `'start' \| 'center' \| 'stretch'` | `'center'` | 两列内容对齐方式 |
| `scrollable` | `boolean` | `false` | 是否填满可用高度并允许两列各自滚动；开启时按 `stretch` 对齐 |

Slots：`left`、`right`。`scrollable` 适用于高度受限的容器，滚动区域为整个列单元格。

```vue
<TwoColumn ratio="1.2fr 0.8fr" :gap="64">
  <template #left><BulletList :items="items" /></template>
  <template #right><ImageFigure :src="image" alt="示意图" /></template>
</TwoColumn>
```

### Grid

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `columns` | `2 \| 3 \| 4` | `3` | 等宽列数 |
| `gap` | `number` | `24` | 网格间距，单位 px |

使用默认插槽放置网格子项。

### Stack

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `gap` | `number` | `20` | 纵向间距，单位 px |

使用默认插槽放置纵向排列的内容。

### TitleLayout

用于深色标题页的非对称图文结构，左侧显示标题信息，右侧显示可选视觉内容。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `eyebrow` | `string` | `''` | 标题上方的小型引导文字 |
| `title` | `string` | 必填 | 主标题第一行 |
| `accent` | `string` | `''` | 单独一行显示的强调标题 |
| `subtitle` | `string` | `''` | 副标题 |
| `meta` | `string` | `''` | 主讲人、部门、日期等简短信息 |

Slots：

- `visual`：右侧图片、示意图或其他视觉内容；省略时使用单列结构。
- `tags`：副标题下方的标签区域。
- `meta`：自定义课程信息；提供时覆盖 `meta` Prop 的默认显示。

```vue
<Slide dark>
  <TitleLayout
    eyebrow="TECH TRAINING"
    title="用组件，构建你的"
    accent="下一套课件"
    subtitle="组件化 HTML 幻灯片框架"
    meta="主讲人 · 部门 · 日期"
  >
    <template #tags><TagList :items="['Vue 3', 'TypeScript']" /></template>
    <template #visual><ImageFigure :src="coverImage" alt="课件示意图" /></template>
  </TitleLayout>
</Slide>
```

应放在 `<Slide dark>` 中。主标题和强调标题分行显示，长标题应优先精简，而不是缩小字号。

### SectionLayout

用于深色章节过渡页，左侧显示大编号，右侧显示章节标题与导语。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `number` | `string \| number` | 必填 | 章节编号；数值 `1` 自动显示为 `01` |
| `title` | `string` | 必填 | 章节标题 |
| `description` | `string` | `''` | 一句章节导语 |

默认插槽可在导语下方追加简短内容。应放在 `<Slide dark>` 中，并保持页面信息精简。

```vue
<Slide dark>
  <SectionLayout :number="1" title="核心设计" description="从固定画布开始，理解页面的缩放规则。" />
</Slide>
```

### ComparisonLayout

上方展示可选指标，下方使用左右两栏展示 Before/After、优缺点或其他对照内容。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `metrics` | `ComparisonMetric[]` | `[]` | 顶部指标；省略或为空时只显示对照区域 |
| `beforeLabel` | `string` | `''` | 左栏标签 |
| `afterLabel` | `string` | `''` | 右栏标签 |

```ts
interface ComparisonMetric {
  value: string
  label: string
  description?: string
}
```

Slots：`before`、`after`，可放入列表、代码、表格或其他内容。建议顶部使用 2～3 个指标。

```vue
<ComparisonLayout :metrics="metrics" before-label="Before" after-label="After">
  <template #before><BulletList :items="oldApproach" /></template>
  <template #after><BulletList :items="newApproach" /></template>
</ComparisonLayout>
```

### ProcessLayout

使用带编号的横向步骤表达流程，可突出一个关键步骤，并在底部追加结论或行动。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `ProcessStep[]` | `[]` | 按顺序显示的流程步骤 |
| `activeStep` | `number` | `0` | 需要强调的步骤序号，从 1 开始；`0` 表示不强调 |

```ts
interface ProcessStep {
  title: string
  description?: string
}
```

默认插槽用于底部结论、命令或提示。建议使用 3～4 个步骤，更多步骤应拆页。

```vue
<ProcessLayout :items="steps" :active-step="2">
  <code>npm run build:offline</code>
</ProcessLayout>
```

### TabPanel

在同一区域切换不同工具、语言或版本的内容。标签通过 `items` 配置，每个面板使用与 `id` 同名的动态插槽，可放入代码、图片或其他组件。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `TabPanelItem[]` | 必填 | 标签列表，`id` 必须唯一且与插槽名一致 |
| `defaultActive` | `string` | `''` | 默认激活的标签 `id`；为空或无效时使用第一项 |
| `ariaLabel` | `string` | `''` | 标签组的无障碍名称 |

```ts
interface TabPanelItem {
  id: string
  label: string
}
```

Slots：由 `items` 动态决定，例如 `javascript`、`typescript`。

```vue
<TabPanel :items="codeTabs" default-active="typescript" aria-label="代码语言">
  <template #javascript><CodeBlock :code="javascriptCode" language="js" /></template>
  <template #typescript><CodeBlock :code="typescriptCode" language="ts" /></template>
</TabPanel>
```

标签使用原生按钮，支持 Tab 键聚焦以及 Enter、Space 激活，不占用幻灯片的方向键和 Home/End 翻页操作。非激活面板仅隐藏而不销毁，切换后保留内部状态。建议使用 2～4 个短标签，并分别检查每种面板内容的溢出情况。

## 文本与信息组件

### BulletList

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `string[]` | `[]` | 列表文字 |
| `ordered` | `boolean` | `false` | 是否显示序号 |

默认插槽可追加自定义 `<li>`。`items` 中的文本按纯文本渲染。

### TagList

| Prop | 类型 | 默认值 |
| --- | --- | --- |
| `items` | `string[]` | `[]` |

以可换行的胶囊标签显示字符串列表，无自定义插槽。

### Metric

| Prop | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `value` | `string` | 是 | 主要数值或短文本 |
| `label` | `string` | 是 | 指标名称 |
| `description` | `string` | 否 | 补充说明 |

### Card

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `string` | `''` | 可选卡片标题 |
| `tone` | `'default' \| 'accent' \| 'warning' \| 'success'` | `'default'` | 视觉语义 |

使用默认插槽放置卡片正文。在[工程蓝图主题](engineering-blueprint.md)下卡片固定为白底、1px 中性描边、无阴影，仅用语义色表达 `tone`。

### Callout

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `string` | `''` | 可选提示标题 |
| `tone` | `'accent' \| 'warning' \| 'success'` | `'accent'` | 提示语义 |

使用默认插槽放置提示正文，适合结论、注意事项和风险提示。在工程蓝图主题下，`Callout` 直接对应规范中的“结论条”：左侧 3px 标识线、`title` 作为 18px 短标签、正文使用主文字色并跟随主内容排列。

## 媒体与数据组件

### AttachmentDownload

展示并下载构建时内嵌的本地附件。文件格式和原始大小根据附件自动显示；点击下载时才将 Base64 解码为 Blob，不需要服务器或运行时文件请求。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `src` | `string` | 必填 | 使用 `?attachment` 导入的附件数据 |
| `fileName` | `string` | 必填 | 显示名称及下载后的文件名，应包含扩展名 |
| `description` | `string` | `''` | 附件内容或用途说明 |

```vue
<script setup lang="ts">
import { AttachmentDownload } from '@slidecraft/core'
import practiceFile from '../../assets/attachments/practice.zip?attachment'
</script>

<template>
  <AttachmentDownload
    :src="practiceFile"
    file-name="practice.zip"
    description="本节课的源码与练习。"
  />
</template>
```

附件必须是本地文件并通过 `?attachment` 导入。默认单个附件上限为 10MiB，同一课件的附件总量上限为 30MiB；超限时开发预览和构建会报错。配置方式见[构建与离线交付](deployment.md)。

### CodeBlock

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `code` | `string` | 必填 | 代码文本 |
| `language` | `string` | `''` | 右上角语言标签和基础语法着色规则 |
| `caption` | `string` | `''` | 左上角说明或文件路径 |
| `showLineNumbers` | `boolean` | `false` | 是否显示行号 |
| `highlightLines` | `number[]` | `[]` | 需要强调的实际行号 |
| `highlightRanges` | `CodeHighlightRange[]` | `[]` | 需要强调的行内字符范围 |
| `errorLines` | `number[]` | `[]` | 需要标记为错误的实际行号 |
| `startLine` | `number` | `1` | 第一行的行号 |
| `wrap` | `boolean` | `true` | 是否自动换行；关闭后显示横向滚动条 |
| `syntax` | `boolean` | `true` | 是否启用轻量级语法着色 |

```ts
interface CodeHighlightRange {
  line: number
  start: number
  end: number
}
```

语法着色由本地分词实现，支持常见开发语言，不依赖第三方高亮库；它不是完整的语言解析器。`highlightLines`、`highlightRanges.line` 和 `errorLines` 使用包含 `startLine` 偏移后的实际行号。字符范围的 `start`、`end` 是从 0 开始的列偏移，`end` 不包含在范围内。

### ExampleFlow

以代码区域和连接箭头表达“输入 → 处理 → 输出”，也可省略输入，只展示“处理 → 输出”。`panels` 使用独立面板；`unified` 将各阶段放入同一外框。两种形式都支持横向和纵向排列：横向箭头位于阶段之间的纵向分隔线上，纵向箭头位于水平分隔线上。`unified` 可通过 `showArrows: false` 隐藏箭头，并移除标题栏的箭头预留空间。`unified` 横向包含输入时按 `0.9fr 1.2fr 0.9fr` 分配宽度，无输入时按 `1.2fr 1fr` 分配。每段默认复用 `CodeBlock`，内容超高时在段内滚动。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `inputCode` | `string` | 无 | 可选输入数据文本；未提供且无 `input` Slot 时省略输入段，显式传入空字符串会保留空输入段 |
| `inputLanguage` | `string` | `'json'` | 输入段语言标签与着色规则 |
| `inputCaption` | `string` | `''` | 输入段标签 |
| `transformCode` | `string` | 必填 | 处理步骤文本 |
| `transformLanguage` | `string` | `''` | 处理段语言标签与着色规则 |
| `transformCaption` | `string` | `''` | 处理段标签 |
| `outputCode` | `string` | 必填 | 输出结果文本 |
| `outputLanguage` | `string` | `'json'` | 输出段语言标签与着色规则 |
| `outputCaption` | `string` | `''` | 输出段标签 |
| `variant` | `'panels' \| 'unified'` | `'panels'` | 独立面板或一体化管线 |
| `direction` | `'horizontal' \| 'vertical'` | `'horizontal'` | 两种形式共用的横向或纵向排列方向 |
| `showArrows` | `boolean` | `true` | `unified` 模式是否显示阶段连接箭头 |
| `ariaLabel` | `string` | `''` | 整体区域的无障碍名称 |

Slots：`input`、`transform`、`output`，分别覆盖对应段的默认 `CodeBlock`，可放入表格、图形等自定义内容。提供 `input` Slot 时，即使没有 `inputCode` 也会显示输入段。caption 和无障碍名称由使用方通过字典传入，组件不内置观众文案。

```vue
<ExampleFlow
  variant="unified"
  direction="vertical"
  :show-arrows="false"
  :transform-code="transform"
  :transform-caption="t('transform')"
  :output-code="output"
  output-language="json"
  :output-caption="t('output')"
  :aria-label="t('flowAriaLabel')"
/>
```

### DataHighlight

展示保留原始缩进的 JSON / XML 文本，并同时使用整行高亮与 JSON 路径级高亮。路径命中范围包含键和值，支持嵌套对象、`items[0].id` 形式的数组索引以及多行值；未命中、格式不正确的路径或无效 JSON 均静默忽略路径高亮。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `code` | `string` | 必填 | 原始数据文本，不重新格式化 |
| `language` | `'json' \| 'xml'` | `'json'` | 语言标签与着色规则 |
| `highlightLines` | `number[]` | `[]` | 需要高亮的实际行号，语义同 `CodeBlock` |
| `highlightPaths` | `string[]` | `[]` | 需要高亮的 JSON 路径 |
| `caption` | `string` | `''` | 标题 |
| `showLineNumbers` | `boolean` | `true` | 是否显示行号 |

路径高亮首版仅适用于 `json`；`xml` 支持代码着色与行级高亮，不解析路径。两种高亮可叠加，组件复用 `CodeBlock` 的语法着色、行号、换行和滚动策略。

```vue
<DataHighlight
  :code="data"
  language="json"
  :highlight-paths="['user.address.city', 'items[0].id']"
  :highlight-lines="[2]"
  :caption="t('dataCaption')"
/>
```

### CodeDiff

统一差异视图，自动计算修改前后的行号。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `lines` | `DiffLine[]` | 必填 | 按显示顺序排列的差异行 |
| `language` | `string` | `''` | 基础语法着色规则 |
| `caption` | `string` | `''` | 文件路径或说明 |
| `oldLabel` | `string` | `'Before'` | 旧版本标签 |
| `newLabel` | `string` | `'After'` | 新版本标签 |
| `showLineNumbers` | `boolean` | `true` | 是否显示新旧行号 |
| `wrap` | `boolean` | `true` | 是否自动换行 |
| `syntax` | `boolean` | `true` | 是否启用语法着色 |

```ts
interface DiffLine {
  type?: 'added' | 'removed' | 'context'
  content: string
}
```

省略 `type` 时按未修改的上下文行处理。

### TerminalBlock

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `entries` | `TerminalEntry[]` | 必填 | 命令及输出记录 |
| `title` | `string` | `'Terminal'` | 终端标题和无障碍名称 |
| `prompt` | `string` | `'$'` | 命令提示符 |
| `showExitCode` | `boolean` | `false` | 是否显示退出码 |

```ts
interface TerminalEntry {
  command: string
  output?: string
  cwd?: string
  status?: 'success' | 'error'
  exitCode?: number
}
```

未提供 `exitCode` 时，错误状态显示 `1`，其他状态显示 `0`。

### ConfigBlock

用于结构化展示 YAML、Properties 或环境变量，并对敏感值进行掩码。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `entries` | `ConfigEntry[]` | 必填 | 配置项列表 |
| `format` | `'yaml' \| 'properties' \| 'env'` | `'yaml'` | 分隔符与格式标签 |
| `caption` | `string` | `''` | 配置标题 |
| `maskSecrets` | `boolean` | `true` | 是否掩码显示敏感值 |
| `mask` | `string` | `'••••••'` | 掩码文本 |

```ts
interface ConfigEntry {
  key: string
  value: string
  description?: string
  sensitive?: boolean
}
```

该组件只负责展示，不会读取环境变量或本地配置文件。不要在课件中传入真实密钥。

### RequestResponse

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `request` | `HttpRequest` | 必填 | HTTP 请求 |
| `response` | `HttpResponse` | 无 | 可选 HTTP 响应；省略时使用单列布局 |
| `caption` | `string` | `''` | 整个接口示例的标题 |
| `requestLabel` | `string` | `'Request'` | 请求栏标签 |
| `responseLabel` | `string` | `'Response'` | 响应栏标签 |

```ts
interface HttpRequest {
  method: string
  path: string
  description?: string
  headers?: Record<string, string>
  body?: string
}

interface HttpResponse {
  status: number | string
  statusText?: string
  headers?: Record<string, string>
  body?: string
  duration?: string
}
```

### ImageFigure

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `src` | `string` | 必填 | 图片地址，推荐导入本地资源 |
| `alt` | `string` | 必填 | 替代文本 |
| `caption` | `string` | `''` | 图片说明 |
| `fit` | `'contain' \| 'cover'` | `'contain'` | 图片填充方式 |
| `zoomable` | `boolean` | `true` | 是否允许点击放大 |

预览通过页面顶层原生 `dialog` 展示，支持关闭按钮、`Esc` 和点击遮罩关闭；关闭后焦点回到原图按钮。

### DataTable

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `columns` | `string[]` | 必填 | 表头 |
| `rows` | `string[][]` | 必填 | 按行组织的单元格文本 |
| `caption` | `string` | `''` | 表格标题 |

单元格按纯文本渲染，每行应与表头列数一致。在默认主题下首列为主蓝等宽字；在工程蓝图主题下首列改为主文字加粗，表头为中性浅底，正文不小于 20px 由使用方控制内容长度。

## 图形组件

### ArchitectureDiagram

通过逻辑坐标放置系统节点，并用有向连线描述依赖关系。SVG 按容器宽度等比显示，不需要远程图形库。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `nodes` | `ArchitectureNode[]` | 必填 | 节点列表，`id` 必须唯一 |
| `edges` | `ArchitectureEdge[]` | `[]` | 节点之间的连线 |
| `caption` | `string` | `''` | 图形标题和无障碍名称 |
| `width` | `number` | `1200` | SVG 逻辑宽度 |
| `height` | `number` | `560` | SVG 逻辑高度 |

```ts
type ArchitectureNodeIcon = 'user' | 'globe' | 'browser' | 'server' | 'bot' | 'database' | 'cloud'

interface ArchitectureNode {
  id: string
  title: string
  description?: string
  x: number
  y: number
  width?: number
  height?: number
  kind?: 'service' | 'client' | 'database' | 'cache' | 'queue' | 'external'
  icon?: ArchitectureNodeIcon
}

interface ArchitectureEdge {
  from: string
  to: string
  label?: string
  route?: 'direct' | 'orthogonal'
  tone?: 'default' | 'warning' | 'success'
}
```

`x`、`y` 是节点中心坐标。连线端点会自动落在节点边界；引用不存在的节点时忽略该连线。标题和说明应保持简短，复杂架构应拆成多页。

`ArchitectureNodeIcon`、`ArchitectureNode`（以及 `ArchitectureEdge`、`ArchitectureNodeKind`）均从 `@slidecraft/core` 导出（使用 `import type { ... } from '@slidecraft/core'`）。`icon` 为可选字段，映射到内置 `@lucide/vue` 图标（其中 `browser` 使用 `AppWindow` 图标）：

- 不传 `icon` 时节点坐标、尺寸与文字位置与扩展前完全一致。
- 传入 `icon` 后，节点默认高度由 86 变为 112，顶部居中显示 30×30 图标，颜色与该节点 `kind` 的边框色一致；`title` 与 `description` 基线随图标自动下移，与图标保持间距。显式传入 `height` 的节点仍按自定义高度渲染。
- 字典或运行时传入未知 `icon` 值时，开发环境输出 `[SlideCraft]` 警告并忽略该图标，按无图标节点渲染。
- 支持 `<Slide dark>`，节点、连线、文字与图标均使用深色主题变量。

### SequenceDiagram

根据参与者顺序和消息数组自动计算生命线、消息位置与高度。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `participants` | `SequenceParticipant[]` | 必填 | 按从左到右排列的参与者 |
| `messages` | `SequenceMessage[]` | 必填 | 按发生顺序排列的消息 |
| `caption` | `string` | `''` | 图形标题和无障碍名称 |
| `width` | `number` | `1200` | SVG 逻辑宽度 |
| `messageGap` | `number` | `76` | 消息的纵向逻辑间距 |
| `showNumbers` | `boolean` | `true` | 是否在消息前显示序号 |

```ts
interface SequenceParticipant {
  id: string
  title: string
  subtitle?: string
  tone?: 'default' | 'accent' | 'success' | 'warning'
}

interface SequenceMessage {
  from: string
  to: string
  label: string
  type?: 'sync' | 'async' | 'return'
}
```

支持同步、异步、返回和自身调用。引用不存在的参与者时忽略该消息；建议每页控制在 2～6 个参与者和少量关键消息，长文本应拆页。

### CycleDiagram

自动排列 3～5 个步骤，并用顺时针有向连线表达循环。末步会连接首步，可突出当前步骤，并在下方追加结论或提示。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `CycleStep[]` | 必填 | 按顺时针顺序排列的步骤 |
| `activeStep` | `number` | `0` | 需要强调的步骤序号，从 1 开始；`0` 表示不强调 |
| `centerLabel` | `string` | `''` | 环形中心文字 |
| `caption` | `string` | `''` | 图形标题和无障碍名称 |
| `width` | `number` | `1400` | SVG 逻辑宽度 |

```ts
interface CycleStep {
  title: string
  description?: string
}
```

Slots：

- 默认插槽：环形图下方的结论、提示或命令。
- `center`：自定义中心 HTML 内容；提供后覆盖 `centerLabel`。

3、4、5 个步骤分别使用三角、矩形和五边形布局。少于 3 步时开发环境输出警告并降级为横向布局，多于 5 步时警告并只显示前 5 步。文案不会自动截断，应避免节点标题和说明过长，并检查 SVG 内部是否出现重叠或裁切。支持 `<Slide dark>`。

```vue
<CycleDiagram :items="steps" :active-step="1" center-label="循环" caption="Agent 工作循环">
  <p>每轮结果都会成为下一轮决策的依据。</p>
</CycleDiagram>
```

### FlowDiagram

| Prop | 类型 | 默认值 |
| --- | --- | --- |
| `items` | `FlowItem[]` | `[]` |

```ts
interface FlowItem {
  title: string
  description?: string
}
```

按数组顺序显示带右箭头的横向流程节点。节点标题应保持唯一且简短。

### Timeline

| Prop | 类型 | 默认值 |
| --- | --- | --- |
| `items` | `TimelineItem[]` | `[]` |

```ts
interface TimelineItem {
  title: string
  description: string
  meta?: string
}
```

当前样式固定为四列，文字颜色使用深色背景变量，适合放在 `<Slide dark>` 中。内容超过四个阶段时，应评估拆分页面或扩展组件样式。

## 动效组件

动效组件遵循以下共同约定：

- **只在当前页播放**：`App.vue` 通过 `<component :is="currentSlide.component" :key="currentSlide.id" />` 只挂载当前页，切走即卸载，因此组件无需接收 `active` Prop 或感知 `useDeck`。切走再回来会重新挂载，动画从头开始；若未来框架引入 `<KeepAlive>` 缓存页面，组件会通过 `onActivated` / `onDeactivated` 按相同 Prop 语义恢复或暂停。
- **减少动态效果降级**：系统开启 `prefers-reduced-motion: reduce` 时，两个组件均直接全量静态显示，不启动 JS 计时器、不播放过渡动画，并隐藏步进控件或光标。
- **深浅色与离线**：均复用 `global.css` 主题变量，支持 `<Slide dark>`，不依赖任何远程资源。

### StepReveal

多个步骤按顺序逐步显现，支持前进、回退和全部显现后的结论区，适用于“循环”“漏检 → 补规则”等讲解页。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `steps` | `StepRevealStep[]` | 必填 | 步骤数组，按出现顺序排列 |
| `activeStep` | `number` | `0` | 当前已显现的步骤数，支持 `v-model:active-step`；`0` 表示全部隐藏，`steps.length` 表示全部显现 |
| `keyboard` | `boolean` | `true` | 是否监听方向键、空格和 PageUp/PageDown 步进；在展示站预览或页面滚动场景可设为 `false` |
| `showControls` | `boolean` | `true` | 是否显示“上一步 / 下一步”按钮和进度 |
| `restartOnEnter` | `boolean` | `true` | 重新进入页面（含 `<KeepAlive>` 重新激活）时是否重置回挂载时的初始 `activeStep`；`false` 表示保留父级 `v-model` 传入的状态 |
| `ariaLabel` | `string` | `''` | 步骤组的无障碍名称，由页面从字典传入 |

```ts
interface StepRevealStep {
  title: string
  description?: string
}
```

Events：

| 名称 | 载荷 | 说明 |
| --- | --- | --- |
| `update:activeStep` | `number` | 已显现步骤数变化，用于 `v-model:active-step` |
| `change` | `{ step: number; direction: 'forward' \| 'backward' }` | 每次步进时触发 |
| `finish` | 无 | 在末步再次触发“下一步”时抛出；组件不自行翻页，由页面决定停留或调用翻页 |

Slots：

- 默认插槽（作用域 `{ step: StepRevealStep; index: number; active: boolean }`）：自定义每步内容，`active` 表示该步骤是否已显现；未提供时按编号、`title` 和 `description` 渲染。
- `before`：步骤列表上方的常驻内容（如题干）。
- `after`：全部步骤显现后淡入的结论区；未显现前保留占位，避免画布布局跳动。

组件通过 `defineExpose` 暴露 `next()`、`previous()` 和 `reset()`。未显现步骤保留布局占位并对辅助技术隐藏，当前最新显现的步骤带有 `aria-current="step"`。

**与翻页键的交互**：`keyboard: true` 时，组件在捕获阶段监听键盘。`ArrowRight` / `ArrowDown` / `Space` / `PageDown` 前进一步，`ArrowLeft` / `ArrowUp` / `PageUp` 后退一步，消费按键时调用 `preventDefault()` 与 `stopPropagation()`。处于首步（`activeStep` 为 `0`）时后退键直接放行给上一页；处于末步再前进时触发 `finish` 并放行按键，由 `App.vue` 自然进入下一页。输入框聚焦、弹层 `dialog[open]` 打开或修饰键按下时不拦截；同一页建议只让一个 `StepReveal` 启用 `keyboard`。

```vue
<StepReveal v-model:active-step="step" :steps="steps" :aria-label="t('ariaLabel')">
  <template #before>{{ t('question') }}</template>
  <template #after>{{ t('conclusion') }}</template>
</StepReveal>
```

### TypewriterText

单段文本按 token 逐段浮现，最新 token 以青色高亮块短暂标识，随后融入正文，适用于自回归续写、流式输出等演示。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `tokens` | `string[]` | 必填 | 按出现顺序排列的 token 片段，分词由课件侧按语言在字典中维护 |
| `speed` | `number` | `260` | 相邻 token 的间隔毫秒 |
| `startDelay` | `number` | `400` | 首次播放前的等待毫秒 |
| `loop` | `boolean` | `true` | 播完一轮后是否停顿 `loopDelay` 再重播；`false` 时停在完整句子 |
| `loopDelay` | `number` | `1600` | 每轮之间的停顿毫秒 |
| `highlightLatest` | `boolean` | `true` | 是否高亮最新出现的 token |
| `cursor` | `boolean` | `false` | 是否显示闪烁插入光标 |
| `autoPlay` | `boolean` | `true` | 挂载后是否自动播放；`false` 时全量静态显示，等待外部调用 `play()` |
| `ariaLabel` | `string` | `''` | 完整句子的无障碍朗读文本；省略时使用 `tokens.join('')` |

Events：

- `update:progress`（`number`）：已显现的 token 数量。
- `cycle`（无载荷）：每播完一轮时触发。

Slots：

- `label`：动画区域上方的引导标签。
- 默认插槽：动画区域下方的常驻说明文字。

组件通过 `defineExpose` 暴露 `play()`、`pause()` 和 `reset()`：`play()` 从头（或暂停处）播放，`pause()` 保留进度暂停，`reset()` 回到 0 个 token（若 `autoPlay` 为 `true` 则等待 `startDelay` 后重新播放）。`tokens` 变化（如切换语言）会自动重置并按 `autoPlay` 重新播放。页面隐藏（`visibilitychange`）时计时器暂停，回到页面后按剩余时间继续。动画区域对读屏器设为 `aria-hidden="true"`，完整句子由视觉隐藏的文本统一朗读。

分词归属课件侧：中文可按词或短片段切分，英文可按单词（保留尾随空格）切分，组件不做语言相关分词。所有未显现 token 保留占位，播放过程中不会引起下方说明文字跳动。

```vue
<TypewriterText
  :tokens="tokens"
  :speed="240"
  loop
  highlight-latest
  :aria-label="t('fullSentence')"
>
  <template #label>{{ t('exampleLabel') }}</template>
  {{ t('exampleNote') }}
</TypewriterText>
```

## 使用约定

- 颜色和字体优先引用 `packages/core/src/styles/global.css` 中的主题变量。
- 间距数值 Props 默认按 px 处理，不要传入带单位的字符串。
- 列表、表格和流程数组若来自字典，使用 `computed(() => tm<T>(path))`。
- 组件不满足设计时，可以在页面内编写局部 HTML/CSS，或新增通用组件并从 `packages/core/src/components/index.ts` 导出（自动经根入口公开）。
- 修改公共 Props 或 Slots 后，同步检查所有使用位置并更新本文档。
