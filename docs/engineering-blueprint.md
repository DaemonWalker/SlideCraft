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

页面组件放在 `slides/<id>/Slide.vue`，对应的 `slides/<id>/index.ts` 用 `defineSlide` 定义 `id`、`component` 和按语言聚合的 `content`（基础语言包含 `title`、`section`）。页面内用 `useSlideI18n()` 的 `t('title')`、`t('subtitle')` 等相对路径取词，见[课件制作](authoring.md)。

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

深色页面上的强调蓝自动使用更亮的 `--accent-on-dark`（`#60A5FA`），语义不变。一页通常只使用“主蓝＋一种功能色”；状态不能只靠颜色区分，应配合文字标签、编号、图标或线型。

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

也可以从 `@slidecraft/qa` 导入 `engineeringBlueprintTypographyProfile`（仅 QA/Node 脚本使用，不要在页面组件或入口 import QA）查看其具体参数。它固定对应本节规范：

- `allowedFontWeights: [400, 600, 700, 800]`，`minFontSize: 20`（读取 computed 逻辑 CSS px），默认 `severity: 'error'`；开启后 `slidecraft-qa visual` 自动执行 `phase: 'typography'` 独立 pass（也可 `--typography`/`--no-typography` 临时覆盖开关），违规规则为 `typography-font-weight` / `typography-font-size`（可用 `rules` 调整 severity），超规时非零退出。
- 18px 例外用**语义选择器** `exceptions` 表达，且例外元素内部仍检查允许字重：`.slide__eyebrow`、`.slide__duration`、`.slide__footer`（页脚及其内部文本）、`.title-layout__eyebrow`、`.tag-list`、`.callout strong`（结论短标签）、`.metric__label`、`.process-layout__number`、`.bp-number`、`.code-block__caption`、三类图表 `figcaption`、`.sequence-diagram__message-label` 以及通用标记属性 `[data-font-size-exception]`。
- **自定义编号/短标签**：页面里另有 18px 的编号或短标签（如蓝图示例 `.outline-index`、`.arch-notes__index`，示例源码已加此属性）时，给该元素加 `data-font-size-exception` 属性即可被语义例外识别，无需把课件专属 class 写进 profile；也可在 `config.typography.exceptions` 追加自定义语义选择器（追加合并，不会覆盖掉 profile 内置例外）。
- **SVG 组件内部次级说明的明确边界**：`ArchitectureDiagram` 内置 SVG 节点次级说明类 `.architecture-diagram__node-description` 是组件固定的 `14px / 400` 图形内部标签（不是页面正文或通用标签，直接放大到 18px 会溢出节点图形）。profile 如实把这一个明确的组件内部图形标签类列入 `exceptions`，而不放宽普通 HTML/SVG 正文或自定义 SVG 文字的 20px 下限（自定义 SVG 正文/标签请按 §4.2 使用 22px / 18px 的 `.bp-svg-text` / `.bp-svg-subtext`）。若配置了 `typography.exceptionMinFontSize` 还可对例外区域再设统一字号下限（profile 默认不设该值）。
- 扫描跳过不可见元素与 `data-qa-ignore`/`aria-hidden`，嵌套同文本去重只报最具体元素，报告含 `pageId`、`locale`、`selector`、实际字重与字号。
- 实测验证：对 `decks/blueprint` 在 `zh-CN`、`ja`、`en` 三语言 × 9 页（27 个组合）运行启用该 profile 的 `visual`，结果 0 `error` / 0 `warning` 全部通过；示例也复制在外部独立工程 `examples/external-blueprint/` 中默认启用并通过了全套 `check:visual`。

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

### 4.1 架构图节点身份映射

`ArchitectureDiagram` 的 `kind` 在蓝图主题下映射到统一的图示语言（消除原主题的紫色队列节点和随意绿／橙节点）：

| `kind` | 蓝图视觉身份 | 语义建议 |
| --- | --- | --- |
| `'service'`（默认） | 主蓝节点（`#EEF4FF` 底＋`#2563EB` 描边与图标） | 核心服务、当前讲解的核心模块 |
| `'external'` | 青绿描边节点（`#F0FDFA` 底＋`#0F766E` 描边，实线） | 工具、外部系统、第三方集成能力 |
| `'client'`、`'database'`、`'cache'`、`'queue'` | 中性灰节点（`#F8FAFC` 底＋`#94A3B8` 描边） | 调用方／输入、数据存储、缓存、消息队列等通用节点 |

连线默认主蓝实线（`tone="default"`）；只有表达风险或已验证结果时才使用 `tone="warning"` / `tone="success"`。时序图的返回消息（`type: 'return'`）在蓝图内改为中性灰虚线，避免把“返回”误读为“验证成功”。深色页中的图节点自动切换为深色面板配色。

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
| `.bp-svg-text` / `.bp-svg-subtext` | SVG 文字：22px 600 墨色标题／18px 次级说明，`font-family: inherit` 继承框架字体 |

图标统一使用 `@lucide/vue`，同一页不混用 Emoji 或另一套图标风格。

## 5. 页面骨架与示例页对照

创建课件时按内容选择骨架，不要每页套同一个模板。下表中的骨架都可以在 `decks/blueprint/slides/<id>/` 中找到可直接参考的完整页面（组件为 `Slide.vue`，对应文案与同页 `index.ts` 的 `content`）：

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
   - 切换中、日、英三种语言，标题保持 48px，长文本不撑破卡片或代码区。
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

- 主题样式集中在 `packages/core/src/styles/themes/engineering-blueprint.css`，全部选择器以 `.slide-canvas[data-theme='engineering-blueprint']` 为前缀，优先级高于组件 scoped 样式，无需使用 `!important`。
- `DeckDefinition.theme`、`SlideViewport.theme` 和 `Slide.density` 都是可选字段；`theme` 属于 `defineDeck` 输入并自动透传到三条渲染路径，无需在页面或外壳手动拼接选择器。
- 蓝图示例目录 `decks/blueprint/` 已采用按页面聚合结构（`messages.ts`＋`slides/<id>/{Slide.vue,index.ts}`），文案运行时注册到 `decks.blueprint`；主题样式、`theme`／`density` 语义与公共导出已由 `@slidecraft/core` 包承载。可复制的公共页面模板位于仓库 `templates/slides/`（其中 `ArchitectureSlide.vue` 演示蓝图友好的主图布局，`templates/slides/index.ts` 中的 `templateExampleDeck` 演示 `theme: 'engineering-blueprint'` 搭配）。
