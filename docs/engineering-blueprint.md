# 工程蓝图（Engineering Blueprint）可选主题

工程蓝图是一套内置的课件级视觉主题：**浅色工程文档＋深色运行视图＋蓝图式技术图形**。它面向结构、流程、系统、架构、方法和实践类讲解，目标是让同一套课件在颜色、字阶、间距、组件和图示上保持一致，同时减少逐页手写样式覆盖带来的返工。

主题标识为 `engineering-blueprint`。**它是可选主题，不是默认主题**：只有课件在 `DeckDefinition` 中显式声明 `theme: 'engineering-blueprint'` 时才生效，默认主题和其他未声明该主题的课件在字体、颜色、间距和组件外观上都保持不变。

## 1. 启用主题

在自己的课件入口文件（`decks/my-course/index.ts`）中用 `defineDeck` 声明 `theme: 'engineering-blueprint'`：

```ts
import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import concept from './slides/concept'
import messages from './messages'

export const myCourse = defineDeck({
  id: 'my-course',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  theme: 'engineering-blueprint',
  messages,
  slides: [cover, concept],
})
```

新建页面组件首选放在 `slides/<id>/<PageName>Slide.vue`（与 `templates/slides/` 命名一致；`decks/blueprint` 现存页面为旧式 `slides/<id>/Slide.vue`，均显式导入了 `Slide`），对应的 `slides/<id>/index.ts` 用 `defineSlide` 定义 `id`、`component` 和按语言聚合的 `content`（基础语言包含 `title`、`section`）。页面内用 `useSlideI18n()` 的 `t('title')`、`t('subtitle')` 等相对路径取词，见[课件制作](authoring.md)。

- `DeckDefinition.theme` 的可选类型为 `DeckTheme = 'default' | 'engineering-blueprint'`（从 `core/types.ts` 导出），省略时等价于 `'default'`。
- 主题由框架统一应用到普通演示画布、演讲者视图的当前页／下一页预览、观众副屏画布：三条路径都把 `deck.theme` 传给 `SlideViewport`，最终渲染为 `.slide-canvas[data-theme='...']` 属性；三条路径渲染页面都经过 `DeckSlide`。
- 主题样式文件 `packages/core/src/styles/themes/engineering-blueprint.css` 在 `packages/core/src/createSlideCraftApp.ts` 中随 `global.css` 一起加载，离线单文件构建时一并内嵌，不依赖远程字体、CDN 或网络请求。
- 主题只改变视觉表现，不改变课件文本、讲师备注、页序、Hash 路由、多语言和翻页交互。
- 课件文案写在各页 `content` 和课件级 `messages` 中，启动时自动注册到 `decks.<deck.id>` 命名空间，与 `theme` 字段互不耦合。

### 在线预览内置示例课件

仓库内置了一套 9 页的工程蓝图示例课件，目录为 `decks/blueprint/`，完整覆盖封面、目录、章节、标准讲解、架构、对比、表格、代码和实践骨架，并提供中、日、英三份文案（每页 `content` 与 `messages.ts`）。

在线 GitHub Pages 展示站也可直接预览这 9 页骨架（无需本地服务）：打开 https://daemonwalker.github.io/SlideCraft/#/blueprint ，或在展示站左侧顶部切换到「Blueprint 主题」；支持逐页深链接（如 `#/blueprint/architecture`）与中、日、英文案切换。

开发模式下也可直接打开以下地址进入完整课件外壳预览，无需修改 `App.vue`：

```text
http://localhost:7100/?deck=blueprint
```

构建后的离线单文件同样支持 `dist/index.html?deck=blueprint`。组装入口 `app/src/main.ts` 根据 `?deck=blueprint` 选择 `blueprintDeck`（`decks/blueprint/index.ts`），调用 `createSlideCraftApp({ deck })` 后内容注册到 `decks.blueprint`，不会覆盖或混入默认示例的 `decks.demo`。正常制作正式课件时，按[课件制作](authoring.md)在 `main.ts` 中调用 `createSlideCraftApp({ deck: myCourse })` 即可，无需也不应修改 `App.vue`；预览参数只用于框架自带的这套示例。

