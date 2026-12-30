# 框架与课件分离改造方案

> 状态：已被整合替代（仅作历史背景保留）。请优先按 [SlideCraft AI Coding 开发友好改造方案](ai-coding-friendly-plan.md) 实施；其中不引入 JSON 页面描述、不采用按语言分散的三份大字典、不强制课件三语言齐全、QA 不进入生产 HTML。新方案的阶段 1、2、3、4、5 已完成（阶段 4 建立了独立 Node 侧 QA 包 `@slidecraft/qa`，阶段 5 落地了 `sheets` 缩略拼图、可选 `typography` 与蓝图 profile、`probes` 测量基线、`snapshot`/`verify-snapshot` 内容保真快照、图片预览/触屏冒烟增强及 `examples/external-blueprint` 独立工程与 `file:` 升级演练；多屏演讲者实机项保留人工验收）（运行时与公共组件已抽取到 `packages/core` 的 `@slidecraft/core` 源码导出包，示例课件外移至 `decks/demo` 与 `decks/blueprint`，公共模板位于 `templates/slides`）：`App.vue` 只接收 `deck` prop，`messageRoot` 已删除，demo 与 blueprint 已迁移到按页面聚合的 `defineSlide` `content` 与 `useSlideI18n()`，并提供 `check:content` 脚本。下文旧接口示意仅作历史记录，勿直接照搬。

## 1. 背景与问题

SlideCraft 当前将演示框架、组件、示例课件和课件字典放在同一个 `app/src/` 中。制作或更换课件时，通常需要同时修改：

- `app/src/App.vue`：直接导入 `demoDeck`，并在导航、演讲者模式、总览和浏览器标题等逻辑中使用它。
- `app/src/i18n/index.ts`：同时保存框架界面字典和当前课件的 `deck` 字典。
- `app/src/assets/`：公共资源和课件资源没有明确的包边界。
- `app/src/main.ts`：目前只负责选择普通课件或组件展示站，还没有独立的课件组装入口。

因此，课件修改与上游框架修改会触碰相同文件。即使双方修改的是不同业务内容，`git pull`、合并或拣选上游提交时仍可能产生冲突。

## 2. 改造目标

### 2.1 核心目标

1. 框架只依赖抽象的 `DeckDefinition`，不导入任何具体课件。
2. 课件页面、文案、图片、附件和页面顺序均由课件包自己维护。
3. 在独立课件仓库中新增或修改页面时，不需要修改框架仓库。
4. 上游功能通过明确的依赖版本升级引入，不再把上游源码直接合并进课件源码。
5. 保留现有 Vue 组件、三语言、演讲者模式和单文件离线交付能力。
6. 不要求发布到公共 npm，先支持本地 `file:` 依赖。

### 2.2 非目标

首阶段不做以下事情：

- 不把所有页面强制改写成 JSON。
- 不开发可视化课件编辑器。
- 不支持运行时从网络或本地文件系统动态加载课件。
- 不在一个应用实例中同时切换多套课件。
- 不立即发布公共 npm 包，也不引入私有 registry。
- 不改变固定 1920 × 1080 画布和现有交付文件形式。

## 3. 总体决策

采用 **“Vue 课件包为主，JSON 标准页面为辅”** 的混合方式。

- 演示外壳、导航、缩放、演讲者模式、公共组件和框架字典属于 SlideCraft。
- 每套课件是一个独立包，导出统一的 `DeckDefinition`。
- 普通页面继续使用 Vue SFC，保留 Slots、局部样式和交互能力。
- 对结构稳定、重复度高的页面，后续增加受约束的 JSON 模板。
- 首版只提供一个 `@slidecraft/core` 包，同时导出运行时和组件，避免过早维护多个相互依赖的包版本。

需要特别注意：**减少冲突的关键是消除共享文件和明确代码所有权，而不是文件格式本身。** 如果所有课件仍共同修改一个全局 JSON，冲突依然会发生。

## 4. 目标结构

### 4.1 框架仓库

