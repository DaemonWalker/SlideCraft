# 图形与动效组件

返回 [组件参考索引](../components.md)。所有组件和类型均从 `@slidecraft/core` 公共入口导入。

## 图形组件

### ArchitectureDiagram

通过逻辑坐标放置系统节点，并用有向连线描述依赖关系。SVG 按容器宽度等比显示，不需要远程图形库。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `nodes` | `ArchitectureNode[]` | 必填 | 节点列表，`id` 必须唯一 |
| `edges` | `ArchitectureEdge[]` | `[]` | 节点之间的连线 |
| `caption` | `string` | `''` | 图形标题（图注） |
| `ariaLabel` | `string` | `''` | SVG 无障碍名称；解析顺序 `ariaLabel \|\| caption \|\| t('app.architectureDiagram.ariaLabel')`（zh `架构图` / ja `アーキテクチャ図` / en `Architecture diagram`） |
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

`x`、`y` 是节点中心坐标。连线端点会自动落在节点边界；引用不存在的节点时忽略该连线。标题和说明应保持简短，复杂架构应拆成多页。SVG 根元素带 `role="img"`，其 `aria-label` 按 `ariaLabel || caption || t('app.architectureDiagram.ariaLabel')` 取值，保证非空。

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
| `caption` | `string` | `''` | 图形标题（图注） |
| `ariaLabel` | `string` | `''` | SVG 无障碍名称；解析顺序 `ariaLabel \|\| caption \|\| t('app.sequenceDiagram.ariaLabel')`（zh `时序图` / ja `シーケンス図` / en `Sequence diagram`） |
| `width` | `number` | `1200` | SVG 逻辑宽度 |
| `messageGap` | `number` | `76` | 消息的纵向逻辑间距 |
| `showNumbers` | `boolean` | `true` | 是否在消息前显示序号 |

```ts
interface SequenceParticipant {
  id: string
  title: string
  subtitle?: string
  tone?: SemanticTone
}

interface SequenceMessage {
  from: string
  to: string
  label: string
  type?: 'sync' | 'async' | 'return'
}
```

支持同步、异步、返回和自身调用。引用不存在的参与者时忽略该消息；建议每页控制在 2～6 个参与者和少量关键消息，长文本应拆页。SVG 根元素带 `role="img"`，`aria-label` 同样按 `ariaLabel || caption || t('app.sequenceDiagram.ariaLabel')` 保证非空。

`SequenceParticipant.tone` 使用公共类型 `SemanticTone`（`'default' | 'accent' | 'warning' | 'success'`，组件内默认 `'default'`）。`SequenceDiagram` 支持 `<Slide dark>` 与工程蓝图深色页：面板、图注、文字和描边均使用 `--panel-*` 语义变量，文字为亮色，连线与对应箭头统一使用 `--diagram-edge-*` 颜色（普通消息 `--diagram-edge-stroke`，return 线及其箭头 `--diagram-edge-return`），不再出现深色底文字对比不佳的问题。蓝图主题中返回线为中性灰虚线。

### CycleDiagram

自动排列 3～5 个步骤，并用顺时针有向连线表达循环。末步会连接首步，可突出当前步骤，并在下方追加结论或提示。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `items` | `CycleStep[]` | 必填 | 按顺时针顺序排列的步骤 |
| `activeStep` | `number` | `0` | 需要强调的步骤序号，从 1 开始；`0` 表示不强调 |
| `centerLabel` | `string` | `''` | 环形中心文字 |
| `caption` | `string` | `''` | 图形标题（图注） |
| `ariaLabel` | `string` | `''` | SVG 无障碍名称；解析顺序 `ariaLabel \|\| caption \|\| t('app.cycleDiagram.ariaLabel')`（zh `循环图` / ja `サイクル図` / en `Cycle diagram`） |
| `width` | `number` | `1400` | SVG 逻辑宽度 |

```ts
interface CycleStep extends StepItem {}
```

Slots：

- 默认插槽：环形图下方的结论、提示或命令。
- `center`：自定义中心 HTML 内容；提供后覆盖 `centerLabel`。