## 2. 色彩与字阶约定

主题样式只写在 `.slide-canvas[data-theme='engineering-blueprint']` 作用域内，所有颜色、字体均通过 CSS 变量生效。编写自定义局部 HTML/SVG 时优先引用下表变量，不要另造色值。

### 2.1 基础色与 CSS 变量

| 角色 | 色值 | 对应变量／用途 |
| --- | --- | --- |
| 浅色页背景 | `#F5F7FA` | `--surface-slide`（`Slide` 默认背景） |
| 卡片背景 | `#FFFFFF` | 主题内 `Card`、对比面板、流程卡片、流程图节点背景 |
| 主文字 | `#172033` | `--ink`（标题、重要正文、表格首列） |
| 正文次级 | `#42526A` | `--ink-muted`（说明文字、卡片正文） |
| 辅助文字 | `#64748B` | `--ink-subtle`（页脚、非主要短标签） |
| 分隔线／卡片描边 | `#D9E2EC` | `--line` |
| 深色背景 | `#0B1526` | `--surface-dark`（深色页与代码窗口） |
| 深色面板 | `#122139` | `--surface-panel-dark`（深色页节点、深色标签底） |
| 深色主文字 | `#F8FAFC` | `--on-dark` |
| 深色次文字 | `#A7B4C7` | `--on-dark-muted` |
| 深色描边 | `#29405F` | `--line-dark` |

### 2.2 功能色与语义

| 功能色 | 主色 | 浅色底 | 变量 | 固定语义 |
| --- | --- | --- | --- | --- |
| 主蓝 | `#2563EB` | `#EEF4FF` | `--accent` / `--surface-accent` | 当前重点、核心流程、主决策、编号 |
| 青绿 | `#0F766E` | `#F0FDFA` | `--teal` / `--surface-teal` | 工具、外部系统、集成能力、返回数据 |
| 成功绿 | `#15803D` | `#F0FDF4` | `--success` / `--surface-success` | 已验证、通过、完成（不表示普通步骤） |
| 注意橙 | `#B45309` | `#FFF7ED` | `--warning` / `--surface-warning` | 风险、限制、人工确认、边界提醒 |
| 危险红 | `#B91C1C` | `#FEF2F2` | `--danger` / `--surface-danger` | 破坏性操作、严重错误（谨慎使用） |

深色页面上的强调蓝自动使用更亮的 `--accent-on-dark`（`#60A5FA`），语义不变。一页通常只使用“主蓝＋一种功能色”；状态不能只靠颜色区分，应配合文字标签、编号、图标或线型。蓝图作用域内先声明 5 个 `--p-*` 原色别名（`--p-blue: #2563EB`、`--p-cyan: #60A5FA`、`--p-orange: #B45309`、`--p-green: #15803D`、`--p-red: #B91C1C`），`--accent`/`--warning`/`--success`/`--danger` 分别引用 `--p-blue`/`--p-orange`/`--p-green`/`--p-red`，`--accent-on-dark` 引用 `--p-cyan`（`--teal` 固定为 `#0F766E`）。面板圆角统一为 `--radius-panel: 16px`（控件圆角 `--radius-control: 12px`）。

### 2.3 字阶（1920 × 1080 逻辑画布）

| 层级 | 字号／行高 | 字重 | 主题内对应位置 |
| --- | --- | --- | --- |
| 展示标题 | 84／1.12 | 800 | `TitleLayout` 封面主标题 |
| 章节标题 | 52／1.20 | 700 | `SectionLayout` 章节标题 |
| 页面标题 | 48／1.20 | 700 | `Slide` 的 `.slide__title`（三语言一致） |
| 卡片标题 | 30／1.35 | 700 | `Card` 标题、对比面板标题 |
| 正文 | 26／1.55 | 400 | `BulletList` 列表正文 |
| 次级文字 | 22／1.50 | 400 / 600 | `Slide` 副标题、卡片正文、结论正文、表格单元格 |
| 标签 | 18／1.40 | 600 | `eyebrow`、结论短标签、页脚标签、`TagList`、`.bp-number` |
| 代码 | 22／1.60 | 400 | `CodeBlock` 代码区 |

