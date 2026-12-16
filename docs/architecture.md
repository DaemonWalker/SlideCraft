# 项目架构

## 总体结构

SlideCraft 是无后端的前端单页应用。课件由 Vue 组件组成，框架负责画布缩放、翻页、演示工具、多语言和单文件构建。

```text
DeckDefinition
  └─ SlideDefinition[] ──> 每页一个 Vue 组件
                              └─ Slide + 布局 / 内容组件

App.vue
  ├─ useDeck：当前页、进度、Hash 与浏览器标题
  ├─ SlideViewport：测量空间并缩放固定画布
  ├─ useI18n：界面和课件文案
  └─ 工具栏、导航、总览、备注、帮助与全屏
```

## 模块职责

| 路径 | 职责 |
| --- | --- |
| `app/src/main.ts` | 根据 Vite 模式选择课件或组件展示站，并加载全局样式 |
| `app/src/App.vue` | 组合演示外壳、课件、导航、弹层和快捷键 |
| `app/src/showcase/` | 组件目录、真实示例、搜索、API 与 Pages 展示界面 |
| `app/src/core/types.ts` | 定义 `DeckDefinition` 与 `SlideDefinition` |
| `app/src/core/useDeck.ts` | 当前页状态、边界约束、Hash 和文档标题 |
| `app/src/core/useReducedMotion.ts` | 响应式跟踪 `prefers-reduced-motion`，供动效组件降级使用 |
| `app/src/core/SlideViewport.vue` | 1920 × 1080 画布测量、缩放与居中 |
| `app/src/core/presenter.ts` | 多屏能力检测、全屏目标、演讲者会话和同步消息类型 |
| `app/src/core/PresenterView.vue` | 当前页、下一页、讲师备注、计时和演讲者控制 |
| `app/src/core/AudienceView.vue` | 副屏只读幻灯片、兼容模式操作条与普通全屏控制 |
| `app/src/core/Slide.vue` | 标准页面结构和内容溢出检测 |
| `app/src/components/` | 可复用布局、内容组件和语言选择器 |
| `app/src/decks/demo/` | 示例课件注册表和每页组件 |
| `app/src/i18n/index.ts` | 语言字典、共享语言状态、翻译与持久化 |
| `app/src/styles/global.css` | 主题变量、基础样式和语言排版差异 |
| `app/vite.config.ts` | 相对路径和资源内嵌的单文件构建 |
| `app/attachment-limits.ts` | 将 `?attachment` 文件转换为 Data URL，并校验单文件与总体积 |

## 课件数据与渲染

`DeckDefinition` 包含 `title`、`subtitle` 和 `slides`。每个 `SlideDefinition` 包含：

- `id`：页面唯一标识，同时用于拼接多语言路径。
- `title`、`section`、`duration`、`notes`：页面元数据。
- `component`：实际渲染的 Vue 组件。

需要注意：当前 `App.vue` 为支持语言切换，界面中的标题、章节、时长和备注实际读取 `deck.slides.<id>.*` 字典，而不是直接显示注册表字段。因此新增页面时，注册表和三份语言字典都要维护。

`App.vue` 通过动态组件渲染当前页：

```vue
<SlideViewport>
  <component :is="currentSlide.component" :key="currentSlide.id" />
</SlideViewport>
```

## 固定画布与缩放

所有页面按 1920 × 1080 的逻辑尺寸设计。`SlideViewport` 使用 `ResizeObserver` 和窗口 `resize` 事件测量可用空间：

```ts
scale = Math.max(0.01, Math.min(
  1,
  availableWidth / 1920,
  availableHeight / 1080,
))
```

外层 `slide-frame` 使用缩放后的实际宽高参与布局，内层 `slide-canvas` 保持 1920 × 1080，并通过 `transform: scale(...)` 从左上角缩放。这样可以同时满足：

- 小窗口完整等比缩小，不改变页面内部布局。
- 大窗口最多显示为 1:1，并居中留空。
- 可用空间已扣除工具栏、导航和舞台内边距。
- 全屏时隐藏工具栏、导航和进度条，并移除舞台内边距。

`Slide` 会比较内容的滚动尺寸和可见尺寸。检测到溢出时设置 `data-overflow` 并显示轮廓；开发环境还会输出 `[SlideCraft]` 警告。

## 导航状态

`useDeck` 将当前页保存为响应式索引，并提供 `goTo`、`next`、`previous`、`progress` 等状态和方法。

