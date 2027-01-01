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

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `string[]` | `[]` | 标签字符串数组，可选 |
| `ariaLabel` | `string` | `''` | 列表 `aria-label`；为空时回退字典 `app.tagList.ariaLabel`（zh `标签` / ja `タグ` / en `Tags`） |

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
| `tone` | `SemanticTone`（`'default' \| 'accent' \| 'warning' \| 'success'`） | `'default'` | 视觉语义；内置 prop `validator` 校验，非法运行时值在 DEV 触发 Vue prop 警告 |

使用默认插槽放置卡片正文。在[工程蓝图主题](../engineering-blueprint.md)下卡片固定为白底、1px 中性描边、无阴影，仅用语义色表达 `tone`。

### Callout

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `string` | `''` | 可选提示标题 |
| `tone` | `Exclude<SemanticTone, 'default'>`（`'accent' \| 'warning' \| 'success'`） | `'accent'` | 提示语义（不含 `'default'`）；内置 prop `validator` 校验 |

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

输入文本会先将 CRLF（`\r\n`）归一化为 `\n`。数字 token 支持负数与科学计数法（如 `-12`、`1.5e-3`、`-2E+4`），通过前后字符边界约束避免拆错：`foo123` 标识符内的数字不会单独拆出着色，`1.2.3` 版本号也不会被拆成 `number` token（负数整体作为一个 token）。keyword/string/comment/number/property/tag 6 个 token 颜色类 `.code-token--*` 定义在全局 `packages/core/src/styles/global.css`（非 scoped），统一通过 `--code-*` 变量着色。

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

展示保留原始缩进的 JSON / XML 文本，并同时使用整行高亮与 JSON 路径级高亮。路径命中范围包含键和值，支持嵌套对象、`items[0].id` 形式的数组索引以及多行值；未命中路径、非法路径或无效 JSON 均静默忽略该条路径高亮，不影响其他合法路径。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `code` | `string` | 必填 | 原始数据文本，不重新格式化 |
| `language` | `'json' \| 'xml'` | `'json'` | 语言标签与着色规则 |
| `highlightLines` | `number[]` | `[]` | 需要高亮的实际行号，语义同 `CodeBlock` |
| `highlightPaths` | `string[]` | `[]` | 需要高亮的 JSON 路径 |
| `caption` | `string` | `''` | 标题 |
| `showLineNumbers` | `boolean` | `true` | 是否显示行号 |

路径高亮仅适用于 `json`；`xml` 支持代码着色与行级高亮，不解析路径。两种高亮可叠加，组件复用 `CodeBlock` 的语法着色、行号、换行和滚动策略。`highlightPaths` 除 `user.address.city`、`items[0].id` 外，还支持：

- **引号括号键名**：如 `["a.b"]`、`['a.b']`（也支持跟在裸键后如 `user["a.b"]`），用于键名本身含 `.`、`[`、`]` 或引号时与普通嵌套路径区分；括号内支持 `\"`、`\'`、`\\`（以及 `\n`/`\t`/`\r`）转义，引号与闭合 `]` 之间允许空白。
- **根路径 `''`**：空字符串表示整个 JSON 根值范围（高亮整个根节点，对象含根括号，字段仍含键和值）。
- **容错口径**：纯空白字符串和语法非法的路径逐条静默忽略，不会拖累数组中其他合法路径。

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
| `lines` | `string \| DiffLine[]` | 必填 | 直接传代码字符串，或传结构化差异行数组（数组元素运行时也容错接受字符串并归一化为 `{ content: item }`） |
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

省略 `type` 时按未修改的上下文行处理。`lines` 归一化规则：

- 传字符串时按 `lines.replace(/\r\n/g, '\n').split('\n')` 拆行，每一行生成 `{ content }`（默认 `context`，不做 diff 增删推断，行首 `-`/`+` 只是普通文本；需要增删行颜色/行号时传结构化 `DiffLine[]`）。
- 空字符串 `''` 固定归一化为 `[]`（不渲染空行）。
- 数组中的字符串元素容错转换为 `{ content: item }`，对象元素沿用 `type`/`content`。
- 传入非字符串且非数组的值（如数字或普通对象），或数组元素不是字符串/合法 `content` 对象时，抛出带 `[SlideCraft] CodeDiff lines ...` 说明的 `TypeError`，不会被静默吞掉；`content` 的 SSR 渲染烟测会以 `slide-render-failed` 提前拦截。

```vue
<CodeDiff lines={'const a = 1\nconst b = 2'} language="ts" caption="example.ts" />
<CodeDiff
  :lines="[{ type: 'removed', content: 'const scale = 1' }, { type: 'added', content: 'const scale = fit()' }]"
  language="ts"
  caption="viewport.ts"
/>
```

蓝图字阶下代码正文为 `22px`，`caption`/`versions` 元信息字号已纳入蓝图 typography 预设例外。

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
| `secretLabel` | `string` | `''` | 敏感项标签；为空时回退字典 `app.configBlock.secretLabel`（zh/en `secret` / ja `シークレット`） |

```ts
interface ConfigEntry {
  key: string
  value: string
  description?: string
  sensitive?: boolean
}
```

`secretLabel` 使用 `secretLabel || t('app.configBlock.secretLabel')` 解析，因此不再是不可覆盖的硬编码英文，随界面语言本地化；显式传 `''` 同样回退到当前语言字典。该组件只负责展示，不会读取环境变量或本地配置文件。不要在课件中传入真实密钥。

### RequestResponse

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `request` | `HttpRequest` | 必填 | HTTP 请求 |
| `response` | `HttpResponse` | 无 | 可选 HTTP 响应；省略时使用单列布局 |
| `caption` | `string` | `''` | 整个接口示例的标题 |
| `requestLabel` | `string` | 字典 `app.requestResponse.requestLabel` | 请求栏标签；省略时随语言回退（zh/en `Request`、ja `リクエスト`） |
| `responseLabel` | `string` | 字典 `app.requestResponse.responseLabel` | 响应栏标签；省略时随语言回退（zh/en `Response`、ja `レスポンス`） |
| `headersLabel` | `string` | 字典 `app.requestResponse.headersLabel` | `Headers` 小节标题；省略时字典回退（zh/en `Headers`、ja `ヘッダー`） |
| `bodyLabel` | `string` | 字典 `app.requestResponse.bodyLabel` | `Body` 小节标题；省略时字典回退（zh/en `Body`、ja `ボディ`） |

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

以上四个 label 均用 `??`（nullish）解析：只有省略（`undefined`）时才回退当前语言字典，显式传入 `''` 会得到空文本。`Headers`/`Body` 小节标题已可覆盖并随语言本地化。根 `<section>` 的 `aria-label` 为 `` caption || `${resolvedRequestLabel} / ${resolvedResponseLabel}` ``——未传 `caption` 时由解析后的请求/响应标签拼接而成，与可见 label 保持同步。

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