字重只使用 400、600、700、800。正文原则上不小于 20px，18px 只用于页脚、短标签和编号。放不下时先减少内容、调整布局或拆页，不要缩小字号硬塞。

#### 自动化字阶校验：可选 `engineering-blueprint` typography profile

蓝图字阶校验**不是默认强制规则**，不会因为声明了 `theme: 'engineering-blueprint'` 就自动开启；需要在课件的 `slidecraft.qa.config.ts`（Node 侧 QA 配置，不进生产包）中显式开启：

```ts
export default {
  typography: {
    enabled: true,
    preset: 'engineering-blueprint',
  },
}
```

也可以从 `@slidecraft/qa` 导入 `engineeringBlueprintTypographyProfile`（仅 Node/QA 脚本使用）查看参数。预设规则为 `allowedFontWeights: [400, 600, 700, 800]`、`minFontSize: 20`、`severity: 'error'`；开启后 `visual` 追加 `phase: 'typography'` pass，也可在 `slidecraft.qa.config.ts` 中继续追加自定义 `exceptions`。预设例外按类别覆盖：官方组件的 HTML 元信息（caption、版本/格式标签、文件大小、时间/分组标签等）与 SVG 内部几何标签（图注、消息标签、参与者副标题、边标签、节点次级说明、步骤编号/描述等），正文与代码正文保持 ≥20px（蓝图 `CodeBlock`/`CodeDiff` 代码区为 22px）。

- **预设 `exceptions` 完整清单**（与 `packages/qa/src/typography.ts` 当前代码一致，共 37 项）：.slide__eyebrow、.slide__duration、.slide__footer、.title-layout__eyebrow、.tag-list、.callout strong、.metric__label、.process-layout__number、.bp-number、.code-block__caption、.code-diff__caption、.code-diff__versions、.terminal-block__header、.terminal-block__exit、.config-block__header、.config-block__secret、.request-response__caption、.http-panel__label、.http-panel__method、.http-panel__duration、.http-panel__section h3、.attachment-download__meta、.image-figure__caption、.timeline__meta、.example-flow__unified-heading、.architecture-diagram figcaption、.sequence-diagram figcaption、.cycle-diagram__figure figcaption、.cycle-diagram__truncation、.sequence-diagram__message-label、.sequence-diagram__participant-subtitle、.architecture-diagram__edge-label、.architecture-diagram__node-description、.cycle-diagram__number、.cycle-diagram__description、.bp-svg-subtext、[data-font-size-exception]。
- **例外只豁免字号、绝不豁免字重**：例外匹配使用 `el.closest(selector)`，命中例外容器内部的文字也视为例外。例外内部**仍检查 `allowedFontWeights` 字重白名单 `[400, 600, 700, 800]`**，不得因放进例外而使用 500/650/900 等字重。`exceptionMinFontSize` 只作用于字号下限（不豁免字重），且**一旦设置就对全部例外生效**（包含预设 37 项例外和自定义 `exceptions`），因此官方组件的 14–18px 图形标签/caption 若被 `exceptionMinFontSize: 18` 一类配置覆盖会再次报 `typography-font-size`——除非确认所有例外字号都达标，否则不要设置 `exceptionMinFontSize`。
- **自定义元信息标签与屏幕阅读器文本**：课件自有的 18px 编号或短标签（如 `.outline-index`、`.arch-notes__index`）可给元素加 `data-font-size-exception`（已在预设例外内）或在 `typography.exceptions` 追加具体 class，不必把业务 class 写进通用预设。组件内视觉隐藏的 `.typewriter-text__sr-only` / `.step-reveal__sr-only`（`clip: rect(0,0,0,0)` 的 1×1 屏读专用文本）由扫描器按不可见元素跳过，无需手写例外。

### 2.4 面板与图形语义变量接口（`--panel-*` / `--diagram-*`）

组件的颜色不再依赖主题文件用高特异性选择器直写子元素 `fill`/`stroke`，而是统一引用一组语义 CSS 变量：

