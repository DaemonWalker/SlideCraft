# 组件参考

所有公共组件（含 `Slide`、`SlideViewport`、`LanguagePicker` 和全部布局、内容组件）与相关类型都从 `@slidecraft/core` 公共入口导出：

```ts
import { Slide, TwoColumn, Card, BulletList } from '@slidecraft/core'
import type { ComparisonMetric, ArchitectureNode } from '@slidecraft/core'
```

源码位于 `packages/core/src/components/` 与 `packages/core/src/core/Slide.vue`，`packages/core/src/index.ts` 统一导出组件与 Props/数据接口类型。外部独立课件、`decks/*` 和 `templates/slides/` 都只使用包公共入口，禁止深引组件 `.vue` 文件路径。

本页是索引；查询具体 Props、Slots 或事件时只打开对应类别子文档：

| 类别 | 组件 | 参考文档 |
| --- | --- | --- |
| 核心页面组件（3） | `Slide`、`SlideViewport`、`LanguagePicker` | [核心页面与布局组件](components/core-and-layouts.md) |
| 布局组件（8） | `TwoColumn`、`Grid`、`Stack`、`TitleLayout`、`SectionLayout`、`ComparisonLayout`、`ProcessLayout`、`TabPanel` | [核心页面与布局组件](components/core-and-layouts.md) |
| 文本与信息组件（5） | `BulletList`、`TagList`、`Metric`、`Card`、`Callout` | [内容与媒体数据组件](components/content-media.md) |
| 媒体与数据组件（10） | `AttachmentDownload`、`CodeBlock`、`ExampleFlow`、`DataHighlight`、`CodeDiff`、`TerminalBlock`、`ConfigBlock`、`RequestResponse`、`ImageFigure`、`DataTable` | [内容与媒体数据组件](components/content-media.md) |
| 图形组件（5） | `ArchitectureDiagram`、`SequenceDiagram`、`CycleDiagram`、`FlowDiagram`、`Timeline` | [图形与动效组件](components/diagrams-motion.md) |
| 动效组件（2） | `StepReveal`、`TypewriterText` | [图形与动效组件](components/diagrams-motion.md) |

## 动效组件共同约定

`StepReveal` 和 `TypewriterText` 的具体 Props/Events 见[图形与动效组件](components/diagrams-motion.md)，两者共同遵循：

- **按页面挂载实例播放**：框架的每个 `DeckSlide` 内以 `<component :is="slide.component" :key="slide.id" />` 渲染页面（普通演示只挂载当前页，演讲者视图在当前页和下一页各自的 `DeckSlide` 上下文中分别挂载）。普通演示切走页面即卸载，再进入会重新挂载并从头播放；若未来框架引入 `<KeepAlive>`，组件会按 `onActivated` / `onDeactivated` 语义恢复或暂停。
- **减少动态效果降级**：系统开启 `prefers-reduced-motion: reduce` 时直接全量静态显示，不启动 JS 计时器、不播放过渡动画，并隐藏步进控件或光标。
- **深浅色与离线**：复用 `global.css` 主题变量，支持 `<Slide dark>`，不依赖远程资源。

## 维护与使用约定

- [在线组件库](https://daemonwalker.github.io/SlideCraft/)提供布局与内容组件的真实预览和示例代码。
- 新增或修改公共组件时，同步维护 `packages/core/src/components/index.ts`（新类型也在 `src/index.ts` 导出）、`app/src/showcase/catalog.ts`、`ComponentExample.vue`、`packages/core/src/i18n/showcase.ts` 字典，以及本索引或对应子文档。
- 颜色和字体优先引用 `packages/core/src/styles/global.css` 主题变量；间距数值 Props 默认按 px 处理，不传带单位字符串。
- 列表、表格和流程数组若来自字典，用 `computed(() => tm<T>(path))`；语言与回退细节见[多语言](internationalization.md)。
- 组件不满足设计时可在页面内写局部 HTML/CSS，或新增通用组件并从 `packages/core/src/components/index.ts` 导出。