- Hash 格式为 `#/<从 1 开始的页码>`。
- 无效或越界页码会被限制在有效范围内；无法识别的 Hash 从第一页开始。
- 翻页使用 `history.replaceState` 更新 Hash。
- 监听 `hashchange`，支持外部修改 Hash 后同步页面。
- 浏览器标题由两位页码、当前页标题和课件标题组成，语言切换后会更新。

键盘、按钮、总览和触屏手势都复用同一组导航方法。图片预览等原生 `dialog` 打开时，页面级快捷键会让位于弹层交互。

## 演讲者模式与多屏同步

`App.vue` 通过 `getScreenDetails` 和 `BroadcastChannel` 做能力检测；不支持这些能力的浏览器不显示演讲者入口，普通演示行为不变。

在 Chrome／Edge 中点击“演讲者”后，框架按以下顺序初始化：

1. 请求多屏窗口管理权限，并选择当前屏幕作为演讲者屏幕、另一块屏幕作为观众屏幕。
2. 当前窗口切换为 `AudienceView`，通过 `requestFullscreen({ screen })` 在观众屏幕全屏。
3. 利用同一次用户激活，在原演讲者屏幕打开带独立 `session` 参数的 `PresenterView`。
4. 两个窗口通过会话专属的 `BroadcastChannel` 握手，之后以演讲者窗口的当前页和语言为准同步观众窗口。

自动路径不要调换第 2、3 步。Window Management 规范允许“指定屏幕全屏后紧接着打开另一屏弹窗”共享一次用户激活；提前调用 `window.open()` 可能消耗激活，导致后续全屏请求失败。

首次请求前会通过 Permissions API 检查 `window-management` 权限状态。如果状态为 `prompt`，授权完成后会提示用户再次点击“演讲者”，不再继续发起容易因用户激活已消耗而失败的跨屏全屏请求；第二次点击使用已保存的权限继续自动布局。Permissions API 不支持该权限查询时，保留原有自动路径与兼容模式回退。

演讲者视图提供当前页、下一页、讲师备注、本地当前时间、总用时、按页累计的讲述时间、语言切换和翻页控制。三个时间复用同一个秒级更新源；当前时间通过 `Date.toLocaleTimeString` 按当前界面语言格式化。页面切换时将当前页实际经过的毫秒数累加到以幻灯片 `id` 为键的记录中，返回该页后继续计时。当前只同步页码与语言，不同步页面组件内部的逐步显现、图片预览等局部交互状态。

权限或自动跨屏全屏失败时，`startManualPresenter` 会清理本次未完成的会话，创建新 `session` 并尝试兼容双窗口模式：

1. 当前窗口仍切换为 `AudienceView`，但不请求跨屏全屏。
2. 打开不指定屏幕坐标的演讲者弹窗，并通过同样的 `BroadcastChannel` 协议握手。
3. `presenterManual` 控制 `AudienceView` 显示兼容模式操作条；用户手动移动窗口后调用普通 `requestFullscreen()`，进入全屏后操作条隐藏。

兼容模式仍依赖弹窗和 `BroadcastChannel`，只移除 Window Management 权限与自动跨屏定位要求。浏览器完全没有这些能力时，仍按能力检测结果隐藏入口或回退普通演示。

没有可用副屏、演讲者窗口被拦截或握手超时时，框架会关闭本次创建的窗口、退出全屏、清理通道并用 `window.alert` 提示，然后回到普通演示。未检测到副屏时，提示会要求检查系统是否使用“扩展”而非“复制／镜像”模式。退出演讲者模式，或在观众窗口处于全屏时按 `Esc`，也会执行会话清理。

## 多语言状态

`i18n/index.ts` 中的模块级 `ref` 在所有组件间共享当前语言。语言变化会：

1. 更新 `<html lang>`。
2. 尝试写入 `localStorage` 的 `slidecraft-locale`。
3. 触发使用翻译函数的组件重新渲染。
4. 通过 `App.vue` 中的监听器更新浏览器标题。

字符串缺失时回退到中文；本地存储不可用不会阻止语言切换。详见[多语言](internationalization.md)。

## 单文件构建

`vite.config.ts` 使用 `vite-plugin-singlefile`，并设置：

- `base: './'`：生成相对资源路径。
- `assetsInlineLimit: 100_000_000`：内嵌构建资源。
- `cssCodeSplit: false`：合并 CSS。
- `inlineDynamicImports: true`：内联动态导入。

构建结果写入 `app/dist/index.html`。该交付方式要求课件资源在构建时导入，不能依赖运行时读取本地文件。详见[构建与交付](deployment.md)。