- 默认主题在 `packages/core/src/styles/global.css` 的 `.slide-canvas`（浅底默认）与 `.slide-canvas .slide--dark`（深底默认）两组作用域声明全部 40 个 `--panel-*` / `--diagram-*` 变量。
- 工程蓝图在 `packages/core/src/styles/themes/engineering-blueprint.css` 的 `.slide-canvas[data-theme='engineering-blueprint']` 与 `.slide-canvas[data-theme='engineering-blueprint'] .slide--dark` 两个对应作用域覆盖这组变量。
- **自定义主题或局部换肤优先在画布容器上改这组变量**（如 `.slide-canvas` 或自定义主题作用域），让组件和 SVG 自然继承，不要另写高特异性的子元素 `fill`/`stroke` 规则去压组件 scoped 样式。

40 个变量按用途分组如下：

| 分组 | 变量 | 控制内容 |
| --- | --- | --- |
| 面板通用（10） | `--panel-bg`、`--panel-muted-bg`、`--panel-border`、`--panel-control-border`、`--panel-caption-bg`、`--panel-accent`、`--panel-on-accent`、`--panel-active-bg`、`--panel-ink`、`--panel-muted-ink` | 图形外框、图注条背景与边框、强调色底/文字、激活底、主/次文字与次要面板底色 |
| 架构节点（12） | `--diagram-node-fill` / `--diagram-node-stroke`，以及 `client` / `database` / `cache` / `queue` / `external` 五种 `kind` 各自的 `--diagram-node-<kind>-fill` / `--diagram-node-<kind>-stroke` | `ArchitectureDiagram` 各身份节点的填充与描边（图标颜色跟随对应描边变量） |
| 时序参与者（8） | `--diagram-participant-fill` / `--diagram-participant-stroke`，以及 `accent` / `success` / `warning` 三种 `tone` 各自的 `--diagram-participant-<tone>-fill` / `--diagram-participant-<tone>-stroke` | `SequenceDiagram` 参与者盒子按 `tone` 的填充与描边 |
| 连线与箭头（4） | `--diagram-edge-stroke`、`--diagram-edge-warning`、`--diagram-edge-success`、`--diagram-edge-return` | 默认/普通连线与箭头、warning 连线、success 连线、return 返回线与箭头颜色 |
| 标签光晕（1） | `--diagram-label-halo` | 连线文字标签背后的描边/光晕底色（避免文字压线不可读） |
| 循环图（5） | `--diagram-cycle-accent`、`--diagram-cycle-card-fill`、`--diagram-cycle-card-stroke`、`--diagram-cycle-active-fill`、`--diagram-cycle-active-stroke` | 循环箭头/强调色、普通步骤卡片底与描边、激活步骤卡片底与描边 |

**SVG `<marker>` 变量作用域与箭头同色注意点**：`<marker>` 定义在 `<defs>` 内，箭头内部 `path` 的 `fill` 继承的是 `<svg>` 祖先元素上的 CSS 变量，**读不到引用它的连线元素自身的局部变量**。因此连线与对应箭头 marker 必须共享同一个变量（例如普通消息线与 `.sequence-diagram__arrow` 同用 `--diagram-edge-stroke`，return 线与 `.sequence-diagram__arrow--return` 同用 `--diagram-edge-return`），保证箭头颜色与对应连线始终一致。实现上采用多色 `<marker>`（每个颜色一个 marker）而非 `context-stroke`，以兼顾 Safari 兼容性。

完整的合并规则、扫描跳过口径、issue 字段和 `exceptionMinFontSize` 说明见 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md)；已在 `decks/blueprint` 与 `examples/external-blueprint` 实测通过。

## 3. 页面密度 `density` 与空间分配

### 3.1 `Slide` 的 `density` Prop

`Slide` 新增可选属性 `density?: 'auto' | 'low' | 'regular' | 'full'`，默认 `'auto'`。计算后的结果写入页面根元素的 `data-density` 属性（值为 `low`、`regular` 或 `full`）。