3、4、5 个步骤分别使用三角、矩形和五边形布局。少于 3 步时开发环境输出警告并降级为横向布局，多于 5 步时警告并只显示前 5 步。文案不会自动截断，应避免节点标题和说明过长，并检查 SVG 内部是否出现重叠或裁切。支持 `<Slide dark>`，蓝图深色页中图注（`figcaption`）背景、文字与边框也一致使用深色变量。SVG 根 `role="img"` 的 `aria-label` 按 `ariaLabel || caption || t('app.cycleDiagram.ariaLabel')` 保证非空。`CycleStep` 继承 `StepItem`（`{ title: string; description?: string }`），原类型名仍导出；`activeStep` 为 1 起始高亮序号（`0` 不高亮），与 `StepReveal` 的已显现步骤数量语义不同。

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
interface FlowItem extends StepItem {}
```

按数组顺序显示带右箭头的横向流程节点。`items` 为可选 Prop（默认 `[]`）；列表 key 为 `${item.title}-${index}` 组合键，因此节点标题重复时也能正常渲染（仍建议标题简短清晰）。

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

当前样式固定为四列，文字颜色使用深色背景变量，适合放在 `<Slide dark>` 中。`items` 为可选 Prop（默认 `[]`），列表 key 为 `${item.title}-${index}` 组合键，标题重复也能正常渲染。内容超过四个阶段时，应评估拆分页面或扩展组件样式。

## 动效组件

共同约定见[组件参考索引](../components.md#动效组件共同约定)。

### StepReveal

多个步骤按顺序逐步显现，支持前进、回退和全部显现后的结论区，适用于“循环”“漏检 → 补规则”等讲解页。

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `steps` | `StepRevealStep[]` | 必填 | 步骤数组，按出现顺序排列 |
| `activeStep` | `number` | `0` | 当前已显现的步骤数，支持 `v-model:active-step`；`0` 表示全部隐藏，`steps.length` 表示全部显现（注意：`CycleDiagram`/`ProcessLayout` 的同名 prop 是 1 起始高亮序号、`0` 不高亮） |
| `keyboard` | `boolean` | `true` | 是否监听方向键、空格和 PageUp/PageDown 步进；在展示站预览或页面滚动场景可设为 `false` |
| `showControls` | `boolean` | `true` | 是否显示“上一步 / 下一步”按钮和进度 |
| `restartOnEnter` | `boolean` | `true` | `true` 时重新激活（`<KeepAlive>`）重置回挂载时的初始 `activeStep`；`false` 时保留当前内部步进进度（不回退旧 `props.activeStep`） |
| `ariaLabel` | `string` | `''` | 步骤组的无障碍名称，由页面从字典传入 |

```ts
interface StepRevealStep extends StepItem {}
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

组件通过 `defineExpose` 暴露 `next()`、`previous()` 和 `reset()`。`onMounted`（`restartOnEnter` 为 `true` 时）与公开的 `reset()` 重置目标统一为挂载时的初始 `activeStep`（组件挂载时记录的快照值），`reset()` 即回到挂载时初始 `activeStep`（若父级绑定了 `v-model:active-step` 会同步发出更新）。`restartOnEnter: false` 时 KeepAlive 重新激活保留内部当前进度，而不再强行回退到旧的 `props.activeStep`；父级后续显式修改 `activeStep` 仍由 watch 同步到内部步进。`StepRevealStep` 继承 `StepItem` 且名称继续导出。

未显现步骤保留布局占位并对辅助技术隐藏，当前最新显现的步骤带有 `aria-current="step"`。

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

- `update:progress`（`number`）：已显现的 token 数量。**仅作为事件 `@update:progress` 使用，不支持 `v-model:progress`**（组件没有 `progress` prop，写入会落入外部属性）。
- `cycle`（无载荷）：每播完一轮时触发。

Slots：

- `label`：动画区域上方的引导标签。
- 默认插槽：动画区域下方的常驻说明文字。

组件通过 `defineExpose` 暴露 `play()`、`pause()` 和 `reset()`：`play()` 从头（或暂停处）播放，`pause()` 保留进度暂停，`reset()` 回到 0 个 token（若 `autoPlay` 为 `true` 则等待 `startDelay` 后重新播放）。

`tokens` 变化（如切换语言）按当前 `autoPlay` 分流处理：`autoPlay` 为 `true` 时调用 `reset()` 重置并重新播放；`autoPlay` 为 `false` 时保持**全量静态显示**（立即显示全部 token，不会出现切换后空白）。动态切换 `autoPlay` 也有明确行为：切为 `false` 会清除计时器并立即补满进度显示全部 token，切回 `true` 则调用 `play()` 播放。页面隐藏（`visibilitychange`）时计时器暂停，回到页面后按剩余时间继续。动画区域对读屏器设为 `aria-hidden="true"`，完整句子由视觉隐藏的文本统一朗读。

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