```text
SlideCraft/
├─ packages/
│  └─ core/
│     ├─ package.json
│     └─ src/
│        ├─ index.ts                 # 公共 API
│        ├─ createSlideCraftApp.ts   # 应用创建与课件注册
│        ├─ App.vue                  # 只接收抽象 deck
│        ├─ core/                    # 画布、导航、演讲者模式与类型
│        ├─ components/              # 布局、内容和语言选择组件
│        ├─ i18n/                    # app、showcase 字典与注册机制
│        ├─ styles/                  # 全局主题和基础样式
│        └─ showcase/                # 可继续留在框架仓库
└─ decks/
   └─ demo/                          # 示例课件，同时作为公共 API 的消费者
      ├─ index.ts
      ├─ slides/
      ├─ messages/
      └─ assets/
```

`showcase/` 是否进入 `@slidecraft/core` 的运行时产物可在实施时进一步收窄。组件展示站是框架开发工具，不应被普通课件构建强制加载。

### 4.2 独立课件仓库

```text
order-api-training/
├─ src/
│  ├─ main.ts                       # 创建 SlideCraft 应用
│  ├─ deck/
│  │  ├─ index.ts                   # defineDeck、页面顺序
│  │  ├─ slides/                    # 自定义 Vue 页面
│  │  ├─ content/                   # 可选 JSON 页面
│  │  ├─ messages/
│  │  │  ├─ zh-CN.ts
│  │  │  ├─ ja.ts
│  │  │  ├─ en.ts
│  │  │  └─ index.ts
│  │  └─ assets/                    # 图片、SVG、附件
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts
```

课件最终仍构建为一个可直接离线打开的 `dist/index.html`。

## 5. 公共接口设计

### 5.1 课件定义

保留当前 `DeckDefinition` 和 `SlideDefinition` 的基本思想，但移除对固定全局 `deck` 字典的依赖。

目标形态示例：

```ts
import type { Component } from 'vue'

export interface SlideDefinition {
  id: string
  component: Component
}

export interface DeckDefinition {
  id: string
  messages: DeckMessages
  slides: SlideDefinition[]
}
```

页面的 `title`、`section`、`duration` 和 `notes` 统一从该课件自己的字典读取。若保留注册表中的非本地化字段作为回退，应明确优先级，避免继续维护两份容易不一致的元数据。

约束：

- `deck.id` 在同一应用内唯一。
- `slide.id` 在当前课件内唯一。
- 两者都不允许包含 `.`，因为现有多语言路径以 `.` 分段。
- 首版仍要求 `slides` 非空，保持当前导航和进度计算的前置条件。
- 首版一次只注册一套课件，不为未来多课件切换增加额外状态层。

### 5.2 课件入口

```ts
import { defineDeck } from '@slidecraft/core'
import OrderApiSlide from './slides/OrderApiSlide.vue'
import messages from './messages'

export default defineDeck({
  id: 'order-api-training',
  messages,
  slides: [
    {
      id: 'order-api',
      component: OrderApiSlide,
    },
  ],
})
```

`defineDeck()` 首版可以主要负责类型推断和基础校验，例如空页面、重复 `id` 和缺少语言字典。校验规则应固定且可测试，不在其中加入页面渲染逻辑。

### 5.3 应用入口

框架提供：

```ts
createSlideCraftApp({
  deck,
  mount: '#app',
})
```

独立课件的 `src/main.ts`：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import '@slidecraft/core/style.css'
import deck from './deck'