| 取值 | 行为 | 适用场景 |
| --- | --- | --- |
| `'auto'`（默认） | 根据直接子元素的实际高度之和与内容区可用高度自动判断：内容高度不超过可用高度的 78% 时按 `low` 处理，否则按 `regular` 处理；若显式传了 `content-align="start"`，直接按 `regular` 处理 | 绝大多数页面，交给框架判断 |
| `'low'` | 主内容与结论条作为一个整体，在标题和页脚之间视觉居中；页脚位置不动 | 主图／流程＋少量说明卡＋结论 |
| `'regular'` | 主体从标题下方固定 32px 处开始顶部对齐，结论条跟在主体后 32px，不被推去贴页脚 | 内容较多、代码、表格、架构图 |
| `'full'` | 同 `regular` 顶部对齐，适用于主体本身需要充分利用可用高度的页面（如高代码块） | 接近撑满的页面 |

```vue
<script setup lang="ts">
import { ArchitectureDiagram, Callout, Slide, useSlideI18n } from '@slidecraft/core'

const { t } = useSlideI18n()
</script>

<template>
  <Slide
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    footer="业务开发培训"
  >
    <ArchitectureDiagram :nodes="nodes" :edges="edges" :width="1600" :height="360" />
    <Callout :title="t('calloutLabel')">
      {{ t('callout') }}
    </Callout>
  </Slide>
</template>
```

### 3.2 让自动密度与结论条发挥作用的写法

1. **把主内容和结论条作为 `Slide` 默认插槽的直接子元素**：蓝图的 `.slide__content` 自带 `32px` 纵向 `row-gap`，主内容块和 `<Callout>` 直接并列时会保持固定 32px 间距并组成一个内容组。如果内部已经用 `<Stack>` 或 `<TwoColumn>` 包住主体，把 `<Callout>` 放在它们外层同级。
2. **页脚始终固定**：`Slide` 页脚固定在画布底部（`bottom: 36px` 内边距处），结论条跟随主内容移动，不会钉在页脚上方。
3. **避免卡片内部空洞**：蓝图主题下对比布局（`ComparisonLayout`）高度由内容自然撑开（两个面板仍保持等高），不再强制占满剩余高度。自定义页面也不要为了“撑满”给普通卡片写 `height: 100%`。
4. **默认主题不受影响**：`density` 的空间分配规则只定义在工程蓝图主题样式里。未启用本主题时，`Slide` 仍按原有 `contentAlign`（`'start' | 'center'`，默认 `'center'`）对齐。

## 4. 组件在蓝图主题下的映射

优先使用现有组件，不要为蓝图主题复制一套组件，也尽量不要在页面 `<style scoped>` 里覆盖颜色。

| 规范中的元素 | 在 SlideCraft 中的写法 | 蓝图主题自动应用的样式 |
| --- | --- | --- |
| 大卡片／容器 | `<Card>`、`<Card tone="accent \| warning \| success">` | 白底、1px 中性描边、16px 圆角、无阴影、无顶部彩条；`tone` 只在语义需要时使用 |
| 结论条 | `<Callout title="可选短标签" tone="accent \| success \| warning">一句话结论</Callout>` | 左侧 3px 标识线（蓝／绿／橙）、浅语义底色、18px 600 短标签＋22px 主文字结论，默认跟随内容 |
| 目录卡片 | `<Grid>` + `Card` 或自定义 `class="content-card"` 的 `article` | 等宽等高同结构；示例目录页使用 `.bp-number` 编号在上、标题在下 |
| 对比页 | `<ComparisonLayout>` + 两侧 `<BulletList>` | 双方等宽、等高（按较高一侧内容对齐）、相同白底描边和 30px 墨色标题，不把蓝色当作“正确” |
| 流程步骤 | `<FlowDiagram>` 或 `<ProcessLayout>` | 白底节点＋主蓝箭头；`ProcessLayout` 激活步骤用主蓝描边＋浅蓝底，去掉顶部色条 |
| 表格 | `<DataTable>` | 中性浅底表头、水平分隔线；第一列自动改为主文字 `#172033` 加粗，不强制染蓝或等宽字体 |
| 代码／终端／配置 | `<CodeBlock>`、`TerminalBlock`、`ConfigBlock`、`CodeDiff` | 统一 `#0B1526` 深色窗口和 `1px` 深色描边；`CodeBlock` 代码字号 22px／行高 1.6 |
| 封面／结束页 | `<Slide dark>` + `<TitleLayout>`（可加 `#visual`） | 深色 `#0B1526` 底、84px／800 大标题、左文右视觉结构；结束页复用封面样式形成首尾呼应 |
| 章节开始页 | `<Slide dark>` + `<SectionLayout>` | 大编号＋52px／700 标题＋26px 导语，各章节共用同一套颜色与尺寸 |
| 系统架构图 | `<ArchitectureDiagram>`（含 `<Slide dark>` 深色页） | 节点/连线/文字颜色全部由 `--diagram-*` 与 `--panel-*` 变量驱动（映射见 §4.1），蓝图只覆盖圆角、线宽、虚线、字体字号等排版属性 |
| 时序图／循环图 | `<SequenceDiagram>`、`<CycleDiagram>` | 外框与图注使用 `--panel-*`（`--radius-panel` 圆角、18px 600 图注），节点、文字与连线箭头使用 `--diagram-*`；两者在默认深色页与蓝图深色页均完整适配 |

