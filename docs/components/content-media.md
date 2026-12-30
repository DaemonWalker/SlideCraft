# 内容与媒体数据组件

返回 [组件参考索引](../components.md)。所有组件和类型均从 `@slidecraft/core` 公共入口导入。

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

使用默认插槽放置卡片正文。在[工程蓝图主题](../engineering-blueprint.md)下卡片固定为白底、1px 中性描边、无阴影，仅用语义色表达 `tone`。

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

附件必须是本地文件并通过 `?attachment` 导入。默认单个附件上限为 10MiB，同一课件的附件总量上限为 30MiB；超限时开发预览和构建会报错。配置方式见[构建与离线交付](../deployment.md)。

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