createSlideCraftApp({ deck })
```

内部职责：

1. 注册课件字典。
2. 以 `deck` 作为 `App.vue` 的输入。
3. 创建并挂载 Vue 应用。
4. 保证演讲者窗口和观众窗口使用同一个课件入口。

### 5.4 框架公共 API

首版至少导出：

- `createSlideCraftApp()`、`defineDeck()`。
- `DeckDefinition`、`SlideDefinition`、`Locale` 等公共类型。
- `Slide`、`SlideViewport` 中课件确实需要使用的部分。
- 现有布局与内容组件。
- `useI18n()`，以及面向课件的取词辅助函数。
- 全局样式入口。
- 离线构建所需的 Vite 配置辅助能力和 `?attachment` 支持。

课件不得再通过 `../../../core`、`../../../components` 等相对路径深入框架内部。未被公共入口导出的模块视为内部实现，可以后续重构而不承诺兼容。

## 6. 多语言拆分

### 6.1 字典归属

框架仓库只维护：

```text
app
showcase
```

课件包维护：

```text
title
subtitle
slides.<slide id>.title
slides.<slide id>.section
slides.<slide id>.duration
slides.<slide id>.notes
slides.<slide id>.<页面自定义文案>
```

注册后放入独立命名空间：

```text
decks.<deck id>.title
decks.<deck id>.slides.<slide id>.title
```

例如：

```text
decks.order-api-training.slides.order-api.title
```

### 6.2 注册与读取

启动时调用课件字典注册函数，将其合并到响应式消息表。`App.vue` 根据当前 `deck.id` 构造路径，不再硬编码 `deck.title` 或 `deck.slides`。

可以为课件提供辅助函数，减少重复拼接：

```ts
const { t, tm } = useDeckI18n('order-api-training')
```

现有行为需要保留：

- 当前语言缺失时回退到中文。
- `t()` 处理字符串，`tm()` 处理数组和对象。
- `tm()` 在 `script setup` 中继续通过 `computed()` 使用。
- 语言切换后更新浏览器标题、总览、备注和演讲者窗口。
- 语言选择继续持久化到 `localStorage`。

### 6.3 示例课件迁移

将当前三份语言字典中的 `deck` 节点完整移动到 `decks/demo/messages/`，并把示例页面中的取词路径切换到 `decks.demo` 命名空间。迁移时只做结构和路径变化，不顺带改写课件文案，便于逐页对比。

## 7. 资源与构建

### 7.1 资源归属

- 框架组件自身使用的资源留在框架包。
- 只有示例课件使用的图片和附件移到 `decks/demo/assets/`。
- 独立课件资源放在自己的 `src/deck/assets/`。
- 移动资源前先检索全部引用，避免误移展示站或其他组件共用的文件。

资源继续通过 ES Module 导入。JSON 中如需引用资源，应先由课件入口静态导入并建立映射，不能在离线 HTML 中通过运行时 `fetch()` 读取相邻文件。

### 7.2 单文件构建

保留：

- `base: './'`。
- `vite-plugin-singlefile`。
- CSS 合并和资源内嵌。
- 动态导入内联。
- `?attachment` 的 Base64 转换与体积预算。

框架可以提供 `defineSlideCraftConfig()`，封装公共 Vite 配置；课件只覆盖确有必要的服务器端口和构建选项。这样可避免每个课件复制并逐渐偏离附件处理及单文件配置。

### 7.3 包依赖原则

- `vue` 使用 `peerDependencies`，确保运行时只有一个 Vue 实例。
- 框架直接使用的其他依赖应明确声明，不能依赖课件项目偶然安装。
- 首个版本可以优先验证源码入口能否被课件 Vite 正常编译；若改为预构建 `dist`，必须同时验证 `.vue`、样式、类型声明和 `?attachment` 的完整链路。
- 课件仓库提交锁文件，保证交付可复现。

## 8. 依赖与发布策略

使用 npm dependency 不等于发布到 npmjs.com。

### 8.1 第一阶段：本地路径依赖

```json
{
  "dependencies": {
    "@slidecraft/core": "file:../SlideCraft/packages/core"
  }
}
```

适合验证包边界和本地联调。缺点是依赖两个仓库的相对位置，不作为长期多人分发方案。

### 8.2 第二阶段：Git 版本依赖

当框架仓库具备可安装的包结构后，可以按标签或提交引入：

```json
{
  "dependencies": {
    "@slidecraft/core": "github:daemonwalker/SlideCraft#v0.2.0"
  }
}
```

如果框架包不在 Git 仓库根目录，实施时需要确认所选安装方式对子目录包的支持；不能假设上述写法会自动定位 `packages/core`。必要时使用 npm workspaces 根包、发布压缩包或私有 registry。

私有 Git 仓库需要开发机和 CI 配置读取权限。

### 8.3 可选阶段：压缩包或私有 registry

- 内网或固定交付可使用 `npm pack` 生成的 `.tgz`。
- 使用者和课件较多时，再考虑 GitHub Packages、Nexus 或 Verdaccio。
- 只有确需公开分发时才发布公共 npm。

### 8.4 上游升级流程

1. 框架仓库发布一个明确版本或 Git 标签。
2. 课件仓库单独修改依赖版本和锁文件。
3. 执行类型检查、展示检查和离线构建。
4. 检查升级说明中的破坏性变更。
5. 验收通过后再提交课件仓库。

不再把上游源码直接 `git pull` 到课件工作区。依赖升级仍可能暴露 API 不兼容，但这类问题应通过版本和类型检查暴露，而不是表现为课件内容文件的合并冲突。

## 9. JSON 页面的可选扩展

JSON 改造放在包边界稳定之后，不作为解耦前提。

### 9.1 使用范围

优先支持结构稳定的模板，例如：

- 标题加要点。
- 双栏图文。
- 代码加说明。
- 指标卡片。
- 简单表格或流程。

复杂动画、特殊 SVG、页面内部交互和非常规布局继续使用 Vue SFC。

### 9.2 推荐形式

```json
{
  "id": "order-api-summary",
  "template": "BulletSlide",
  "messageKey": "order-api-summary"
}
```

课件入口静态导入 JSON，并由注册表把 `template` 映射到框架维护的 Vue 组件。页面文案仍位于课件的多语言字典中。

### 9.3 约束

- 使用受控模板注册表，不允许 JSON 任意指定全局组件或执行表达式。
- 每种模板定义明确的数据结构和校验规则。
- 构建时发现未知模板、重复 `id`、缺少文案或无效 Props 应直接失败。
- 不设计通用事件语言，不还原完整 Vue 模板语法。
- 始终保留自定义 Vue 页面作为扩展出口。

## 10. 分阶段实施计划

每个阶段单独提交、单独验证，避免一次性大规模移动文件后难以定位回归。

### 阶段一：解除 `App.vue` 对具体课件的依赖

修改：

1. 给 `App.vue` 增加 `deck` 输入。
2. 将全部 `demoDeck` 引用替换为该输入。
3. 将硬编码的 `deck.*` 取词路径改为由当前课件命名空间生成。
4. 新增 `createSlideCraftApp()`。
5. 由 `main.ts` 导入 `demoDeck` 并传给应用入口；展示站分支保持原行为。

阶段完成标准：

- `App.vue` 中不存在具体课件导入。
- 当前示例课件仍以原顺序、原内容运行。
- 演讲者窗口、观众窗口与普通窗口行为不变。

### 阶段二：拆出示例课件字典与资源

修改：

1. 新建 `decks/demo/messages/`，迁移三语言 `deck` 字典。
2. 框架 `i18n/index.ts` 只保留框架字典和注册机制。
3. 示例页面改用课件命名空间。
4. 将仅供示例使用的资源迁入 `decks/demo/assets/`。
5. 更新资源导入和附件导入路径。

阶段完成标准：

- 框架公共字典不包含示例业务文案。
- 示例课件可以只通过自身目录和框架公共 API 被理解。
- 三语言正文、备注、总览和浏览器标题无缺失。

### 阶段三：形成 `@slidecraft/core` 包边界

修改：

1. 建立包入口、包清单和公共导出。
2. 将示例课件中的所有框架深层相对导入替换为公共 API 导入。
3. 明确 Vue peer dependency 和其他依赖。
4. 抽取可复用的 Vite 配置和附件处理入口。
5. 确保组件展示站仍能独立开发和构建。

阶段完成标准：

- 示例课件不访问框架内部路径。
- 类型检查能捕获公共接口误用。
- 普通课件和展示站构建均成功。

### 阶段四：验证独立课件仓库

新建一个最小外部课件，只包含封面、一个标准内容页和一个自定义 Vue 页面：

1. 通过 `file:` 引入 `@slidecraft/core`。
2. 使用自己的字典、图片和附件。
3. 独立执行开发、类型检查和离线构建。
4. 修改课件页面，确认框架仓库没有任何文件变化。
5. 修改框架版本并重新安装依赖，验证升级流程。

阶段完成标准：

- 独立课件不依赖框架仓库中的课件文件。
- 删除或替换外部课件不会影响框架自身示例和展示站。
- 外部课件可通过 `file://` 离线打开。