### 4.1 架构图节点身份映射

`ArchitectureDiagram` 的 `kind` 在蓝图主题下映射到统一的图示语言（消除原主题的紫色队列节点和随意绿／橙节点）：

| `kind` | 蓝图视觉身份 | 语义建议 |
| --- | --- | --- |
| `'service'`（默认） | 主蓝节点（`#EEF4FF` 底＋`#2563EB` 描边与图标） | 核心服务、当前讲解的核心模块 |
| `'external'` | 青绿描边节点（`#F0FDFA` 底＋`#0F766E` 描边，实线） | 工具、外部系统、第三方集成能力 |
| `'client'`、`'database'`、`'cache'`、`'queue'` | 中性灰节点（`#F8FAFC` 底＋`#94A3B8` 描边） | 调用方／输入、数据存储、缓存、消息队列等通用节点 |

连线默认主蓝实线（`tone="default"`）；只有表达风险或已验证结果时才使用 `tone="warning"` / `tone="success"`。时序图的返回消息（`type: 'return'`）在蓝图内改为中性灰（`--ink-muted`）虚线，避免把“返回”误读为“验证成功”。

### 4.1.1 深色图形适配与非颜色覆盖边界

`ArchitectureDiagram`、`SequenceDiagram`、`CycleDiagram` 三个内置图形在 `<Slide dark>`（默认主题深底）和蓝图深色页（`.slide-canvas[data-theme='engineering-blueprint'] .slide--dark`）下均完整适配：

- **深底面板与图注**：外框、面板与图注条底色使用 `--panel-bg` / `--panel-caption-bg`（蓝图深色下为 `--surface-panel-dark: #122139`），边框使用 `--panel-border` / `--line-dark`（`#29405F`）。`SequenceDiagram` 修复了此前深色底文字对比不佳的问题，图注与正文统一使用亮色文字；`CycleDiagram` 在蓝图深色下的 `figcaption` 背景与边框也与面板一致为深色。
- **亮文字**：主文字用 `--panel-ink`（映射 `--on-dark: #F8FAFC`），次级说明/副标题用 `--panel-muted-ink`（映射 `--on-dark-muted: #A7B4C7`）。
- **连线与箭头始终同色**：普通/默认连线与箭头用 `--diagram-edge-stroke`（蓝图深色下映射 `--accent-on-dark`，即 `#60A5FA`）；return 线与返回箭头用 `--diagram-edge-return`（蓝图深色下映射 `--on-dark-muted`）；warning/success 分别用 `--diagram-edge-warning` / `--diagram-edge-success`。多色 `<marker>` 与连线共享同一变量，不会出现线蓝箭头白（或线亮箭头暗）的错位。
- **external 节点深色特殊配色**：蓝图深色下 `kind: 'external'` 使用 `--diagram-node-external-fill: #0e2d33` 底与 `--diagram-node-external-stroke: #2dd4bf` 青绿描边（区别于普通节点的 `--surface-panel-dark` / `#172c4d` 底），其余节点用 `--line-dark` 等深色描边变量。
- **蓝图只做非颜色排版覆盖**：对这三个图形组件本身，蓝图样式只保留圆角（`--radius-panel`）、字号/字重/字体、间距、线宽（`stroke-width`）、虚线样式（`stroke-dasharray`）等排版覆盖，颜色统一由 §2.4 的语义变量驱动，不再靠高特异性选择器直写元素 `fill` / `stroke`（§4.2 的 `.bp-svg-*` 是另供自定义 SVG 使用的辅助类，不属于组件覆盖）。

