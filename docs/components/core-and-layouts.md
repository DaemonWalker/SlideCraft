# 核心页面与布局组件

返回 [组件参考索引](../components.md)。所有组件和类型均从 `@slidecraft/core` 公共入口导入。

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
| `dark` | `boolean` | `false` | 是否使用深色页面（内置图形组件含 `SequenceDiagram` 均已适配深色页变量） |
| `contentAlign` | `'start' \| 'center'` | `'center'` | 内容区垂直对齐方式（默认主题下生效；蓝图 `density="auto"` 下传 `start` 会使其解析为 `regular`） |
| `density` | `'auto' \| 'low' \| 'regular' \| 'full'` | `'auto'` | 页面密度与空间分配提示，在工程蓝图主题下控制成组居中或顶部对齐；默认主题忽略此布局提示 |

Slots：

- 默认插槽：页面主体。
- `footer`：完整自定义页脚；提供该插槽后不再显示默认页脚内容。

`density` 计算结果会输出到根元素的 `data-density` 属性（`low` / `regular` / `full`）。`auto` 按内容自然高度与内容区可用高度之比（阈值 78%）判断，且测量输入不随对齐方式改变。蓝图主题下页脚固定，结论条建议用 `<Callout>` 与主内容并列放置以跟随内容。完整规则见[工程蓝图主题](../engineering-blueprint.md#3-页面密度-density-与空间分配)。

### SlideViewport

测量可用空间、计算缩放比例并居中画布，仅提供默认插槽。通过 `defineExpose` 暴露 `scale` 和 `updateScale`，普通课件页面通常无需直接操作。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `theme` | `DeckTheme`（`'default' \| 'engineering-blueprint'`） | `'default'` | 输出为画布 `.slide-canvas` 上的 `data-theme` 属性；演示外壳、演讲者视图和观众视图已自动传入 `deck.theme`，课件内一般无需手动指定 |

### LanguagePicker

框架语言选择器，无 Props、Slots 或公开事件；内部通过 `useI18n()` 读取当前语言、支持的语言列表和 `setLocale()`。

- 固定列出框架支持的语言（中文 `zh-CN`、日本語 `ja`、English `en`），与课件 `locales` 独立；切换界面语言后课件正文仍按 `defaultLocale` 回退。
- 触发按钮使用原生 `<button>` + `role="combobox"`，维护 `aria-expanded`、`aria-controls` 与 `aria-activedescendant`。
- 菜单打开后支持 ArrowUp/ArrowDown、Home/End、Enter/Space 选择和 Escape 关闭；Tab、点击外部或焦点移出会关闭菜单。选项带 `data-locale`，选择语言后焦点归还触发按钮。
- 完整取词和回退规则见[多语言](../internationalization.md)。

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
| `description` | `string` | `''` | 一句章节导语（SFC 已通过 `withDefaults` 提供运行时默认 `''`） |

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
| `activeStep` | `number` | `0` | 需要强调的步骤序号，从 1 开始；`0` 表示不强调（注意：`StepReveal` 的同名 prop 表示已显现步骤数量） |

```ts
interface ProcessStep extends StepItem {}
```

`ProcessStep` 继承公共类型 `StepItem`（`{ title: string; description?: string }`），原类型名仍从 `@slidecraft/core` 导出。`activeStep` 为 1 起始高亮序号（`0` 不高亮），与 `StepReveal` 的“已显现步骤数量”语义不同。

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
| `activeId` | `string` | 未传 | 受控激活标签 `id`，支持 `v-model:active-id`；未传时行为与原先完全一致（按 `defaultActive`／首项初始化与点击切换）。传入值不在 `items` 中时忽略该值、保持当前激活项 |
| `tabGroupKey` | `string` | `''` | 同页多个 `TabPanel` 的显式分组键；演讲者双屏同步时以 `<slideId>:<tabGroupKey>` 作为 store 键。未传时按 `DeckSlide` 子树内组件挂载顺序自动分配 `'0'`、`'1'`…（按每棵 `DeckSlide` 子树独立计数，跨演讲者/观众窗口确定性一致，同页多个实例不串台） |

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

Events：`'update:activeId': [id: string]`（点击标签或受控／同步状态切换时发出，支持 `v-model:active-id`）。

标签使用原生按钮，支持 Tab 键聚焦以及 Enter、Space 激活，不占用幻灯片的方向键和 Home/End 翻页操作。非激活面板仅隐藏而不销毁（`v-show`），切换后保留内部状态。建议使用 2～4 个短标签，并分别检查每种面板内容的溢出情况（也可跑 `visual --interaction-states` 自动巡检非激活 tab）。

在 `DeckSlide` 内运行时，`TabPanel` 会把用户点击与受控 `activeId` 变化写入框架交互 store（无 provider 的孤立 SSR／展示站环境回退纯本地行为，不影响渲染）。演讲者模式下按 `<slideId>:<tabGroupKey>` 同步给观众；未传 `tabGroupKey` 时使用上述自动组序号，也可显式传稳定的 `tabGroupKey`（如 `"alpha"`）让键更可读。