### 阶段五：按需增加 JSON 模板

只有在页面重复度证明有必要时实施：

1. 先实现一种高频模板和对应 schema。
2. 在示例课件中选择一个简单页面试点。
3. 完成构建时校验和三语言检查。
4. 根据实际维护成本决定是否扩展更多模板。

## 11. 验证方案

### 11.1 每阶段最低验证

在框架项目执行：

```bash
cd app
npm run build
npm run build:pages
```

包目录调整后，命令位置以新的包结构为准，但类型检查、普通课件构建和展示站构建都必须保留。

人工检查：

- 示例课件全部页面内容、顺序和样式无明显变化。
- 中文、日文、英文的正文、标题、章节、时长和备注正确。
- 上一页、下一页、首页、末页、总览跳转和 `#/页码` 正常。
- 语言菜单、帮助、图片预览和焦点交互正常。
- 小窗口等比缩放、全屏进入和退出正常。
- 演讲者模式双屏同步、兼容模式和错误回退正常。
- 控制台无新增错误和 `[SlideCraft]` 溢出警告。

### 11.2 离线交付验证

- 直接以 `file://` 打开新生成的 `dist/index.html`。
- 断网后逐页检查文字、SVG、图片、图标和附件。
- 验证附件大小预算和超限构建失败仍有效。
- 检查 HTML 文件大小和打开速度。
- 不覆盖根目录现有的 MuleSoft 交付文件。