### 4.2 自定义 HTML / SVG 图形的辅助类

以下类只在启用工程蓝图主题时生效，适合放在自定义 SVG 或局部 HTML 结构中（`createSlideCraftApp.ts` 已加载样式，无需额外导入）：

| 类名 | 用途与规格 |
| --- | --- |
| `.bp-icon` | 52×52 圆角 12px 图标容器，内部 `svg` 28×28、线宽 2；中性灰底 |
| `.bp-icon--accent` / `.bp-icon--teal` / `.bp-icon--warning` | `.bp-icon` 的功能色变体（主蓝／青绿／注意橙浅底），跟随图标语义使用 |
| `.bp-number` | 18px 等宽主蓝编号标签 |
| `.bp-svg-box` | SVG 矩形节点：中性灰底、灰描边 |
| `.bp-svg-box--primary` / `.bp-svg-box--tool` / `.bp-svg-box--risk` | SVG 矩形节点变体：主蓝节点／青绿工具节点／注意橙风险节点（圆角建议 `rx="16"`） |
| `.bp-svg-edge` / `.bp-svg-edge--return` | SVG 连线：中性色实线箭头／中性色虚线返回线（自行在 `<defs>` 配置 `marker-end` 箭头） |
| `.bp-svg-text` / `.bp-svg-subtext` | SVG 文字：22px 600 墨色标题／18px 次级说明，`font-family: inherit` 继承框架字体（`.bp-svg-text` 为 22px 正文级，`.bp-svg-subtext` 为 18px SVG 次级说明、已列入预设 typography `exceptions`，仅豁免字号不豁免字重，见 §2.3） |

图标统一使用 `@lucide/vue`，同一页不混用 Emoji 或另一套图标风格。

## 5. 页面骨架与示例页对照

创建课件时按内容选择骨架，不要每页套同一个模板。下表中的骨架都可以在 `decks/blueprint/slides/<id>/` 中找到可直接参考的完整现存页面（现存组件文件名为 `Slide.vue`，已显式导入 `Slide`；新建页面请复制为 `<PageName>Slide.vue` 命名，对应文案放同页 `index.ts` 的 `content`）：

| 骨架 | 组合方式 | 示例文件（`slides/` 下） |
| --- | --- | --- |
| 封面 | `<Slide dark>` + `TitleLayout`（`tags`、`visual` 插槽） | `cover/Slide.vue` |
| 目录页 | `Grid` + 同构编号卡片（`.bp-number`）+ `Callout` | `agenda/Slide.vue` |
| 章节开始页 | `<Slide dark>` + `SectionLayout` + 简短大纲列表 | `section/Slide.vue` |
| 标准讲解页 | `FlowDiagram` 主流程 + `Grid`/`Card` 次级解释 + `Callout`（`density` 默认 `auto`） | `concept/Slide.vue` |
| 流程与架构页 | `ArchitectureDiagram` 唯一主图 + 编号说明带 + `Callout` | `architecture/Slide.vue` |
| 对比页 | `ComparisonLayout` 等宽等高双栏 + `BulletList` + 按语义选 `tone` 的 `Callout` | `comparison/Slide.vue` |
| 数据与表格页 | `DataTable` 唯一主表 + 结论条（验证通过用 `tone="success"`） | `data/Slide.vue` |
| 代码与操作页 | `TwoColumn ratio="7fr 5fr"`（左 `CodeBlock` 右步骤清单）+ `Callout` | `code/Slide.vue` |
| 实践与任务页 | `Grid` 同构任务卡（`.bp-icon`＋`.bp-number`）+ 边界提示 `Callout`（可显式 `density="low"`） | `practice/Slide.vue` |
| 结束页 | 复用封面 `<Slide dark>` + `TitleLayout`，副标题改为总结或行动号召 | 参考 `cover/Slide.vue` |

## 6. 推荐制作流程与检查清单

1. **先定内容结构**：确定章节、页序和每页要表达的目标，不让主题反向限制内容或页数。
2. **选页面骨架**：为上表中最匹配内容的骨架编写页面，每页明确唯一的主要视觉中心。
3. **组装标准组件**：优先用 `Slide`、布局组件、`Card`、`Callout`、`DataTable`、`CodeBlock` 和图形组件，文案通过 `useSlideI18n()` 的 `t()` / `computed(() => tm<T>())` 放在该页 `index.ts` 的 `content` 中；按课件 `defaultLocale`/`locales` 配置需要提供的语言即可（内置示例保留中、日、英）。
4. **控制颜色与密度**：一页主蓝＋最多一种功能色；先让 `density="auto"` 工作，确认确有需要再显式写 `low` / `regular` / `full`。
5. **执行验收**：
   - 在根目录 `npm run typecheck` 通过，并在 `app/` 执行 `npm run check && npm run build`（或 `npm run check:content -- --entry ../decks/my-course/index.ts`）。
   - 逐页查看 `1920 × 1080` 画布，无 `[SlideCraft]` 溢出警告、无红色溢出轮廓。
   - 切换本课件 `locales` 声明的语言（内置示例为中、日、英），标题保持 48px，长文本不撑破卡片或代码区。
   - 需要机器锁定本节字阶时，在 `slidecraft.qa.config.ts` 配置 `typography: { enabled: true, preset: 'engineering-blueprint' }` 并运行 `slidecraft-qa visual`（或在 `examples/external-blueprint` 直接参考已启用配置）。
   - 在系统开启 `prefers-reduced-motion` 时入场动画自动关闭（全局样式已强制降级）。
   - 对比未启用本主题时默认课件的外观无变化。

### 反模式（出现即应返工）

- 给同组卡片、目录或章节随机分配不同颜色，或用蓝色暗示“对比中更正确的一方”。
- 把结论条钉在页脚上方，与上方主内容之间留出一大块空白。
- 给普通卡片写 `height: 100%` 或固定超大高度，把页面空白变成卡片内部空白。
- 通过缩小正文或代码字号（低于 20px）来硬塞内容。
- 在页面里加装饰性顶部彩条、强阴影、霓虹发光、玻璃拟态或循环粒子动画。
- 在 `engineering-blueprint.css` 或公共组件中写入某套课件的专属文案、页面 ID 或固定页数。

## 7. 实现边界与后续演进

- 主题样式集中在 `packages/core/src/styles/themes/engineering-blueprint.css`，全部选择器以 `.slide-canvas[data-theme='engineering-blueprint']` 为前缀，优先级高于组件 scoped 样式，无需使用 `!important`。内置图形组件的颜色优先通过覆盖 `--panel-*` / `--diagram-*` 变量实现（见 §2.4），组件自定义主题时也应沿用这一变量接口。
- `DeckDefinition.theme`、`SlideViewport.theme` 和 `Slide.density` 都是可选字段；`theme` 属于 `defineDeck` 输入并自动透传到三条渲染路径，无需在页面或外壳手动拼接选择器。
- 蓝图示例目录 `decks/blueprint/` 已采用按页面聚合结构（`messages.ts`＋`slides/<id>/{Slide.vue,index.ts}`），文案运行时注册到 `decks.blueprint`；主题样式、`theme`／`density` 语义与公共导出已由 `@slidecraft/core` 包承载。可复制的公共页面模板位于仓库 `templates/slides/`（其中 `ArchitectureSlide.vue` 演示蓝图友好的主图布局，`templates/slides/index.ts` 中的 `templateExampleDeck` 演示 `theme: 'engineering-blueprint'` 搭配）。