### 11.3 独立边界验证

最终必须满足：

- 框架源码中搜索不到具体业务课件的导入和文案。
- `App.vue` 不包含 `demoDeck` 或固定 `deck.*` 命名空间。
- 外部课件不通过相对路径导入框架内部模块。
- 新增课件页面只需修改课件仓库。
- 使用同一框架版本可以重复得到可运行的离线构建。
- 上游只修改框架文件时，课件内容文件不参与合并。

## 12. 兼容性与风险控制

| 风险 | 控制措施 |
| --- | --- |
| 拆包后出现多个 Vue 实例 | 将 Vue 声明为 peer dependency，并检查依赖树 |
| 公共组件升级破坏课件 | 使用语义化版本、升级说明、类型检查和课件回归 |
| 全局样式加载顺序变化 | 固定样式公共入口，在普通课件和展示站分别检查 |
| 资源移动后离线丢失 | 静态导入并执行 `file://` 断网验收 |
| `?attachment` 在独立课件失效 | 将插件和体积限制纳入共享构建配置并做超限测试 |
| 字典键迁移遗漏 | 保留中文回退，同时检查三语言是否出现原始路径或中英混杂 |
| 动态导入影响单文件产物 | 保持构建时静态分析能力，并验证 `inlineDynamicImports` |
| JSON 演化为复杂模板语言 | 限制模板注册表和 Props，不为任意交互扩展表达式 |
| 本地路径依赖不适合多人协作 | 边界稳定后切换到 Git 标签、压缩包或私有 registry |

## 13. 文档同步清单

实施各阶段时同步更新：

- `README.md`：项目结构、快速开始和当前边界。
- `docs/architecture.md`：课件注入、字典注册和包依赖关系。
- `docs/authoring.md`：不再通过修改 `App.vue` 启用课件。
- `docs/internationalization.md`：课件字典归属与命名空间。
- `docs/deployment.md`：独立课件构建和离线验收命令。
- `docs/development.md`：公共 API、依赖升级和验证要求。
- `AGENTS.md`：仅在文档导航发生变化时调整。

## 14. 最终验收定义

满足以下条件后，才认为“框架与课件分离”完成：

1. 框架只暴露稳定的课件契约，不拥有业务课件内容。
2. 课件包自包含页面、文案、资源和顺序。
3. 至少一个外部最小课件通过 `file:` 依赖成功构建并离线运行。
4. 制作课件不再需要修改 `App.vue` 或框架公共字典。
5. 上游升级通过修改依赖版本完成，而不是合并整套源码。
6. 现有示例课件、组件展示站和演讲者模式无功能回归。
7. JSON 只作为可选模板能力，不影响自定义 Vue 页面。

## 15. 推荐落地顺序

优先完成阶段一和阶段二。这两步在不引入包发布和跨仓库构建复杂度的情况下，就能消除目前最主要的共享文件冲突。

随后通过阶段三、四验证真正的依赖边界。JSON 模板最后按实际需求实施，不把“全部 JSON 化”作为拆分成功的前提。
