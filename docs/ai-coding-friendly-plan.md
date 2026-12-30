# SlideCraft AI Coding 开发友好改造方案

> 状态：阶段 1–5 已完成（阶段 5 P1 增强与外部独立工程试用已落地并实测通过；多屏演讲者模式的 Window Management 权限、真实副屏同步、指定屏幕全屏与用户激活限制仍按有头/实机人工清单另行验收，不声称已被无头自动化覆盖）。
>
> 本文与 `docs/courseware-separation-plan.md` 的关系：本文保留“框架与课件通过依赖分离”的主线，但替代其中与本文不一致的细节。特别地：本文**不引入 JSON 页面描述**、**不采用按语言分散的三份课件总字典作为最终组织形式**、**不强制课件具备中日英三种语言**、**不让 QA 代码进入生产 HTML**。

## 0. 给实施 Agent 的直接指令

如果你是在新对话中读取本文档：

1. 先阅读当前工作区的 `AGENTS.md`，再阅读与当前阶段有关的 `README.md`、`docs/development.md`、`docs/architecture.md`、`docs/authoring.md`、`docs/internationalization.md`、`docs/deployment.md`。本文不替代仓库中的强制规范。
2. 实施前执行 `git status`，识别工作区已有改动。**不得 reset、checkout 或清理不属于本任务的修改。** 当前仓库可能已经包含未提交的工程蓝图主题、示例课件和文档改动，必须在它们基础上演进。
3. 如果用户没有指定阶段，从第一个尚未完成的阶段开始；一次对话默认只完成一个阶段并充分验证，不为了“做完整个方案”而跳过验收。
4. 不执行 `git commit`、`git push`，除非用户在当前对话明确授权。
5. 不要用字符串猜测当前代码状态；以实际文件为准。本文中的路径和接口是目标契约，现有同名文件可以先迁移再补导出。
6. 每个阶段都必须能独立构建。发现设计需要在两阶段之间调整时，优先做小范围可兼容调整，并同步更新本文。
7. 修改代码后更新受影响文档。只有用户可见文案新增或变更时才修改相应语言字典；不要因为改结构而重写课件原文。
8. 不使用公共 npm 发布作为前置条件。优先支持本地 `file:` 依赖和独立课件目录验证。

## 1. 已确认的决策（不可在实施中悄悄改回）

### 1.1 页面与内容

- **完全抛弃 JSON 页面描述**：不使用 JSON 表示页面、组件树、模板名或 Props，不做 JSON 页面渲染器、模板注册表或 JSON Schema 页面校验。
- 页面结构与交互使用 **Vue SFC**。
- 页面本地化内容使用 **TypeScript 对象**，按页面与组件放在同一目录。
- 普通页面优先组合公共组件；特殊页面可以直接写 HTML、CSS、SVG 和局部交互。
- JSON 仍可用于 `package.json`、QA 报告和测量基线等工具数据，这不属于 JSON 页面描述。

### 1.2 多语言

- 框架继续提供中、日、英等语言能力和界面插槽，但**具体课件不必须三种语言齐全**。
- 课件通过 `defaultLocale` 声明基础语言和主要回退语言；通过可选 `locales` 声明本课件启用并需要巡检的语言。
- `locales` 未提供时，检查范围默认为 `[defaultLocale]`。
- 允许课件只启用 `zh-CN`。
- 允许某页直接写固定中英文案；切换语言后正文不变不是 QA 错误。
- 只校验课件实际提供语言的内容结构，不要求各语言键集合完全相同，不要求补齐 `ja` 或 `en`。
- 课件内容缺失时回退到课件 `defaultLocale`；框架工具栏、按钮等界面文案仍使用框架自己的语言字典和回退规则。

### 1.3 主题与组件

- 保留 `DeckDefinition.theme`，保留现有 `'default' | 'engineering-blueprint'`。
- 保留 `Slide` 当前 `density?: 'auto' | 'low' | 'regular' | 'full'` 的语义，不改成外部蓝图项目的 `low / medium / high`。
- 工程蓝图 CSS 继续由框架提供并按 `.slide-canvas[data-theme='engineering-blueprint']` 作用域隔离。
- 不把某个具体课件的 CSS 变量映射、选择器覆盖或字体白名单全局套到所有主题。

### 1.4 包与交付

- 运行时与组件最终归入 `@slidecraft/core`。
- QA 工具归入独立的 `@slidecraft/qa`，只在 Node.js 中运行。
- 核心包不依赖 QA 包；QA 包通过浏览器 URL 访问课件，不通过运行时 import 进入课件。
- 不要求发布到公共 npm。先支持本地 `file:` 依赖；稳定后可用 Git 标签或私有 registry。

### 1.5 API 升级兼容

- 包边界分离不能消除所有 API 不兼容，只能把问题从源码合并冲突转为显式依赖升级、类型检查、迁移说明和回归失败。
- 框架采用语义化版本意识处理公共 API；破坏性变更提供迁移说明，能保留兼容层时优先保留。
- 不在文档或提交说明中承诺“升级后课件代码完全不用改”。

## 2. 当前代码基线与必须保留的已有能力

以下是编写本文时观察到的基线。实施前仍需重新读取文件：

- `app/src/App.vue` 当前导入 `demoDeck` 和 `blueprintDeck`，用 `?deck=blueprint` 选择预览课件，并计算 `activeDeck`、`deckMessageRoot`。
- `App.vue` 已把 `activeDeck.theme` 传给普通画布、演讲者视图和观众视图，并把 `deckMessageRoot` 传给演讲者视图。
- `app/src/core/types.ts` 已有 `DeckTheme`、`SlideDensity`、`theme?: DeckTheme`。
- `app/src/core/Slide.vue` 已有 `density`、`contentAlign` 等能力，以及 `data-overflow`、溢出测量和主题相关行为。
- `app/src/i18n/index.ts` 当前直接 import `blueprintDeckMessages`，并在三种语言顶层放入 `blueprintDeck`；默认示例仍在 `deck`。
- `app/src/main.ts` 当前加载全局样式和 `engineering-blueprint.css`，并按 `showcase` 模式选择根组件。
- 工程蓝图文档、示例和样式可能仍处于未提交状态，它们是必须保留的用户工作成果。
- 根目录已有独立交付 HTML，不要用新构建结果覆盖它们。

## 3. 目标架构

### 3.1 总体边界

```text
框架运行时（进入离线 HTML）
├─ 演示外壳、画布、导航、演讲者模式
├─ Slide、布局与内容组件、LanguagePicker
├─ 默认主题与工程蓝图主题样式
├─ i18n 引擎与框架界面字典
└─ 公共 defineDeck / defineSlide / useSlideI18n / createSlideCraftApp

课件（由课件目录或独立课件包提供）
├─ 页面顺序与元数据
├─ 页面 Vue SFC 与局部样式
├─ 按页面聚合的 TS 多语言内容
└─ 图片、SVG 与附件

QA（绝不进入离线 HTML）
├─ @slidecraft/qa Node CLI
├─ playwright-core + 本机 Edge
├─ Vite Node API 临时服务器
└─ 外部截图、测量、基线与报告目录
```

### 3.2 最终包结构

```text
SlideCraft/
├─ package.json                     # private，npm workspaces 根（app、packages/*、decks/*）与统一脚本
├─ package-lock.json                # 唯一锁文件（.npmrc 在根目录指定 registry）
├─ packages/
│  ├─ core/
│  │  ├─ package.json               # @slidecraft/core（0.1.0，源码导出）
│  │  ├─ tsconfig.json              # vue-tsc --noEmit 自身 typecheck
│  │  ├─ README.md
│  │  └─ src/
│  │     ├─ index.ts                # 公共导出（唯一公共入口）
│  │     ├─ vite.ts                 # ./vite 子路径：导出 attachmentLimits / AttachmentLimitsOptions
│  │     ├─ attachment-limits.ts    # 附件大小校验与 Data URL 转换插件
│  │     ├─ env.d.ts                # .vue / ?attachment / vite/client 声明
│  │     ├─ createSlideCraftApp.ts
│  │     ├─ App.vue
│  │     ├─ core/                   # types、define、Slide、SlideViewport、useDeck、presenter 等
│  │     ├─ components/             # 含 LanguagePicker.vue、index.ts、layout/、content/
│  │     ├─ i18n/                   # 框架字典 app/showcase、decks 注册根与 SSR 守卫
│  │     ├─ styles/                 # global.css 与 themes/engineering-blueprint.css
│  │     └─ runtime/                # DeckSlide.vue、useSlideI18n.ts、slideContext.ts
│  └─ qa/                           # 阶段 4 已建立（@slidecraft/qa，Node-only 源码可执行包）
│     ├─ package.json               # @slidecraft/qa，含 bin 声明
│     ├─ src/                       # Node-only TS 源码
│     └─ fixtures/                  # 最小外部课件测试夹具，可按需建立
├─ decks/
│  ├─ demo/                         # 默认示例课件（slidecraft-deck-demo，含 assets/）
│  └─ blueprint/                    # 工程蓝图示例课件（slidecraft-deck-blueprint）
├─ templates/
│  └─ slides/                       # 7 个公共模板 SFC + 同名 .ts 内容定义示例 + index.ts
├─ examples/
│  └─ external-minimal/             # 独立于根 workspaces 的真实 file: 依赖外部最小课件示例
└─ app/                             # 框架开发外壳、开发组装层 main.ts 与 showcase 构建入口
```

`@slidecraft/core` 的 `peerDependencies` 声明 `vue`（`^3.5.13`）；`@lucide/vue` 声明在 `dependencies`。当前第一阶段采用**源码导出**：`exports["."]` 指向 `./src/index.ts`（导出 `.ts` 与 `.vue` 源文件），不建预构建 `dist`，修改源码即时生效；消费方 Vite 必须配置 `@vitejs/plugin-vue` 和 `resolve.dedupe: ['vue']`（仓库内部 workspace 的 `app` 同时 dedupe `@lucide/vue`；**独立 `file:` 外部课件只 dedupe `'vue'`**，阶段 4 实测外部目录强 dedupe `@lucide/vue` 会因 npm 符号链接提升位置解析失败）确保只有一个 Vue 实例。`vue` 在根 `node_modules` 只有一份提升安装，锁文件统一在根目录维护。后续若改为预构建 `dist`，必须重新验证类型声明、样式、SVG 和 `?attachment`。

## 4. 最终课件目录与接口契约

### 4.1 按页面聚合

```text
src/deck/
├─ index.ts                         # defineDeck、theme、locales、slides 顺序
├─ messages.ts                      # 课件级 title、subtitle 等多语言内容
├─ slides/
│  └─ order-api/
│     ├─ Slide.vue
│     └─ index.ts                   # defineSlide：id、component、content
└─ assets/
   └─ flow.svg
```

图片、附件尽量放在课件目录内部。只有多个课件或框架本身共用的资源才进入框架公共资源目录。

### 4.2 目标类型

以下是契约示意，实施时可按 TypeScript 严格模式调整写法，但不得改变语义：

```ts
import type { Component } from 'vue'

export type MessageValue =
  | string
  | number
  | boolean
  | MessageValue[]
  | { [key: string]: MessageValue }

export type Locale = 'zh-CN' | 'ja' | 'en'
export type LocaleMessages<T> = Partial<Record<Locale, T>>

export interface SlideContent {
  title: string
  section: string
  duration?: string
  notes?: string
  [key: string]: unknown
}

export interface SlideDefinition {
  id: string
  component: Component
  content: LocaleMessages<SlideContent>
}

export interface DeckDefinition {
  id: string
  theme?: DeckTheme
  defaultLocale?: Locale
  locales?: Locale[]
  messages: LocaleMessages<{
    title: string
    subtitle?: string
    [key: string]: unknown
  }>
  slides: SlideDefinition[]
}
```

约束：

- `id`、`slide.id` 在各自范围内唯一，非空，不含 `.`。
- `defaultLocale` 默认 `'zh-CN'`；如果提供 `locales`，必须包含 `defaultLocale`。
- `locales` 当前元素仍来自框架支持的 `Locale`；课件只写 `zh-CN` 即可，不需要扩语言。
- 基础语言的每个页面 `content` 必须有 `title` 和 `section`；`duration` 和 `notes` 可省略，界面按现有空值逻辑处理。
- 非基础语言对象只校验实际提供的字段，不要求与基础语言键集合一致。
- `messages` 中基础语言的课件 `title` 必填。
- 旧 `SlideDefinition.title / section / duration / notes` 不再作为第二份必须维护的数据源。框架导航、总览、备注和文档标题统一读取注册后的课件内容。迁移时不得因删掉旧字段而丢失页面元数据。

`defineDeck()` 和 `defineSlide()` 使用泛型保留 `content` 的字面类型与 TS 推导，避免 `tm<T>()` 完全靠人工断言。深度校验放在 `check:content`，不要把类型体操写得错误信息难懂。

### 4.3 页面定义示例

```ts
import { defineSlide } from '@slidecraft/core'
import SlideComponent from './Slide.vue'

export default defineSlide({
  id: 'order-api',
  component: SlideComponent,
  content: {
    'zh-CN': {
      title: '订单查询 API',
      section: '核心流程',
      duration: '5 分钟',
      notes: '介绍订单查询的请求与响应。',
      bullets: ['接收请求', '查询数据', '组装响应'],
    },
  },
})
```

`content` 内允许对象和数组等结构化数据，但整个文件是 TS 模块，不是 JSON 页面 DSL。

课件入口：

```ts
import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import orderApi from './slides/order-api'

export default defineDeck({
  id: 'order-api-training',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  theme: 'engineering-blueprint',
  messages: {
    'zh-CN': {
      title: '订单 API 培训',
      subtitle: '从请求到响应',
    },
  },
  slides: [cover, orderApi],
})
```

### 4.4 页面内取词

新增 `useSlideI18n()`，返回 `{ t, tm }`，路径相对于当前页面的本地化 `content`：

```ts
const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
```

实现要求：

1. 框架提供统一的内部页面渲染包装器（实现名 `DeckSlide`，位于 `packages/core/src/runtime/DeckSlide.vue`，props 为 `{ deck: DeckDefinition; slide: SlideDefinition }`），通过 Vue `provide/inject` 提供当前 `deck.id`、`slide.id` 和 `defaultLocale`，不输出额外 DOM 包裹元素并负责输出 `data-slide-id`；`AudienceView` 因此接收 `deck` prop。
2. 普通演示、演讲者视图当前页／下一页、观众视图都使用同一包装路径，不能只改 `App.vue` 后导致演讲者窗口内容路径不一致。
3. `useSlideI18n().t()` 的读取顺序为：当前 `locale` 的页面字段 → 当前课件 `defaultLocale` 的页面字段 → 明确失败标记或开发警告。不能继续写死回退 `'zh-CN'`。
4. `App.vue` 的标题、章节、时长、备注读取也通过统一的课件消息读取函数使用 `defaultLocale` 回退。框架界面 `app.*` 继续使用现有全局回退规则。
5. 如果页面在包装器之外使用 `useSlideI18n()`，抛出带明确说明的错误。
6. 课件启动时把字典注册到 `decks.<deck.id>` 命名空间；`App.vue` 不再使用写死的 `'deck'` 或 `'blueprintDeck'`。
7. 字典在应用挂载前完成注册；保持现有 `t()`、`tm()`、语言持久化和 `html.lang` 更新行为。
8. 一次应用实例仍只加载一套课件。`?deck=blueprint` 的内置预览选择逻辑移出 `App.vue`，由框架开发入口在调用 `createSlideCraftApp()` 前决定导入哪套示例。

### 4.5 应用入口

框架提供：

```ts
createSlideCraftApp({
  deck,
  mount: '#app',
})
```

它负责加载框架样式（`global.css` 与 `engineering-blueprint.css`）、在传入 `deck` 时调用 `registerDeckMessages(deck)` 并挂载只接收 `deck` prop 的 `App.vue`（`App.vue` 不 import 任何 `decks/*`）。`CreateSlideCraftAppOptions` 另提供可选 `rootComponent?: Component` 供开发组装层覆盖根组件；core 内部不再判断 `import.meta.env.MODE === 'showcase'`，也不 import `ShowcaseApp`（阶段 3 调整）。

独立课件的 `src/main.ts` 类似：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import deck from './deck'

createSlideCraftApp({ deck })
```

框架开发入口 `app/src/main.ts` 保留 demo／blueprint（`?deck=blueprint`）预览与 showcase 选择：showcase 模式下动态 `import('./showcase/ShowcaseApp.vue')` 后调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })`，普通模式调用 `createSlideCraftApp({ deck })`。这些组装逻辑只存在于 `app/src/main.ts`，不进入 core 或通用 `App.vue` 的依赖关系。

## 五、页面模板与组件发现

不引入 JSON 后，标准页面的一致性通过 **Vue 模板文件和公共组件** 提供。

在框架中维护一组可复制的普通 Vue SFC 模板，例如：

```text
templates/slides/
├─ CoverSlide.vue
├─ BulletSlide.vue
├─ TwoColumnSlide.vue
├─ CodeExplainSlide.vue
├─ DataTableSlide.vue
├─ ArchitectureSlide.vue
└─ CustomSlide.vue
```

模板要求：

- 就是普通 Vue SFC，不需要运行时注册或 `template` 字符串名映射；
- 可以作为展示站真实示例或示例课件的来源，避免文档示例与实现漂移；
- 覆盖现有 `theme` 和 `density` 的正确用法；
- 给出对应的页面 `index.ts` 内容定义示例；
- 工程蓝图示例继续使用 `auto / low / regular / full`，不另造密度枚举。

框架公共入口至少导出：

- `createSlideCraftApp`、`defineDeck`、`defineSlide`；
- `DeckDefinition`、`SlideDefinition`、`DeckTheme`、`SlideDensity` 等公共类型；
- `Slide`、布局与内容组件、课件需要的辅助组件；
- `useSlideI18n`、必要的 `useI18n` 接口。

课件不得继续通过 `../../../core/...`、`../../../components/...` 深入框架内部。展示站可以保留开发仓库内部导入，但最好也改用公共入口以验证导出完整性。

## 六、课件内容静态与运行时检查

### 6.1 `check:content` 的范围

`@slidecraft/qa` 提供 `content` 检查。为了能加载包含 Vue SFC 的课件入口，优先利用 Vite Node API 创建临时 server，并使用 `server.ssrLoadModule()` 加载指定课件入口，再在 `finally` 中关闭 server；不要用 Node 直接 `import()` `.vue`。

> 阶段 2 落地与 SSR 兼容说明：当前可复用核心为 `app/scripts/content-check.mjs`（导出 `checkDeckContent`、`validateDeckDefinition`、`createContentCheckServer`、`formatContentIssue` 等，纯校验与 Vite 加载分离，阶段 4 可直接迁移或包装进 `@slidecraft/qa`），CLI 为 `app/scripts/check-content.mjs`（`--entry` 可重复，无 `--entry` 时默认 `src/decks/demo/index.ts`）。临时 server 使用 `configFile: false`、`appType: 'custom'`、`plugins: [attachmentLimits(), vue()]`、`optimizeDeps: { noDiscovery: true, include: [] }`（避免关闭时依赖预扫描 esbuild 竞态报错）和 `server: { host: '127.0.0.1', port: 0, hmr: false }`，`finally` 中 `await server.close()`。`i18n/index.ts` 已对 `window`/`document` 增加 SSR 守卫（无浏览器全局时跳过存储与 `<html lang>` 副作用），因此 `ssrLoadModule` 可在 Node 中加载含页面的完整模块图；静态 `density` 校验通过 SFC 编译组件的 `__file` 读取源码中的 `<Slide density="...">` 字面量。**阶段 3 更新**：core 代码已迁至 `packages/core/src/`，`attachmentLimits` 由 `content-check.mjs` 直接从 `@slidecraft/core/vite` 导入；默认无参数时同时检查 `decks/demo/index.ts` 和 `decks/blueprint/index.ts`（`--entry` 可重复指定任意入口）；server 默认 `root` 为仓库根并设置 `server.fs.allow: [REPO_ROOT]`，保留 `resolve.dedupe: ['vue']`，`ssrLoadModule('@slidecraft/core')` 与 `ssrLoadModule(课件绝对入口)` 均正常且共用同一 Vue 实例。**阶段 4 迁移说明**：内容检查核心已迁入 `packages/qa/src/content-check.ts`（导出同名函数与常量），命令逻辑在 `packages/qa/src/commands/content.ts` 的 `runContentCommand` / `runContentCli`（`slidecraft-qa content`），根 `check:content`、`app` `check:content` 与外部课件 `check:content` 统一走该实现；`app/scripts/content-check.mjs`、`app/scripts/check-content.mjs` 保留为兼容包装/再导出，原有测试无需改动并通过。

检查：

- `slides` 非空；
- `deck.id` 与所有 `slide.id` 合法且不重复；
- `defaultLocale` 和 `locales` 合法，且 `locales` 包含 `defaultLocale`；
- 基础语言 `messages.title`、每个页面 `title`、`section` 存在且为字符串；
- 已提供其他语言中的字段类型符合公共内容规则；
- 页面 `component` 有效；
- 所有导入的图片、SVG 和附件由构建解析成功；
- 主题名和 `density` 取值合法。

不检查：

- 是否缺 `ja` 或 `en`；
- 不同语言字段键集合是否完全一致；
- 固定文案在不同语言模式下是否变化；
- 翻译质量。

错误信息必须包含文件、页面 ID、语言、字段路径和修复建议。硬失败返回非零退出码。

## 七、QA 包设计与生产 HTML 绝对隔离

### 7.1 硬性规则

以下规则是验收条件，不是建议：

1. `@slidecraft/core` 的 `package.json` 不得依赖 `@slidecraft/qa`、`playwright`、`playwright-core`。
2. `App.vue`、`main.ts`（生产课件入口）、`Deck` 页面组件和全局样式不得 import QA 包或 QA 配置。
3. QA 包的运行时依赖由其自己的 `package.json` 声明；禁止使用指向外部 `.qa/node_modules` 的绝对路径 `createRequire`。
4. QA 工具通过 `http://...` 或 `file://...` URL 在 Edge 中操作课件。它与 core 之间如需共享类型，只能 `import type`。
5. QA 配置放 `slidecraft.qa.config.ts`，只能由 QA CLI 在 Node 中加载，不能被 `src/deck/index.ts` 或 `src/main.ts` 引用。
6. QA 输出目录默认 `.slidecraft-qa/`，加入 `.gitignore`。不得放入 `src/assets/`、`public/` 或课件 import 链。
7. QA 专用 CSS、截图、报告、测量基线不进入 core 全局样式和课件资源。
8. QA Bridge 如确需存在，只允许开发环境安装：`import.meta.env.DEV` 分支内动态加载。实施时必须检查生产 bundle 模块图确认它已被消除，不能只靠源码条件判断。

### 7.2 运行时允许保留的最小测试契约

生产 HTML 中可以保留极少量稳定属性：

- 画布：`data-slidecraft-canvas`；
- 当前页容器：`data-slide-id`（放入口便于 QA 读取）；
- 根或外壳上的当前语言（或继续读 `document.documentElement.lang`）；
- 页数可通过课件配置或只读 DOM 属性提供，避免硬编码和解析脆弱文本；
- 现有 `data-overflow`。

语言选择器选项建议增加稳定的 `data-locale` 属性，这本身也是无障碍和组件定位语义的一部分。页数、页码计数若已有 DOM 结构，可补充稳定 `data-testid` 或专用属性，不要让 QA 依赖 footer `<strong>` 的位置。

> 阶段 4 落地补充：core 已保留并新增极少量纯静态契约属性（合计不足 500 字节 HTML 增量）：画布 `data-slidecraft-canvas`、`DeckSlide` 透传的 `data-slide-id`、`LanguagePicker` 选项已有的 `data-locale` 与触发器 `role="combobox"`/`aria-expanded`、`.app-shell` 上的 `data-locales`（`deck.locales ?? [defaultLocale]` 逗号分隔）/`data-default-locale`/`data-slide-count`、工具栏与翻页按钮的 `data-action`、页码计数器的 `data-testid="slide-counter"`。**未实现任何 QA Bridge**（生产与开发均无 `installQaBridge`），语言巡检通过干净 Context 预置 `slidecraft-locale` 存储并核对 `<html lang>`，必要时回退真实 `LanguagePicker` UI 点击。

### 7.3 模块图验证

官方 QA 或构建测试必须自动检查生产构建模块图。可通过构建时测试插件读取 Rollup chunk 的 `modules` 或 `this.getModuleIds()`，断言最终模块不包含：

- `packages/qa/` 或 `@slidecraft/qa`；
- `playwright` / `playwright-core`；
- `installQaBridge` 或 QA 配置模块；
- `slidecraft.qa.config`；
- QA fixtures。

同时检查 `dist/index.html` 不包含专用 QA Bridge 标记字符串或 Playwright 特征字符串。字符串检查作为补充，模块图检查才是主依据。

### 7.4 体积验收

- 记录改造前基线 `dist/index.html` 原始字节数和 gzip 后字节数（gzip 只用于比较，交付仍是原始 HTML）。
- 只增加稳定 `data-*` 属性时，HTML 只应有几处属性字节的微小增长。
- 新增整套 QA 包、报告、截图工具后，用一个不引用 QA 的构建对照，确认生产 HTML 不含 QA 模块且不出现非预期体积跃升。
- 如果发现模块被打入，不得用“Tree Shaking 应该会处理”结案；必须修正依赖边并重新验证。

## 八、官方 QA 功能范围

### 8.1 工具与浏览器

- 使用 `playwright-core` 驱动本机 Microsoft Edge。
- 优先使用 `chromium.launch({ channel: 'msedge', headless: true })`，或使用明确的 Edge 可执行文件路径。
- 支持通过参数或环境变量覆盖 Edge 路径；找不到浏览器时输出清晰安装／配置提示。
- 默认 `headless: true`；支持 `--headed` 和 `--base-url` 参数。
- 浏览器 `Context` 按语言或隔离需求复用与创建，不为每一页启动浏览器。
- 输出目录默认 `.slidecraft-qa/`，支持 CLI 覆盖。

### 8.2 页面截图与视觉走查

`slidecraft-qa visual` 默认：

- 使用固定拍摄视口，保证 1920 × 1080 画布 1:1；若走 capture CSS，确保隐藏工具栏后画布仍严格 1920 × 1080。
- 只截带 `data-slidecraft-canvas` 的画布元素，避免工具栏、导航和缩放留边。
- 页面通过公开 Hash `#/<n>` 跳转，顺带验证 Hash 导航。
- 每次跳页后等待目标页 ID 和 Vue 渲染完成，不只依赖固定 sleep。
- 页数与顺序自动从当前课件读取，不写死 46 或 9。
- 截图命名为稳定、可追溯的文件，例如带页码和页面 ID。

`report.json` 至少包含：

- 运行参数、开始／结束时间和整体通过状态；
- 检查的 `locales`；
- 每页、每语言的溢出与异常结果；
- 失败项 severity、rule、pageId、pageIndex、locale、phase、message；
- 对应截图相对路径；
- 控制台问题的页面／语言上下文。

截图只保存路径到 JSON 和终端，不把 Base64 输出到终端或报告。

### 8.3 缩略拼图（P1 可选）

为减少 AI 逐张读图成本，可提供 `sheets` 命令，把单页 PNG 缩略后按 2×3 或 4 页拼接。

- 使用 Node 图像处理依赖，由 QA 包自己声明，不要求 Python/Pillow。
- 拼图只用于内部走查，不是交付物。
- 默认不被 `check:visual` 强制生成，支持显式开启。

### 8.4 统一 `settlePage()` 动画稳定等待

视觉截图、布局测量、离线测量必须共用一个实现，禁止某条路径单独 `await document.getAnimations().finished` 而无超时。

`settlePage()` 必须：

1. 等待 Vue 更新（开发 Bridge 可用时）或至少一个渲染周期。
2. 等待 `document.fonts.ready`（存在该 API 时）。
3. 等待关键图片加载或 `decode()` 完成，单个失败记录到报告而不是永久挂起。
4. 枚举 `document.getAnimations()`，跳过 `iterations === Infinity` 的无限动画；有限动画 `a.finished.catch()` 带统一超时。
5. 总超时建议 2～3.5 秒，单次等待宁可记录超时警告也不能卡死整轮。
6. 再等待两个 `requestAnimationFrame`，保证布局稳定。

`prefers-reduced-motion` 检查是独立 pass：

- 使用 `page.emulateMedia({ reducedMotion: 'reduce' })`。
- 遍历课件页面或配置指定页面，不固定 `[1,3,9,...]`。
- 检查 `data-overflow` 和应该可见的文字是否仍为 `opacity: 0`。
- 允许通过配置或 `data-qa-ignore` 排除交互步骤中有意隐藏的元素。
- 第一版可默认作为明确报告项；测试夹具负向用例必须能验证它能发现问题。

### 8.5 逻辑坐标与通用溢出

抽取逻辑坐标工具，将浏览器 `getBoundingClientRect()` 结果转换为画布 1920 × 1080 坐标：

- 以画布 rect 为原点；
- `scale = canvasRect.width / 1920`；
- 处理 `scale` 为 0 或元素不存在的情况；
- 报告 top／left／width／height／right／bottom 和超出像素；
- 结果保留合理小数位，基线比较使用容差。

默认硬失败包括：

- `data-overflow`（沿用 `Slide` 的现有语义）；
- 页面 `pageerror`；
- `[SlideCraft]` 溢出警告；
- 明确图片加载失败；
- 离线外部 HTTP／HTTPS 请求；
- 冒烟测试中的确定性交互失败。

通用 DOM 越界测量容易误报，实施时遵守：

- 不只检查非 absolute 元素；需要按语义筛选文本、图片或交互元素。
- 父子元素同时越界时去重，优先报告最外层有代表性的问题元素。
- 装饰背景、全出血元素和特殊 SVG 节点可通过 `data-qa-allow-overflow` 或配置排除。
- 不默认把水平 20px 内边距规则套给所有主题。
- 自定义页脚重叠、密度和间距检查使用可选规则或页面探针。

不复活原脚本里空操作的“文本裁切检查”。除非真正实现并写好正反向用例，否则不要在文档或报告中声称它已检查 `overflow:hidden` 文本裁切。

### 8.6 按课件配置语言巡检

语言列表从运行时课件配置或根节点只读属性获取：

```ts
const locales = deck.locales ?? [deck.defaultLocale]
```

- 只遍历这些语言。
- 固定文案在不同语言模式下保持不变不报错。
- 批量巡检可通过开发 Bridge 的 `setLocale()` 快速切换，并等待 `document.documentElement.lang` 和内容更新。
- 语言选择器 UI 的真实点击与键盘打开由独立冒烟测试验证。
- 语言选项不通过 `nth(0/1/2)` 猜测顺序，通过 `data-locale` 定位。
- 检查前使用干净 Context 或清理存储，避免 `slidecraft-locale` 残留影响结果；访问 `localStorage` 时捕获受限环境异常。

### 8.7 框架交互冒烟测试

`slidecraft-qa smoke` 或 `test:framework` 集中验证框架能力，与每套课件的页面巡检分开：

- ArrowLeft／ArrowRight／Home／End 后 Hash 与当前页状态；
- 总览、讲师备注、帮助打开和 Escape 关闭；
- 全屏进入与退出，分别记录原生 `fullscreenElement` 和框架全屏状态，不混成一个含义不清的断言；
- 1280 × 800 等小视口下逻辑画布比例接近 16:9 且无错误溢出；
- 语言选择器 `focus()`、Enter、方向键、Escape 和可见状态；
- 图片预览在页面上存在可放大图片时自动执行打开、关闭与焦点检查；
- 页序、页数和末页边界。

断言必须基于可观察语义：

- `dialog[open]`；
- Playwright `isVisible()`；
- `aria-expanded`；
- `document.documentElement.lang`；
- 稳定页面 ID。

禁止使用宽泛的 `[class*="overview"]` 判断总览已打开，禁止用 DOM 中存在 `.language-picker__option` 判断菜单可见。

触屏手势已在阶段 5 补上自动模拟测试：`smoke` 用独立 `hasTouch` Context 的 CDP `Input.dispatchTouchEvent` 验证 core `.deck-stage` 的水平滑动翻页及 60px / 1.3 倍纵向比例阈值负向，并有拦截触摸事件的非零退出探针；图片预览亦覆盖 Escape、关闭按钮与焦点归还（无图记 skipped info）。多屏 Window Management 权限、双屏同步、真实副屏弹窗、全屏权限和用户激活限制保留为有头浏览器或实机人工验收，不声称无头测试已完全覆盖。

### 8.8 离线验证

`slidecraft-qa offline` 默认测试已构建的单文件，或直接由 `npm run check:offline` 先执行 `npm run build:offline` 再调用它：

- 使用全新 Context，`offline: true`。
- 直接打开 `file:///.../dist/index.html`。
- 主动拦截 HTTP／HTTPS 请求并 `abort()`，同时记录请求 URL；发现外部请求为失败。
- 遍历全部页面，不只检查固定第 4 页。
- 按课件 `locales` 检查配置语言（可以通过语言选择器真实切换）。
- 使用统一 `settlePage()`。
- 检查 `data-overflow`、图片 `complete && naturalWidth > 0`、`pageerror`、控制台错误。
- 验证 Hash 深链接与基本键盘导航。
- 如果课件使用附件组件，验证附件按钮可用且点击后能创建下载（注意只在受控 QA 中接受下载，不改写交付 HTML）。

### 8.9 可配置字体规则与测量基线（P1）

字重和最小字号不全局强制，配置示例：

```ts
typography: {
  enabled: true,
  allowedFontWeights: [400, 600, 700, 800],
  minFontSize: 20,
  exceptions: ['[data-font-size-exception]'],
}
```

- 工程蓝图主题可以提供一套与 `docs/engineering-blueprint.md` 对应的可选 profile（18px 只用于规范允许的标签／页脚等）。
- 默认主题不自动套用蓝图字阶。
- 选择器例外应语义化，少写死业务 class。
- 扫描时避免父元素和子 span 重复报告同一文本。

自定义页面探针使用声明式配置，例如对指定页面、选择器测量 `top`、`bottom`、间距。框架负责：

- 保存 JSON 基线；
- 以像素容差比较；
- 输出变化前后的数值；
- 只有显式 `--update-baseline` 才改写基线。

第 4 页坐标、`.flow-steps`、`.llm-basics-slide`、`calloutMarginTop` 等蓝图专属字段不进入默认实现。

### 8.10 内容与边界保真快照（P1）

对于“只改样式、不改文案和页序”的任务，提供显式命令：

```bash
slidecraft-qa snapshot
slidecraft-qa verify-snapshot
```

快照包含：

- 页面 ID 和顺序；
- 解析后的页面 `content` 和课件 `messages`；
- 必要的组件引用标识；
- 可选允许修改路径规则。

`verify-snapshot` 用于任务前后对比，不作为每次修改内容时的默认阻止器。

不得使用以下方式作为官方实现：

- `cp -r` 整个课件目录作为常态备份；
- `mtime` 判断文件是否修改；
- 正则抽取任意 Vue 文本后声称完整验证内容未变。

文件范围检查优先用 Git diff 和未跟踪文件清单，并注意用户开工前已有 dirty 文件，不能把这些旧改动算到本任务头上。开工时可记录初始 `git status` 基线。

## 九、进程、端口与服务器生命周期（硬性要求）

这是专门解决“每个新对话都重复启动 Node → 端口占用 → 找新端口 → 猜测进程能否结束”的设计，必须完整实现。

### 9.1 默认执行模型

Agent 只运行 `npm run check:visual` 或 `npm run check:content`，**不需要先手动运行 `npm run dev`**。

QA 工具内部：

- 在当前 QA CLI 的同一个 Node 进程里使用 Vite Node API `createServer()` 创建临时 server；
- `server: { host: '127.0.0.1', port: 0 }`，由系统分配空闲端口；
- 不使用固定 7100、7148、7152 或固定 `--strictPort` 碰撞策略；
- `await server.listen()` 后就绪，不手写几十次固定 sleep 轮询；
- 从 `server.httpServer` 的地址读取实际端口；
- 整个 QA 轮次复用这一个 server 和一个浏览器；
- 在 `finally` 中关闭浏览器、Context 和 Vite server；
- 正常和异常退出码正确。

`check:offline` 使用 `file://` 构建产物，不启动任何 Vite HTTP server。

### 9.2 外部已有服务只通过显式参数复用

支持：

```bash
slidecraft-qa visual --base-url http://127.0.0.1:7100
```

规则：

- 不传 `--base-url` 时，不扫描或猜测本机已有服务。
- 传入后验证 URL 可达且能加载页面。
- QA 工具绝不关闭外部 `--base-url` 对应的服务。
- 外部服务启动失败或不可达时直接失败并说明，不悄悄另起一个端口继续（除非用户明确要求 fallback）。

### 9.3 清理与信号处理

```ts
let server
let browser

try {
  // 创建 Vite server 和浏览器，执行检查
} finally {
  await browser?.close().catch(() => undefined)
  await server?.close().catch(() => undefined)
}
```

要求：

- 监听 `SIGINT`、`SIGTERM`，把信号转换为执行同一套异步关闭流程；
- 不依赖固定 500ms 后 `process.exit(0)` 的写法；
- 默认让资源句柄关闭后自然退出；只有关闭超时后才对当前 QA 进程做非零兜底退出；
- 不通过端口查 PID，也不执行 `taskkill` 或杀死“看起来像 Node”的进程；
- 不使用 `spawn` 启动长期 Vite 子进程；若某处确实必须 spawn，只能结束自己持有的子进程并等待退出，Windows 下考虑进程树所有权但不能波及无关进程。

### 9.4 长期预览与自动测试分离

`npm run dev` 保留给交互预览。QA 默认不依赖它。

若未来确实需要跨多次命令共享长期预览服务，必须单独实现所有权元数据（PID、项目根目录真实路径、端口、启动 token、配置模式）和显式关闭命令；不得只凭端口有响应就复用或停止。该能力不是本方案第一阶段前置条件，**不要为跨对话测试先做复杂守护进程**。

### 9.5 必须自动验证的进程测试

- 预先占用 7100 等常见端口，默认 QA 不受影响。
- 同一课件并行运行两个 `check:visual`，两者成功且使用不同端口。
- 连续运行多轮后没有新增残留 Vite 监听端口。
- 人为制造页面断言失败，QA 返回非零且浏览器、server 已关闭。
- 发送 `SIGINT` 后完成清理。
- 传入 `--base-url` 的外部服务在 QA 结束后仍可访问。
- `check:offline` 全程不监听新 HTTP 端口。

## 十、QA 报告与退出码

任何硬失败都必须让进程退出码非零。不能“只在报告里写 false，最后打印一堆 JSON 然后退出 0”。

统一失败分类：

- `error`：使退出码非零；
- `warning`：写入报告和摘要，默认不影响退出码，可由配置升级；
- `info`：纯测量参考。

JSON 报告在通过、检查失败和捕获异常时都尽量写盘。每条错误尽量附带：

- `rule`；
- `slideId`、`pageIndex`（从 1 开始）；
- `locale`；
- `phase`（visual／reduced-motion／smoke／offline／content）；
- `message`；
- `screenshot`（如有）；
- `file` 或 `selector`（如适用）。

汇总终端输出保持短小而有用：通过页数、失败数、警告数、前几条错误和报告路径。不要把完整 JSON 或 Base64 全部刷到控制台。

## 十一、统一命令与 AI 自验证闭环

外部课件建议提供：

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "vue-tsc --noEmit",
    "check:content": "slidecraft-qa content",
    "check": "npm run typecheck && npm run check:content && npm run build:offline",
    "check:visual": "slidecraft-qa visual",
    "check:offline": "npm run build:offline && slidecraft-qa offline",
    "check:smoke": "slidecraft-qa smoke",
    "build:offline": "npm run build"
  }
}
```

实施时按实际 `build`／`typecheck` 脚本避免递归调用，以下含义保持不变：

- 纯文案修改：至少 `npm run check`，并按内容溢出风险抽查 `check:visual`。
- 页面布局、样式、组件结构或动画修改：必须 `npm run check` 和 `npm run check:visual`。
- 交付前：再执行 `npm run check:offline`，并在需要时人工实机检查双屏演讲者模式。
- 局部失败后支持 `--slides`、`--locales` 参数复验；最终修复完成仍跑完整相关检查。
- `npm run check` 不必默认运行耗时的全量截图，否则 AI 会在小文案修改时滥用成本；规则必须写清楚何时追加视觉与离线检查。

AI 的标准自验证步骤：

1. 读 `report.json` 和终端摘要，不读全部图片。
2. 只打开失败页截图和少量代表页截图进行视觉判断。
3. 修改后先跑局部复验。
4. 最后运行规定的完整检查并确认退出码为 0。

## 十二、独立课件的 AI 协作规则

每个独立课件包提供自己的 `AGENTS.md`，至少写明：

1. 默认只修改课件仓库／目录，不改 `node_modules`、不改 SlideCraft core。
2. 页面组件和类型只从 `@slidecraft/core` 公共入口导入。
3. 页面目录结构、`defineSlide()` 和 `deck/index.ts` 页面顺序规则。
4. 多语言按 `defaultLocale`、`locales` 维护；不要求补齐三种语言，固定文案合法。
5. `tm()` 的数组／对象在 `script setup` 中用 `computed()`。
6. 固定 1920 × 1080 逻辑画布，不缩小全局字号硬塞内容；溢出时减内容、调布局或拆页。
7. 主题变量、`theme` 和 `density` 的使用文档链接；工程蓝图仅对声明该主题的课件生效。
8. 图片和附件静态导入，使用 `?attachment` 处理附件，禁止 CDN、远程字体、运行时 fetch 本地文件。
9. 视觉任务必须实际查看截图，不只凭源码想象效果。
10. 自动测试直接运行项目 QA scripts，不手动预启长期 `npm run dev`，不自行找端口或结束外部 Node／Edge 进程。
11. 只修改当前任务相关文档和语言内容；不执行 git commit／push，除非用户明确要求。

框架还需要提供独立课件 README／quickstart，说明：

- 如何本地 `npm install`、`npm run dev`、运行检查和构建；
- 如何复制 Vue 页面模板；
- 如何查看当前版本对应的 Props、Slots 和示例；
- 如何升级 core 依赖版本和处理迁移说明。

## 十三、包依赖与上游更新流程

### 本地开发阶段

课件 `package.json` 示例：

```json
{
  "dependencies": {
    "@slidecraft/core": "file:../SlideCraft/packages/core"
  },
  "devDependencies": {
    "@slidecraft/qa": "file:../SlideCraft/packages/qa"
  }
}
```

QA 包如果使用预编译 `dist`，在修改其源码后要先构建 QA 包；**core 当前已确定为源码导出（`exports['.'] = './src/index.ts'`）**，修改后由消费方 Vite 直接编译，无预构建 `dist`，但消费方必须配 `resolve.dedupe: ['vue']` 与 `@vitejs/plugin-vue`。对于子路径 `@slidecraft/core/vite`（`attachmentLimits`），内部相对导入使用显式 `.ts` 后缀（`./attachment-limits.ts`），使 Node 22.18+/24 原生类型擦除可直接加载。

### 稳定后

可用 Git 标签依赖，例如：

```json
"@slidecraft/core": "github:daemonwalker/SlideCraft#v0.2.0"
```

如果包不在 Git 仓库根目录，实施前必须实际验证安装方式对子目录 workspace 包的支持，不要假设 GitHub 简写能自动定位 `packages/core`。不可用时选择 workspace 根包、`.tgz` 或私有 registry。

上游升级流程：

1. 修改依赖版本与锁文件。
2. 安装并运行类型检查、`check:content`、`build`。
3. 运行视觉与离线 QA。
4. 根据迁移说明处理真实 API 变化。
5. 检查 git diff，确认改动边界。

## 十四、分阶段实施计划

每个阶段单独形成可审查改动并运行该阶段验证。下文文件位置允许过渡期位于 `app/src/`，最终再迁移到 `packages/`。

### 阶段 1：解除演示外壳与具体课件的耦合

> 状态：已完成。（注：本节所述 `messageRoot` 临时参数已在阶段 2 移除。）`createSlideCraftApp()` 位于 `app/src/createSlideCraftApp.ts`（负责加载 `global.css` 与 `engineering-blueprint.css`，保留 `import.meta.env.MODE === 'showcase'` 分支并挂载 `ShowcaseApp`，其余模式挂载接收 `deck`、`messageRoot` props 的 `App.vue`）。课件选择保留在 `app/src/main.ts`。同时补齐了 `SlideViewport` 的 `data-slidecraft-canvas`、当前页组件的 `data-slide-id`，以及 `PresenterView` 内标题／章节／备注对 `props.messageRoot` 的读取（原先只替换了页眉标题）。已验证 `npm run build`、`npm run build:pages` 及无头 Edge 在 `file://` 下默认示例、`?deck=blueprint`、演讲者预览、英文切换与 `showcase` 挂载。

目标：先不改变页面内容结构，消除 `App.vue` 对 demo／blueprint 的直接引用。

修改：

1. `App.vue` 改为接收 `deck` 等抽象 props；将全部 `activeDeck` 引用替换为该输入。
2. `demoDeck`、`blueprintDeck` 的选择和 `?deck=blueprint` 逻辑移到 `createSlideCraftApp()` 调用前的组装层（过渡期由 `main.ts` 或专门 bootstrap 文件负责）。
3. 增加 `createSlideCraftApp()`，保留 showcase 模式分支。
4. 过渡期可显式传 `messageRoot`，保持现有 `deck`／`blueprintDeck` 字典行为；下一阶段删除这个临时参数。
5. 保留 `activeDeck.theme` 在普通、演讲者、观众三个路径的传递。
6. 保留 `data-slidecraft-canvas` 等基础稳定标记（也可在本阶段一并加好，不加任何 QA 依赖）。

验收：

- `App.vue` 不 import `decks/demo` 或 `decks/blueprint`。
- 默认示例和 `?deck=blueprint` 都能预览。
- 页面、主题、页序、备注、演讲者预览不变。
- `npm run build` 和 `npm run build:pages` 通过。
- 本阶段框架开发入口仍会打包内置示例，暂不执行独立课件包的模块图与体积验收；完整生产隔离验收在 core 包抽取后执行。

### 阶段 2：建立按页面聚合的 TS 内容与语言策略

> 状态：已完成。类型与构造函数位于 `app/src/core/types.ts`（`MessageValue`、`LocaleMessages`、`SlideContent`、`SlideDefinition`、`DeckMessages`、`DeckDefinition`、`Locale`）和 `app/src/core/define.ts`（`defineSlide`、`defineDeck`）；`useSlideI18n` 位于 `app/src/runtime/useSlideI18n.ts`，统一包装器 `DeckSlide.vue` 与上下文 key 位于 `app/src/runtime/`，普通演示、演讲者当前页／下一页、观众视图均走 `<SlideViewport><DeckSlide /></SlideViewport>`。课件消息注册与元数据读取在 `app/src/i18n/index.ts`（`registerDeckMessages` 注册到响应式字典的 `decks.<deck.id>`，`useDeckContent` 提供 `defaultLocale` 回退的标题／章节／时长／备注），公共汇总导出在 `app/src/index.ts`。`createSlideCraftApp({ deck, mount })` 已移除 `messageRoot` 并在挂载前注册课件字典；`App.vue` 和 `PresenterView.vue` 均无 `messageRoot`，`i18n/index.ts` 只保留 `app`、`showcase` 框架字典（以及空的 `decks` 根）。demo 与 blueprint 迁移为 `messages.ts` + `slides/<id>/{Slide.vue,index.ts}`（导出名 `demoDeck`/`blueprintDeck` 保留，均有默认导出），页面改用 `useSlideI18n`。内容检查核心模块为 `app/scripts/content-check.mjs`、CLI 为 `app/scripts/check-content.mjs`，测试为 `app/tests/content-check.test.mjs`（`npm test`）。验证：迁移前快照与迁移后重建字典在 `zh-CN`/`ja`/`en` × 9 页全部字段及课件 `title`/`subtitle` 上 `assert.deepStrictEqual` 一致；`npm run check`、`npm test`（7 项通过）、`npm run build:pages`、`npm run build` 通过；无头 Edge（`file://`）实测 demo/blueprint 三语言 54 次页面组合（0 溢出、0 控制台错误、0 外部请求）、普通/演讲者（当前＋下一页上下文隔离）/观众（真实 BroadcastChannel 页码与日语同步）三条路径、非默认 `defaultLocale: 'en'` 与部分 `zh-CN` 回退测试包（框架界面按 `ja`、课件回退 `en`、`DeckSlide` 外抛错）均通过。§15 第 1 条中的 `check:visual` 属于阶段 4，本阶段已完成其 `check:content` 部分。

目标：直接落地最终内容结构，不经过三份大字典的二次迁移。

修改：

1. 更新 `SlideDefinition`、`DeckDefinition` 类型，引入 `id`、`content`、`messages`、`defaultLocale`、`locales` 等字段。
2. 实现 `defineSlide()`、`defineDeck()`、内容注册和 `useSlideI18n()`。
3. 实现统一 `DeckSlide` 包装器或等价 provide 机制，并用于普通、演讲者、观众视图。
4. 页面内容回退到 `defaultLocale`，框架界面文案回退逻辑保持不变。
5. 把 demo 和 blueprint 的现有三种语言字典完整迁移到各页面 `content` 和课件级 `messages`。**不修改文案原意和翻译**，迁移后用快照／脚本核对。
6. 移除 `i18n/index.ts` 对 `decks/blueprint/messages` 的直接 import 和 `deck`／`blueprintDeck` 顶层耦合；框架字典只保留 `app`、`showcase` 等框架内容。
7. 页面组件改用相对当前页面的 `useSlideI18n()`；公共固定元数据不再在注册表重复维护。
8. 删除阶段 1 的临时 `messageRoot`，`App.vue` 和 `PresenterView.vue` 等统一从当前 `deck` 计算命名空间。
9. 实现基础 `check:content`（可先作为框架脚本，QA 包抽取后复用同一实现）。

验收：

- 一个只配置 `locales: ['zh-CN']` 的课件可通过内容检查。
- 某页固定英文文案不会被判为缺翻译。
- 非基础语言缺少可选字段时按 `defaultLocale` 回退，界面不出现原始路径字符串。
- demo 和 blueprint 原有三种语言内容与迁移前逐项一致；若保留其 `locales` 配置，两者均按原三语言检查。
- `theme` 和 `density` 页面效果不变。
- 普通、演讲者、观众三条渲染路径的标题、正文和备注来源一致。

### 阶段 3：抽取 `@slidecraft/core` 与公共模板

> 状态：已完成。
>
> - **包位置与依赖**：`packages/core`（`@slidecraft/core`，`version: 0.1.0`，`type: module`，`peerDependencies: { vue: '^3.5.13' }`，`dependencies: { '@lucide/vue': '^1.70.0' }`）。根目录建立 private npm workspaces（`["app", "packages/*", "decks/*"]`），统一使用根 `package-lock.json`，删除旧 `app/package-lock.json`，`app/.npmrc` 移至根目录；`app` 与 `decks/demo`、`decks/blueprint` 以 `"@slidecraft/core": "file:..."` 声明依赖（npm 链接到同一 workspace 包符号链接，根 `node_modules` 只有一份提升的 `vue`）。
> - **导出模式（源码导出）**：`exports` 为 `.` -> `./src/index.ts`、`./vite` -> `./src/vite.ts`、`./styles/global.css` 与 `./styles/engineering-blueprint.css`；不建预构建 `dist`，改源码即时生效，由消费方 Vite（`@vitejs/plugin-vue`）编译。提供 `packages/core/tsconfig.json` 与 `npm run typecheck`（`vue-tsc --noEmit`，含 `src/env.d.ts`）。`./vite` 子路径导出 `attachmentLimits` 与 `AttachmentLimitsOptions`，内部使用 `./attachment-limits.ts` 显式后缀，使 Node 原生类型擦除与 Vite 配置均可直接加载，独立课件无需深引 `app/` 文件。
> - **运行时迁移与 showcase 分支调整**：运行时、`App.vue`、`createSlideCraftApp.ts`、组件、`i18n`（保留 SSR `window`/`document` 守卫）、`styles` 全部迁入 `packages/core/src/`。core **不再 import `ShowcaseApp`**；`CreateSlideCraftAppOptions` 新增可选 `rootComponent?: Component`，`app/src/main.ts` 在 `import.meta.env.MODE === 'showcase'` 分支通过动态 `import('./showcase/ShowcaseApp.vue')` 挂载展示站，普通模式按 `?deck=blueprint` 选择 `blueprintDeck` 或 `demoDeck`。`app/vite.config.ts` 配置 `resolve.dedupe: ['vue', '@lucide/vue']` 与 `moduleGraphGuard`（`app/scripts/module-graph-guard.ts`，读取 `this.getModuleIds()` 与 `chunk.modules`），普通构建下拒绝 `ShowcaseApp.vue`/`src/showcase/` 和任何 QA／Playwright 模块。`app/src/showcase/` 改为从 `@slidecraft/core` 导入公共组件、类型与 `useI18n`（除局部源码模板字符串外），展示站自用资源移至 `app/src/showcase/assets/`，demo 示意图复制到 `decks/demo/assets/`。
> - **外置课件与 `check:content`**：`demo` 与 `blueprint` 移至 `decks/demo`（`slidecraft-deck-demo`）和 `decks/blueprint`（`slidecraft-deck-blueprint`），`index.ts`、各页 `index.ts` 与 `Slide.vue` 只从 `@slidecraft/core` 导入框架代码/组件/类型/`useSlideI18n`。`check:content` 核心仍为 `app/scripts/content-check.mjs`、CLI 为 `app/scripts/check-content.mjs`（无 `--entry` 默认同时检查 demo 与 blueprint；`--entry` 可重复传相对 `app/` 或绝对路径），临时 server 增加 `server.fs.allow: [REPO_ROOT]` 并保留 `resolve.dedupe: ['vue']`，`ssrLoadModule` 加载外置课件与 `@slidecraft/core` 源码正常。
> - **公共模板**：`templates/slides/` 包含 `CoverSlide.vue`、`BulletSlide.vue`、`TwoColumnSlide.vue`、`CodeExplainSlide.vue`、`DataTableSlide.vue`、`ArchitectureSlide.vue`、`CustomSlide.vue`，每个模板配同名 `.ts`（`defineSlide` + `content` 示例）及 `index.ts`（`templateExampleDeck` 演示 `theme: 'engineering-blueprint'` 与 `auto/low/regular/full` density）。模板纳入 `app/tsconfig.json` 类型检查，并由 `app/tests/templates.test.mjs` 在 `zh-CN`/`en` × 蓝图/默认主题下经 `DeckSlide` 编译渲染断言。
> - **包边界与模块图自动化**：`app/tests/package-boundaries.test.mjs` 静态扫描 core 源码/package.json 无 `decks`、`app`、showcase、QA、Playwright 反向依赖，扫描 `decks/*` 与外部示例 src 无相对越界/深层导入；并真实执行一次 Vite 构建到临时目录（`finally` 删除）检查 Rollup 模块图无 showcase/QA 且只有 1 个 `vue.runtime.esm-bundler.js` 模块。另对 `findForbiddenModules` 做正负向单元断言。
> - **外部 `file:` 课件验证**：保留示例位于 `examples/external-minimal/`（刻意**不加入**根 `workspaces`，有自己的 `package-lock.json`、`src/deck/{index.ts,messages.ts}`、`src/main.ts`、两页 `slides/<id>/`、本地 SVG 和 `?attachment` 附件、`vite.config.ts` 使用 `base: './'`、`resolve.dedupe: ['vue', '@lucide/vue']`、`attachmentLimits()`（来自 `@slidecraft/core/vite`）与 `vite-plugin-singlefile`）。在本目录真实执行 `npm install`（冷缓存约 24s、清空 node_modules 后热缓存复装约 8.5s、53 个包，`node_modules/@slidecraft/core` 指向 `../../packages/core` 的符号链接，`npm ls` 确认单一 `vue@3.5.48` 去重实例）→ `npm run build`（`vue-tsc --noEmit && vite build`，约 5～10s，`dist/index.html` 约 216 kB）→ 无头 Edge 以 `file://` 离线打开实测通过：挂载、2 页翻页（ArrowRight/Home/End/Hash）、界面语言切换回退、SVG 加载完成（`naturalWidth > 0`）、附件 `<a download>` 内嵌 `data:` 链接可用、0 外部 HTTP 请求、0 `pageerror`/console error/`[SlideCraft]` 警告/多 Vue 实例警告。外部示例内还提供 `README.md` 与 `AGENTS.md`。
> - **本阶段综合验证结果**：`packages/core` 自身 `typecheck`、根 `npm run typecheck`、`app` 下 `typecheck`、`check:content`（demo+blueprint）、`npm test`（12 项全通过）、`npm run check`、`npm run build:pages` 与最后收尾的 `npm run build`（保持 `app/dist/index.html` 为普通课件产物）全部退出码 0。无头 Edge（`file://`）实测 `app/dist/index.html`（默认 `data-theme="default"`、9 页、英文切换）与 `?deck=blueprint`（`data-theme="engineering-blueprint"`、9 页、日文切换）均翻页/深链接正常、0 外部请求/异常/`[SlideCraft]` 警告；独立临时目录的 `build:pages` 产物和 `npm run dev:showcase`（临时启动、测后立即关闭并验证端口释放）均正常挂载 30 个组件目录入口。CI `.github/workflows/pages.yml` 已更新为根 `npm ci`、Node 24、缓存根 `package-lock.json`、执行 `npm run build:pages --workspace slidecraft-vue` 并上传 `app/dist`。未修改三语言框架字典文案（无用户可见文案变化），未改动根目录已跟踪单文件 HTML，未执行 git commit/push。

目标：形成真实可安装包边界，而不是只有源码目录约定。

修改：

1. 建立 `packages/core/package.json`、tsconfig、公共入口和样式入口。
2. 将运行时、组件、core 工具、i18n 引擎和框架主题样式迁入或重新导出到包边界。
3. 将 demo、blueprint 示例放到包外课件目录（过渡期物理路径可逐步移动），让它们只通过 `@slidecraft/core` 公共 API 消费框架。
4. 更新 `app` 的框架开发入口和 showcase 对 core 的导入。
5. `vue` 设为 peer dependency；确保 dedupe，运行期只有一个 Vue 实例。
6. 整理 `templates/slides/*.vue` 与展示站示例。
7. 提供公共组件文档、Props、Slots 和示例链接；文档中的代码改用公共导入方式。
8. 验证包内不存在对课程 `decks` 的反向引用。

验收：

- demo、blueprint、最小外部课件都不深层 import core 内部文件。
- `npm run build`、`build:pages` 和 core 自身类型检查通过。
- `?deck=blueprint` 预览与默认主题隔离仍正确。

### 阶段 4：建设独立的 `@slidecraft/qa` 与进程模型

> 状态：已完成。
>
> - **包结构与源码可执行方式**：新建 `packages/qa`（`@slidecraft/qa@0.1.0`，`type: module`），被根 `workspaces` 的 `packages/*` 自动纳入，`npm install` 在根与外部消费方 `node_modules/.bin/` 均生成 `slidecraft-qa`（POSIX shell、Windows `.cmd`、`.ps1` shim 均已实测）。`dependencies` 只含 `playwright-core`（实测安装 1.66.1），不使用 `playwright` 完整包，代码中无任何 `createRequire` 或 `.qa/node_modules` 引用；`vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue` 作为 `optional` peerDependencies 从消费课件依赖解析。bin `bin/slidecraft-qa.mjs` 直接 `import '../src/cli.ts'`，`src/*.ts` 使用 Node 22.18+ 原生类型擦除子集（相对导入带 `.ts` 后缀、无 enum/参数属性），`exports` 提供 `.`、`./content`（`src/content-entry.ts`）、`./module-graph`；**无需预编译 `dist`**，`file:` 符号链接安装后开箱即跑，提供 `tsconfig.json` 与 `tsc --noEmit` typecheck（已接入根 `typecheck`）以及中文 `packages/qa/README.md`。
> - **内容检查迁移与兼容**：`content-check.mjs` 核心以 TS 迁移到 `packages/qa/src/content-check.ts`（`checkDeckContent`、`validateDeckDefinition`、`createContentCheckServer`、`formatContentIssue` 等），命令在 `src/commands/content.ts`（`runContentCommand` / `runContentCli`）。根 `check:content` 改为 `slidecraft-qa content`，`app` `check:content` 改为 `slidecraft-qa content`；`app/scripts/content-check.mjs` 与 `check-content.mjs` 改为兼容再导出/委托（原有 `app/tests/content-check.test.mjs` 12 项中原测试全部原样通过）。默认入口解析支持外部 `src/deck/index.ts`、课件包 `index.ts` 以及仓库/`app/` 的 demo+blueprint。
> - **服务器生命周期与端口实测修正**：`startQaServer` 用 Vite Node API 同进程 `createServer`（`host: '127.0.0.1'`、`port: 0`、`strictPort: false`、`hmr: false`、项目 `vite.config.ts` 自动加载并覆盖端口/监听配置），整轮复用一个 server 与一个 browser（按语言建干净 Context），`finally` 统一关闭。实测发现 **Vite 6 的 `startServer` 源码为 `port = (!configPort ? currentServerPort : configPort) ?? 5173`，`port: 0` 会被 falsy 回退到 5173**；为兑现系统分配端口，QA 先用一次性 `net.createServer().listen(0, '127.0.0.1')` 取系统空闲端口传给 `server.listen(port)`，再从 `server.httpServer.address()` 读取实际端口写入报告 `serverPort`（实测端口均为 50xxx/59xxx 临时端口，预占 7100/5173/7148/7152 不受影响）。`check:offline` / `offline` 完全不启动 Vite，测试用 `--import` net 守卫禁止 `net.Server.prototype.listen` 跑通 `offline` 并附正向拦截对照证明零 TCP 监听。
> - **信号与退出清理的关键修正（实测定位）**：两处第三方默认信号钩子会抢跑退出——(1) Playwright `chromium.launch` 默认 `handleSIGINT/handleSIGTERM/handleSIGHUP: true` 会注册自己的信号监听器并直接退出 130/杀浏览器；(2) Vite `createServer`（非 `middlewareMode`）内部 `setupSIGTERMListener` 注册 `process.once('SIGTERM', parentSigtermCallback)` 与 `process.stdin.on('end', parentSigtermCallback)`，回调 `closeServerAndExit` 末尾直接调用 `process.exit()`。QA 在 `launchEdge` 显式传 `handleSIG*: false`，在 `createServer` 前后做快照对比摘除 Vite 新增的 `SIGINT`/`SIGTERM`/`stdin end` 监听器，由 QA 独占 `SIGINT`/`SIGTERM` 处理。Windows 实测 `process.kill(pid, 'SIGINT')` 不会调用监听器而直接以 exit 1 终止子进程，故测试辅助 `tests/helpers/sigint-child.mjs` 用 `process.emit('SIGINT')` / `process.emit('SIGTERM')` 真实触发 Node 信号事件监听器。`runSession` 的 `cleanup()` 对每个 browser/server 只创建一次关闭 Promise（`browser.close()` 内部统一关闭所有 context，避免并发重复 `context.close()`/`browser.close()` 死锁）并支持串行链重复调用，关闭后 `process.stdin.pause()` + `unref()`（否则被 Vite 拉起的 stdin 句柄会使进程无法自然退出），写报告后自然退出；只有 15s（清理中）/10s（收尾后）超时兜底才 `process.exit(非零码)`。SIGINT 退出码 130、SIGTERM 143，多个触发时机组合实测均完成清理并写出 `report.json`（`details.cleanupDone: true`）。
> - **Edge 启动器与 `--base-url`**：默认 `chromium.launch({ channel: 'msedge', headless: true })`（实测本机 Edge 159 正常启动）；显式 `--edge-path` 或 `SLIDECRAFT_EDGE_PATH`/`EDGE_PATH` 环境变量优先且路径不存在时直接报 `browser-path-invalid` 非零退出（不回退），否则 channel 失败回退常见安装路径，找不到给出中文提示。支持 `--headed`。`--base-url` 先 `fetch` 探测可达（非 2xx/异常报 `base-url-unreachable` 非零退出，`report` 无 `serverUrl`，不静默另起端口），不关闭外部服务；测试用外部 Node `http` 静态服务跑 `visual` 后验证外部服务仍返回 200。
> - **统一报告器与配置**：`src/reporter.ts` `QaReporter` 管理 `error`/`warning`/`info` 与 `config.rules` 映射（`'off'` 丢弃或升级），`error` 必使退出码为 1，参数错误为 2。报告写 `<outDir>/report.json` 与 `<outDir>/<command>-report.json`，默认 `<cwd>/.slidecraft-qa`（`.gitignore` 已含 `.slidecraft-qa/`），字段含 `ok/command/startedAt/finishedAt/durationMs/args/options/locales/summary/issues/pages/serverPort/cleanupDone`；失败含 `rule`、`phase`、`pageId` 与 `slideId`（两者都写）、`pageIndex`（从 1 开始）、`locale`、`screenshot` 相对路径、`file/path/selector/suggestion`。终端只输出精简摘要与前 5 条错误。`slidecraft.qa.config.ts` 由 `src/config.ts` 用 Vite `loadConfigFromFile` 在 Node 侧加载（不被课件引用），支持 `locales` 覆盖、`rules` severity、`reducedMotion.{enabled,severity,excludeSelectors,excludeSlides}`、`domOverflow.{enabled,severity,excludeSelectors}`、`edgePath`、`settleTimeoutMs`；`typography`、缩略拼图 `sheets`、测量基线与 `snapshot` 保真快照当时留到阶段 5（P1），现已全部实现（见阶段 5 状态说明）。
> - **`settlePage()`、视觉巡检与 `reduced-motion`**：`src/settle.ts` 共用 `settlePage()`（两 rAF、`fonts.ready` 限时、画布图片 `decode()` 1.2s 单项容错并收集失败 URL、跳过 `iterations === Infinity` 动画且有限 `a.finished.catch()` 限时、末尾两 rAF，总预算默认 3000ms）。`visual` 使用 1920×1080 视口并在运行时注入带 id 的 `<style>`（隐藏工具栏/导航/进度条、固定 `slide-frame` 与 `slide-canvas` 1920×1080 且 `transform: none`），只截 `[data-slidecraft-canvas]`（实测 `boundingBox` 精确 1920×1080、PNG IHDR 校验 1920×1080），通过 Hash `#/<n>` 跳页并等待目标 Hash 与 `.slide-counter`/预期 `data-slide-id` 同步，页数顺序读运行时 DOM，支持 `--slides`/`--locales` 局部复验。硬失败含 `slide-overflow`（`data-overflow`）、`page-error`、`slidecraft-overflow-warning`、`image-load-failed`；通用 DOM 越界 `dom-overflow` 按 `toLogicalRect` 转换坐标、父子去重优先最外层、`data-qa-allow-overflow` 排除，默认 `warning`。`reduced-motion` pass 默认随 `visual` 执行（`phase: 'reduced-motion'`，可用 `--no-reduced-motion` 或配置关闭），`emulateMedia({ reducedMotion: 'reduce' })` 遍历目标页与语言，报告 `reduced-motion-overflow` 与 `reduced-motion-hidden-text`（直属文本节点且计算透明度 < 0.05，排除 `data-qa-ignore`/`aria-hidden`/不可见元素/配置排除选择器与页面），默认 `error` 可配置降级。
> - **`smoke` 与 `offline` 实测要点**：`smoke` 全部基于 `dialog[open]`、`isVisible()`、`aria-expanded`、`document.documentElement.lang`、`data-slide-id` 等语义断言；键盘 ArrowLeft/ArrowRight/Home/End 与 Hash、总览/备注/帮助（快捷键 `o`/`n`/`?` 与 `data-action` 按钮两种入口 + Escape 关闭）、全屏（分别记录原生 `fullscreenElement` 与 `.app-shell--fullscreen` 框架状态；本机无头 Edge 实测原生全屏进出均成功且同步，环境拒绝时记 info 不误判失败）、1280×800 下画布比例（实测约 1093.33×615，16:9 且无溢出）、语言选择器 focus/Enter/ArrowDown/Escape/`data-locale` 点击、有 `ImageFigure` 可放大图片时验证 `dialog.image-lightbox[open]` 开关与焦点进入/归还。修掉一处测试时序：原生 `<dialog>` 的 `close` 事件异步派发，`dialog.open` 已 false 时 Vue `overlay` 尚未清空，Escape 后等待条件同时校验 `dialog[open]` 清空和弹层 class 状态复位，消除了连续键盘切换的偶发吞键。`offline` 全新 context `offline: true` + `acceptDownloads: true`，`route(/^https?:\/\//)` 主动 abort 并记录 URL，`file://` 遍历全部页×语言，共用 `settlePage()` 检查 `data-overflow`、图片、`pageerror`、console error、外部请求，另用全新 context 验证冷启动 Hash 深链接和 Home/ArrowRight/End 键盘导航，有 `a[download]` 时受控点击验证 `download` 事件 `failure() === null`（夹具实测下载 `fixture-handout.txt` 成功，外部示例 `notes.txt` 下载成功）。
> - **模块图守卫**：`src/module-graph.ts` 提供 `findForbiddenModules`、`moduleGraphGuard`、`findForbiddenHtmlMarkers`（检查 `installQaBridge`、`__SLIDECRAFT_QA__`、`playwright-core`、`slidecraft.qa.config`、`@slidecraft/qa` 等字符串），插件同时检查 Rollup `this.getModuleIds()`、chunk `modules` 和生成的 `.html` 资产。`app/scripts/module-graph-guard.ts` 改为兼容再导出，`app/vite.config.ts` 与 `examples/external-minimal/vite.config.ts` 均挂载同一守卫（夹具自身位于 `packages/qa/fixtures/` 路径下，其 `vite.config.ts` 不挂守卫以免自匹配，守卫由外部/临时工程测试覆盖）。`src/content-check.ts` 的 SSR server 只 import `@slidecraft/core/vite`，浏览器命令完全不 import core 运行时。
> - **夹具与 `?case` 负向探针**：`packages/qa/fixtures/zh-only`（`locales: ['zh-CN']`、3 页 `cover`/`detail`/`summary`、部分固定英文文案、静态 SVG + `ImageFigure`、`?attachment` + `AttachmentDownload`）与 `packages/qa/fixtures/partial-en`（`locales: ['zh-CN','en']`、2 页，英文缺 `bullets`/`subtitle`/`notes` 等回退中文字段）。夹具不加入根 `workspaces`、无需各自 `npm install`（由仓库根 hoisted `node_modules` 解析）。`zh-only` 内置仅 `?case=<name>` 激活的 `EdgeProbe.vue` 探针（`overflow`、`infinite-animation` CSS+WAAPI 双无限动画、`reduced-motion-hidden`（另有 `data-qa-ignore` 对照文字）、`fake-overview`、`leftover-language-option`、`remote-image`、`runtime-error`、`broken-smoke`（拦截 `o` 键验证 smoke 真失败退出非零）、`broken-language-menu`（拦截 Enter 验证菜单打不开时非零退出）），避免为每个负向场景重建工程；缺 `title`/`section`、重复 ID、含点 ID、模块图误引等用临时目录生成课件入口测试。
> - **外部 scripts、`AGENTS.md` 与干净安装验证**：`examples/external-minimal` 增加 `file:../../packages/qa` devDependency 与方案 §11 全套 scripts（无递归），`vite.config.ts` `dedupe` 改为 `['vue']` 并加 `moduleGraphGuard()`；其 `AGENTS.md` 更新为完整 11 条，`packages/qa/templates/AGENTS.md` 提供可复用模板，`README.md` 补齐 quickstart、复制模板、Props/Slots 文档位置与 core 升级流程。实测外部 `file:` 安装有一个关键坑：当外部课件在 SlideCraft 目录树之外时，npm 会把 `@lucide/vue` 解析/提升在 core 旁而不装到外部根 `node_modules`，此时 `dedupe: ['@lucide/vue']` 会让 Rollup 从外部根解析失败；改为只 `dedupe: ['vue']` 后 `@lucide/vue` 从 importer 位置正常解析且其 `vue` 导入仍指向单一实例。在操作系统 `os.tmpdir()`（仓库外）复制 `external-minimal`（剔除 `node_modules`、`dist`、`package-lock.json`）全新 `npm install`（54 包，热缓存约 3.6s，冷缓存约 40s）后 `npm run check`、`check:content`、`check:visual`、`check:smoke`、`check:offline` 全部退出码 0，无 `.qa/node_modules`。该场景已固化进 `packages/qa/tests/production-install.test.mjs`。
> - **自动化测试规模与耗时**：`packages/qa/tests/` 4 个测试文件通过 `npm test`（根脚本先跑 `app` 原有 12 项测试，再以 `node --test --test-concurrency=1` 跑 QA 测试，避免多 Edge 争抢资源）：覆盖 §15 全部 1–16 用例（所有负向用例都断言真实子进程非零退出码并核对报告字段/截图存在）与 §9.5 全部 7 项进程测试（预占端口、并行双 visual 不同端口、连续多轮端口释放、失败非零且端口可重新绑定、SIGINT/SIGTERM 清理、`--base-url` 存活与不可达无 fallback、`offline` 零 TCP 监听），另含进程结束后无头 Edge（`msedge.exe` 含 `--headless`）进程计数不高于基线断言、逻辑坐标单测、HTML 模块图与特征串检查。最终官方根 `npm test` 实测 `app` **12 通过 / 0 失败**（32.3s）＋ `packages/qa` **28 通过 / 0 失败**（249.3s，含干净目录安装与全套脚本子用例：安装 11.9s，`check` 19.0s、`check:content` 3.0s、`check:visual` 6.5s、`check:smoke` 6.9s、`check:offline` 14.6s），共 40 项全过、总耗时约 4 分 44 秒退出码 0。根 `npm run typecheck`、`npm run check`、`npm run check:content`、`npm run build:pages`、`npm run build` 及根 `npm run check:visual` / `check:smoke` / `check:offline` 与 blueprint `--query "?deck=blueprint"` 对应 visual/smoke/offline 均实测退出码 0（`?deck=blueprint` 三语言 visual 含 reduced-motion 0 error/0 warning）。`visual` 在夹具上整轮约 4–6s；demo 与 `?deck=blueprint` 三语言 `visual`（27 张 1920×1080 截图 + 27 项 reduced-motion）实测分别约 15.7s、21.5s 通过且 0 error/0 warning，`smoke` 各约 6s 通过，构建产物 `offline` demo 三语言约 9.2s、`?deck=blueprint` 三语言约 12.7s 通过（demo/blueprint 页面未使用 `AttachmentDownload`，其附件项跳过，`external-minimal` 与夹具已覆盖附件下载）。demo/blueprint 原本无溢出的页面在新 QA 硬规则下全部通过，未放松 `data-overflow` 规则。
> - **生产隔离与体积基线**：`@slidecraft/core` `package.json` 无任何 QA/Playwright 依赖，源码无 QA import（有静态扫描测试）。普通构建 `app/dist/index.html` 模块图无 QA/Playwright/showcase、仅 1 个 Vue 运行时模块、HTML 特征串检查通过；原始字节从阶段 3 的 339,691 B 变为 **340,175 B**（gzip 106,228 -> **106,466 B**），增量 +484 B / +238 B（仅 `data-*`/`data-action` 属性）。`examples/external-minimal` 构建产物 **216,452 B** / gzip **70,189 B**（基线 215,975 B / 70,030 B）。未改动根目录已跟踪 HTML（当前根目录无已跟踪单文件交付 HTML），未执行 git commit/push。

目标：将上述验收脚本真正做成可复用 CLI，并解决跨对话端口和进程问题。

修改顺序：

1. 建立 `packages/qa` 包和 bin；显式声明 `playwright-core` 等依赖。
2. 先实现服务器生命周期（Vite Node API、`port: 0`、同进程复用、完整清理）和 Edge 启动器。
3. 实现统一报告器、error／warning 分类与退出码规则，**先写失败也返回非零的测试**。
4. 实现 `settlePage()`、Hash 跳页、逻辑坐标、画布截图与 `data-overflow` 检查。
5. 实现按 `locales` 的语言巡检和独立 reduced-motion pass。
6. 实现离线 `file://` 测试。
7. 实现修正后的框架交互 smoke suite。
8. 实现生产 bundle 模块图检查（QA／Playwright 不入包）。
9. 在 `packages/qa/fixtures/` 建立两个最小课件夹具：
   - 只含中文且部分页固定英文文案的课件；
   - 含中文加英文可选内容的课件。
10. 用这两个夹具运行独立进程测试、并发测试和离线测试。
11. 为外部课件提供统一 npm scripts 和 `AGENTS.md` 模板。

验收：

- 本文第九节全部进程／端口测试通过。
- 本文第十五节全部负向 QA 用例通过。
- QA 构建产物目录不会出现在课件生产模块图。
- 从干净安装后的外部夹具通过 `file:` 依赖运行 QA，不依赖工作区外 `.qa/node_modules`。

### 阶段 5：P1 增强与外部真实课件试用

> 状态：已完成。（如实说明：仓库原本只有 `decks/demo` 与 `decks/blueprint`，**没有第三套额外业务课件原稿**，因此第 6 项采用把最贴近真实业务/技术课件的 `decks/blueprint`（9 页三语言工程蓝图）完整外置为独立工程 `examples/external-blueprint` 的方式完成 `file:` 安装与版本升级流程验证；多屏演讲者实机项仍保留人工验收。）
>
> - **1. 缩略拼图 `sheets`**：新增 `src/commands/sheets.ts` 与 `slidecraft-qa sheets` 子命令，图像库选用 `sharp`（`packages/qa/package.json` 自身 `dependencies` 声明 `^0.35.6`，实测安装 `0.35.6`，libvips 预编译二进制工作正常，根 `package-lock.json` 已同步；未使用 Python/Pillow 或外部 `.qa/node_modules`）。默认 3 列 × 2 行六宫格（`columns`/`rows`/`perSheet` 可配；`perSheet` 不超过 `columns×rows`），`thumbWidth` 默认 640（16:9 缩略高 360，非 16:9 `contain` 不拉伸），整张默认 2016×924，含顶部 `locale`/序号/页码范围页眉和每格下方 `#页码 页面ID (locale)` 深色标签带（SVG 经 sharp 合成）。默认按 `locale` 分组拼图避免混语言（`groupByLocale`/`--no-locale-group` 可关），默认输出 JPEG（`quality: 82` mozjpeg）也支持 PNG。产物写入 `<outDir>/sheets/sheet-XX-<locale>.jpg` 与 `sheets.json`（记录每张拼图包含的 `pageIndex/pageId/locale` 和原截图相对路径，报告 `details.sheets` 同步列出）。**默认不被 `check:visual` 强制生成**；有缓存截图（`--from-dir` 或默认 `<outDir>/screenshots/visual`）时纯 sharp 处理、报告无 `serverPort` 证明不启动浏览器/server；`--from-dir` 无图报 `sheets-source-dir-missing`/`sheets-no-screenshots` 非零；默认目录无缓存截图时自动先跑一次 `visual` 兜底（`--no-visual-fallback` 关闭，`--run-visual` 强制先跑）；自动 visual 硬失败时仍生成拼图供排查但记 error `sheets-source-visual-failed` 使退出非零。已用 `ReadMediaFile` 打开真实拼图 `sheet-05-zh-CN.jpg`（2016×924，约 112–115 KB）目视检查：页眉与 6 格标签文字清晰、3×2 网格对齐无错位、页面缩略图不变形。
> - **2. 可配置 `typography` 与工程蓝图可选 profile**：`QaConfig.typography` 落地于 `src/typography.ts` 并作为 `visual` 的可选 pass（`phase: 'typography'`，规则 `typography-font-weight` / `typography-font-size`）。默认 `enabled` 为 `false`（普通主题与默认配置绝不自动套用蓝图字阶），显式 `typography.enabled: true` 或 CLI `--typography` 才运行（`--no-typography` 可关）。配置支持 `allowedFontWeights`、`minFontSize`、`exceptions`（追加合并到 preset exceptions）、可选 `exceptionMinFontSize`、`scopeSelector`（默认 `[data-slidecraft-canvas]`，匹配不到或选择器语法错误直接报错非零）、`severity`（默认 `error`，可用 `rules` 覆盖）与 `excludeSlides`。扫描 computed `font-weight` 与逻辑 CSS px `font-size`（transform scale 不影响 computed 值），跳过 `display:none`/`visibility:hidden`/祖先链 `opacity < 0.05`/零尺寸/`data-qa-ignore`/`aria-hidden` 元素；只取含非空直属文本节点的候选，祖孙规范化 `textContent` 相同去重保留最内层并按 `(selector, rule)` 去重；issue 含 `pageId`、`locale`、`selector`、`screenshot` 与实际 `fontSize/fontWeight`。导出 `engineeringBlueprintTypographyProfile`（包根导出，也支持 `preset: 'engineering-blueprint'`）：`allowedFontWeights [400,600,700,800]`、`minFontSize: 20`、`severity: 'error'`；18px 例外用语义选择器（页眉 eyebrow/duration、页脚、TagList、Callout 短标签、metric 标签、bp-number、代码 caption、图表 figcaption、消息标签及 `[data-font-size-exception]`）。自定义编号标签在 `decks/blueprint/slides/section/Slide.vue` 的 `.outline-index` 与 `architecture/Slide.vue` 的 `.arch-notes__index` 上加了 `data-font-size-exception` 纯语义属性（不改样式）。实测发现 `ArchitectureDiagram` 组件内置 SVG 次级说明 `.architecture-diagram__node-description` 为组件固定 `14px`（图形内部标签，放大到 18px 会撑破节点框），如实将其具体类名列入语义例外并在文档明确解释，未放宽普通正文 20px 标准。真实 `blueprint` 三语言 × 9 页共 27 组合启用该 profile 实测 `errors=0 warnings=0` 退出 0；负向用 `?case=typography-bad`（字重 500、13px/12px、同文本嵌套、`display:none` 对照、例外标签）断言 error 级非零、字段齐全、去重和不可见跳过、exceptions 生效，降级 `warning` 后退出 0。
> - **3. 自定义探针、测量基线与容差比较**：实现 `src/probes.ts` 与独立子命令 `src/commands/probes.ts`（`slidecraft-qa probes`），同时挂进 `visual`（`config.probes` 非空时自动比较，`--no-probes` 可跳过；`probes` 与 `visual` 均支持 `--update-baseline`、`--baseline-file`、`--tolerance`）。探针配置 `{ name, selector, pages?: (number|string)[], fields?, spacing? }`：`pages` 支持页码数字/数字字符串/页面 ID（不支持区间串），省略为全部页；`fields` 支持 `top/bottom/left/width/height/right`（默认 `top/left/width/height`）；`spacing` 支持单个或数组（`axis: 'vertical' | 'horizontal'`，vertical 间距 = `target.top - other.bottom`，horizontal = `target.left - other.right`；单条默认字段名 `spacing`）。测量在 capture CSS 与 `settlePage` 后按 `toLogicalRect` 同一比例公式转 1920×1080 逻辑坐标并保留 2 位小数。基线默认路径 `qa-baseline.json`（`config.baselineFile`/`--baseline-file` 可改，位于可提交项目路径而非 gitignored 的 `.slidecraft-qa`），键为 `<locale>#<pageIndex>:<pageId>:<probeName>`（按语言分开存）。**只有显式 `--update-baseline` 才原子改写基线**（临时文件 + rename）；普通比较绝不改写 mtime/内容（自动化测试断言前后 mtimeMs 与字节相同）。容差默认 2px（`probeTolerancePx`/`--tolerance`）；超容差报 `probe-baseline-mismatch`（默认 `error` 非零，`rules` 可改），`details` 与消息均给出 `baseline`/`current`/`delta`；缺基线文件报 `probe-baseline-file-missing`、缺条目报 `probe-baseline-missing-entry`；找不到目标或 spacing 选择器报 `probe-selector-not-found`/`probe-spacing-selector-not-found` 非零，且 `--update-baseline` 遇到测量失败时拒绝写入、不污染已有基线。局部 `--slides`/`--locales` 更新只替换对应范围并保留其他范围条目。默认实现不含第 4 页坐标或 `.flow-steps` 等任何业务硬编码。测试完整跑通「生成基线 → 不改通过且 mtime/内容不变 → `?case=probe-shift` 布局改动非零且输出前后数值 → `--update-baseline` 后再通过」以及 `visual` 内自动比较与基线缺失非零。
> - **4. `snapshot` / `verify-snapshot` 保真校验**：实现 `src/snapshot.ts` 与 `src/commands/snapshot.ts`。通过 `createContentCheckServer`（`ssrLoadModule`）加载解析后的运行时 deck，先经 `validateDeckDefinition` 校验；临时 server 登记到统一 `runSession`（幂等关闭、`finally` 与信号清理均关闭，不启动浏览器）。快照记录 `slideIds` 顺序数组、按 `<slideId>` 聚合的各语言完整 `content`、课件 `messages`、组件引用标识（优先 SFC `__file` 相对 cwd 的 POSIX 路径，回退 `name:<组件名>`，无哈希猜测）、`deck` 元数据与 `allowChanges`。`snapshot` 支持 `--file`（默认 `config.snapshot.file` 或 `qa-snapshot.json`）、单 `--entry`（仓库根匹配多个默认入口时要求显式 `--entry`）、`--allow` 与 `--update`（`snapshot` 本身写文件）。`verify-snapshot` 绝不写快照文件（测试断言 mtime 与字节不变），传 `--update` 或 `--update-baseline` 返回参数错误退出码 2；快照缺失报 `snapshot-file-missing` 非零且不创建文件。diff 按 `slideId` 对齐比较内容避免页序变化连坐，页序单独报 `slideIds`（`snapshot-slide-order-changed`），组件报 `snapshot-component-changed`、`messages` 报 `snapshot-messages-changed`、`deck` 报 `snapshot-meta-changed`、其余内容报 `snapshot-content-changed`（默认全 `error` 非零，输出字段路径如 `content.cover.zh-CN.title` 与前后摘要及 `details.before/after`）；`allowChanges` dot-path 匹配器按 `.` 分段（`*` 单段、`**` 任意段数），匹配路径本身或任意前缀段（如 `content.*.*.bullets` 命中 `content.cover.zh-CN.bullets.0`），生效规则取快照内、verify 配置与 `--allow` 并集，命中项只写 info `snapshot-allowed-change`（含命中的规则名）并在 `details.snapshot` 统计 `allowedDiffs/disallowedDiffs`。未采用 `cp -r` 备份、mtime 判断或正则抽 Vue 文本。测试覆盖文案/页序/messages/组件改动非零并指出路径、`allowChanges` 放行 title 但 notes 仍失败、`verify-snapshot` 不改写文件、单元匹配器断言，以及 `external-blueprint` 与原 blueprint 三语言 `content/messages` 完全一致断言。
> - **5. 图片预览与触屏冒烟补充**：先核对了 `packages/core/src/components/content/ImageFigure.vue` 与 `App.vue` 真实实现：触发按钮 `button.image-figure__canvas--button` 带 `aria-haspopup="dialog"`，预览是 Teleport 到 body 的原生 `<dialog class="image-lightbox">`（`showModal()`），关闭方式有 Escape、关闭按钮（`closePreview()`）和遮罩点击，`@close` 里 `isOpen = false` 并 `trigger.value?.focus()`；core 在 `App.vue` `<main class="deck-stage">` 上确有被动 `touchstart`/`touchend` 处理器（单指水平位移 `|deltaX| > 60` 且 `|deltaX| > |deltaY| * 1.3` 翻页）。因此 `smoke` 更新并新增了测试：图片预览触发定位改用语义属性 `button[aria-haspopup="dialog"]`（`[data-slidecraft-canvas]` 内可见按钮），打开断言 `dialog[open]` + 图片 `isVisible()` + `getByRole('dialog')` 可见数量 ≥1 与焦点进入 dialog，再分别验证 Escape 关闭和重新打开后点击弹层内关闭按钮关闭，两者都等待焦点精确归还**原触发按钮 ElementHandle**；课件无可放大图片时返回 `{ skipped: true }` 并写 info 规则 `image-preview-skipped`（blueprint 无 ImageFigure 实测该路径通过）。新增 `touch-swipe-navigation`：在独立 `hasTouch: true` Context 中用 CDP `Input.dispatchTouchEvent` 模拟真实 TouchEvent 序列，断言左滑 200px 到第 2 页、右滑 200px 回第 1 页、恰好 60px 边界不翻、40px 小位移不翻、`dx=-80, dy=-200` 垂直主导不翻（夹具与 demo/blueprint 均通过）。夹具新增 `?case=broken-image-preview` 与 `?case=broken-touch-swipe` 拦截探针，自动化测试断言真实子进程非零退出且 `details.check` 分别指向对应检查项。Window Management 多屏权限、双屏同步、真实副屏弹窗、指定屏幕全屏和用户激活限制继续明确列为有头/实机人工验收，未声称自动化覆盖。
> - **6. 外部真实课件独立目录试用与升级演练**：由于仓库无额外业务课件原稿，将 `decks/blueprint` 9 页三语言完整复制外置到 `examples/external-blueprint/`（页面与文案位于 `src/deck/`，入口导出 `externalBlueprintDeck` 且保留 `id: 'blueprint'`、`theme: 'engineering-blueprint'` 与原页序）。刻意**不加入**根 `workspaces`（根 workspaces 保持 `app`、`packages/*`、`decks/*`），拥有独立 `package.json`、`package-lock.json`、`.npmrc`（registry npmjs）、`node_modules`、`vite.config.ts`（`base: './'`、`resolve.dedupe: ['vue']`、`attachmentLimits()`、`vue()`、`viteSingleFile()`、`moduleGraphGuard()`）、`tsconfig.json`、独立 `AGENTS.md` 与 `README.md`、`index.html` 与 `src/main.ts`。`package.json` scripts 按 §11 全套非递归：`dev`、`typecheck`、`check:content`、`check`（`typecheck && check:content && build:offline`）、`check:visual`、`check:smoke`、`check:offline`（`build:offline && slidecraft-qa offline`）、`build:offline`、`build`。依赖 `@slidecraft/core: "file:../../packages/core"`、`@slidecraft/qa: "file:../../packages/qa"`，页面只从 `@slidecraft/core` 导入（`@lucide/vue` 在 dependencies 显式声明）。自动化测试用 `checkDeckContent` 对比原 `decks/blueprint` 与新目录的 `slides` 顺序、每页三语言 `content`、`messages`、`theme`、`locales` 全部 `assert.deepEqual` 一致（0 丢翻译）。`decks/blueprint` 原位置保留，`?deck=blueprint` 预览与根 `build`/`build:pages` 不受影响。真实 `npm install`（55 包 27.6s）生成独立锁文件后，全套脚本与 P1 命令实测退出码全 0：`check`（其中 `vite build` 6.38s）、`check:visual`（21.0s，三语言 27 页，含蓝图 typography、probes 基线比较与 reduced-motion，`0 error/0 warning`）、`check:smoke`（7.5s，`0 error`，图片预览 skipped 1 info、触屏全过）、`check:offline`（构建后 `file://` offline 12.3s 三语言 27 页通过）、`build`、`verify-snapshot`（1.7s）与 `sheets`（1.8s，生成 6 张按语言分组的 JPG 拼图与 `sheets.json`）。提交的 `slidecraft.qa.config.ts` 启用 `typography.preset: 'engineering-blueprint'`，声明了两个通用蓝图结构探针（第 2、4–9 页的 `.slide__title` 位置与 `.slide__content` 到标题的垂直间距，42 条按 locale 区分的基线记录存于提交的 `qa-baseline.json`）及 `snapshot.file: 'qa-snapshot.json'`（已生成提交）。产物 `dist/index.html` 原始 277,243 B / gzip 90,154 B，`moduleGraphGuard` 构建拦截与 `findForbiddenHtmlMarkers` 检查均通过，QA 产物仅在 `.slidecraft-qa/`。
> - **版本升级流程实测演练（方案 §13）与迁移说明机制**：新增 `packages/core/MIGRATION.md`（加入 core `package.json` `files` 并在 `packages/core/README.md`、根 README 链接），写明 SemVer 意识、破坏性变更迁移记录固定位置、标准升级步骤，并明确**不承诺“升级后课件代码完全不用改”**。在外部工程真实执行了一次带 `try/finally` 恢复的升级闭环：先记录初始锁文件 `../../packages/core` 版本与解析版本均为 `0.1.0`，临时把上游 `packages/core/package.json` 版本改为 `0.1.1`（源码无破坏性变更）；外部目录执行 `npm install`（0.69s）后，锁文件 `../../packages/core.version` 与 `node_modules/@slidecraft/core/package.json` 版本均刷新为 `0.1.1`。在 `0.1.1` 状态实测全部退出码 0：`npm run typecheck`（4.39s）、`npm run check:content`（3.22s）、`npm run build`（11.43s）、`npm run check:visual`（22.28s）、`npm run check:smoke`（8.94s）、`npm run check:offline`（26.22s）和 `npm ls @slidecraft/core`（0.63s）。随后恢复上游 `package.json` 与外部 `package.json` 原始字节，再跑 `npm install`（0.68s）同步安装树并恢复原始锁文件字节：核对 `packages/core/package.json`、外部 `package.json`、外部 `package-lock.json` 均与演练前逐字节一致，根 `package-lock.json` 全程未变，恢复后锁文件与 `node_modules` 中 core 版本均回到 `0.1.0`，外部 `npm ls` 与根 `npm ls --depth=0` 退出码均为 0，现场干净。
> - **QA 测试与依赖隔离**：新增测试文件 `packages/qa/tests/sheets.test.mjs`、`typography-probes.test.mjs`、`snapshot.test.mjs`、`smoke-media-touch.test.mjs`（合计新增 12 项测试），并在 `production-install.test.mjs` 的干净临时目录 `npm install` 外部 `file:` 测试里追加运行已安装 QA bin 的 `sheets` 与 `snapshot`/`verify-snapshot` 断言退出 0，在 `app/tests/package-boundaries.test.mjs` 的外部课件源码扫描中纳入 `examples/external-blueprint/src`。所有新增负向用例断言真实子进程非零退出码（CLI 参数错误 2、检查失败 1），并断言基线/快照不被意外改写。`sharp` 只在 `@slidecraft/qa` `dependencies`；core `package.json` 与源码无任何 QA/Playwright/sharp 依赖。根 `npm test` 全量实测 **52 项全部通过、0 失败**（`app` 12/12 用时 31.3s，`packages/qa` 40/40 用时 396.4s，后台总耗时 7 分 10 秒，退出码 0；其中干净临时目录外部 `file:` 安装热缓存 3.6s，外部脚本 `check` 17.6s、`check:visual` 5.9s、`check:smoke` 10.4s、`check:offline` 13.3s，且在该安装中 `sheets` 与 `snapshot`/`verify-snapshot` 也均退出 0）。开发期间曾出现一次干净外部 `check:smoke` 触屏偶发失败，定位为测试自身触屏序列两点瞬时背靠背发出被浏览器合并 move 以及安全触点计算丢 `dy` 的问题，已通过给 touchMove 加 40ms 帧间隔、`touchStart` 后 50ms、避开可拖拽元素触点并加入触摸轨迹诊断修复，随后连跑 external-minimal 5 轮 smoke 及全量 `npm test` 全部通过（core 手势实现未改动）。
>
> - **最终收尾验证补充（全部真实退出码 0）**：根 `npm run typecheck`、`npm run check`、`npm run build:pages` 后再 `npm run build`、`npm run check:visual`（demo 14.9s，`0 error/0 warning`）、`npm run check:smoke`（demo 10.1s）、`npm run check:offline`（先普通 build 再离线 demo 9.0s）均通过；blueprint 单独 `visual`（21.1s）、`smoke`（9.7s）与 `offline --query "?deck=blueprint"`（12.6s）也全部通过（`infos=1` 来自 blueprint 无图时 `image-preview-skipped` info）。根目录对 demo 截图显式运行 `sheets`（1.8s）并用 `ReadMediaFile` 打开 `sheet-05-zh-CN.jpg` 二次确认标签清晰、无错位。最终在 `examples/external-blueprint` 用 `npm ci` 干净重装（15.0s）后完整重跑 `check`（21.74s）、`check:visual`（21.2s）、`check:smoke`（9.2s）、`check:offline`（构建后 12.6s）、`build`（6.07s）、`verify-snapshot`、`probes`（13.5s）与 `sheets`（1.9s），全部退出码 0，且 `qa-baseline.json` 与 `qa-snapshot.json` 前后 SHA256 完全一致（证明比较与 verify 不写文件）。`examples/external-minimal` 刷新 `npm install` 锁文件后 `check`/`check:visual`/`check:smoke`/`check:offline`/`build`/`typecheck` 全过。最后 `app/dist/index.html` 保持普通课件构建产物（340,235 B / gzip 106,476 B，非 showcase），`app` 与两个外部工程 `dist/index.html` 的 `findForbiddenHtmlMarkers` 均为 0；根 `npm ls --depth=0` 退出 0，`packages/core/package.json` 版本保持 `0.1.0`；PowerShell 实测残留 headless Edge 进程数为 0、残留 QA/Vite Node 进程数为 0。

按实际收益逐项实施，不一次性堆砌：

1. 缩略拼图（Node 图像库，可选执行）。
2. 可配置字重／最小字号规则及工程蓝图可选 profile。
3. 自定义选择器探针、测量基线和容差比较。
4. 内容与页序快照／保真校验。
5. 图片预览、触屏等补充自动测试。
6. 将一套真实业务课件迁到独立目录或独立仓库，验证 `file:` 与后续版本升级流程。

不实施：

- JSON 页面模板系统；
- Python 正则 Codemod 作为官方升级工具；
- Scoped CSS 末尾覆盖块作为官方样式规范；
- 自动按高度阈值改写所有页面 `density`；
- 用外部 `createRequire` 绝对路径复用 QA 依赖；
- 按端口扫描并结束进程。

## 十五、必须自动化的正向与负向验收用例

QA 工具本身要有最小可运行测试（可用 Node 内置 `node:test`，不强制引入大型测试框架），覆盖以下场景。每条负向用例都必须断言非零退出码，而不只是看报告里有文字。

### 语言与内容

1. **中文单语课件**：只配置 `zh-CN`、部分页面固定英文文案，`check:content` 和对应 `check:visual` 通过。
2. **缺少日文／英文**：没有 `ja`、`en` 内容时不报翻译缺失。
3. **默认语言字段缺失**：`defaultLocale` 页面缺 `title` 或 `section` 时检查失败并指出字段路径。
4. **可选语言局部字段**：提供英文但缺 `bullets` 时，运行页面正确回退基础语言，内容检查不因“键集合不同”失败。
5. **重复页面 ID／含点 ID**：构建前或内容检查明确失败。

### QA 失败与报告

6. **人为制造溢出**：测试页添加超出画布的内容，`check:visual` 返回非零，报告有页面 ID、语言和截图路径。
7. **总览假阳性防护**：页面上存在 class 含 `overview` 的按钮但没有打开 dialog 时，smoke 不得判为总览已打开。
8. **语言菜单假阳性防护**：菜单关闭但 DOM 保留 option 节点时，不得判为打开。
9. **无限动画**：测试页添加 `iterations: Infinity` 动画，整轮 `settlePage()` 不卡死，也不为每页固定白等全部超时。
10. **reduced-motion 隐藏文字**：在 reduce 模式下制造应显示文字 `opacity: 0`，检查能报告该问题。
11. **脚本自身异常**：浏览器路径错误或服务器启动失败时返回非零，且清理已创建资源。

### 离线

12. **外部图片请求**：测试构建中加入运行时外部 `https://` 图片 URL，离线 QA 捕获请求并返回非零。
13. **纯内嵌离线课件**：静态导入 SVG 和 `?attachment` 附件，在 `offline: true` 与 `file://` 下通过全部页面遍历。

### 进程与隔离

14. 执行第九节 9.5 的全部进程测试。
15. **QA 不入包**：生产 bundle 模块列表无 QA、Playwright、QA 配置和 dev-only Bridge；检查 `dist/index.html` 不含测试 Bridge 特征标记。
16. **误把 QA 放进运行时**：在一个专门负向构建测试中模拟核心模块引用 QA 标记模块，模块边界检查必须失败。

## 十六、文档同步清单

实施各阶段时同步更新，不要等所有代码写完才补文档：

- `README.md`：新目录结构、快速开始、包边界、内置 demo／blueprint 预览方式和当前边界。
- `AGENTS.md`：只在导航或维护规则变化时更新；保留与现有主题文档的链接。
- `docs/architecture.md`：`DeckDefinition` 注入、内容命名空间、`defaultLocale` 回退、core／qa 包图。
- `docs/authoring.md`：按页面目录创建、Vue 模板复制、`defineSlide`、语言策略和资源位置；不再指导修改 `App.vue` 或公共字典。
- `docs/internationalization.md`：可选语言、默认语言回退、`useSlideI18n`、`locales` 与框架界面语言的区别。
- `docs/engineering-blueprint.md`：新页面目录、内容路径写法和保留的 `theme`／`density` 用法。
- `docs/development.md`：公共 API、新 npm scripts、AI 自检流程、端口与进程规则。
- `docs/deployment.md`：独立课件构建、`file://` 离线检查、QA 不入包验收。
- `docs/courseware-separation-plan.md`：在开头注明已被本文整合替代的细节，避免后续开发者按旧“三份大字典／JSON”方案施工。
- `docs/README.md`：维护本文与相关文档索引。

不需要因为纯结构迁移而机械改动三份框架界面语言文案。但如果移动了课件文案，必须确保三种原有译文不丢失。

## 十七、风险与控制

| 风险 | 控制方式 |
| --- | --- |
| 工作区已有 blueprint 未提交改动被覆盖 | 开工先记录 `git status`，逐文件小步修改，不用 git reset／checkout |
| 迁移页面内容时丢翻译 | 先按页生成结构化 content 并做旧新字典值快照比对，再删除旧字典 |
| `App`、演讲者、观众取词路径不一致 | 共用包装器、命名空间函数和 `useSlideI18n()` |
| 中文单语课件被三语言规则误伤 | 所有检查和验收以 `defaultLocale`／`locales` 为准，加入中文单语夹具 |
| QA 被 tree-shaking 侥幸排除但配置仍耦合 | 包级反向依赖检查＋最终 Rollup 模块图检查＋负向测试 |
| 自动 DOM 测量误报装饰元素 | `data-overflow` 为默认硬规则，通用 DOM 测量先去重并支持排除，配置后再升级硬失败 |
| QA 临时 server 泄漏或互相冲突 | 同进程 Vite API、`port: 0`、复用一个 server／browser、finally 清理、并发与失败测试 |
| Agent 继续手动起长期服务测 QA | 一键 QA scripts＋AGENTS 明确禁令＋QA 默认完全不依赖已有服务 |
| 包用源码导出时出现多个 Vue 实例 | `vue` peer dependency、workspace 本地版本一致、Vite `resolve.dedupe` |
| 上游升级引起 Props 不兼容 | 语义化版本、迁移说明、类型检查、QA 与显式依赖版本更新 |

## 十八、最终完成定义

只有同时满足以下条件，才能宣称方案完成：

1. `App.vue` 和公共框架字典不引用或包含具体业务课件。
2. 页面、内容、图片和附件都在课件自己的边界内；页面只使用 Vue SFC 与 TS `content`，无 JSON 页面描述。
3. 中文单语和固定文案课件可完整构建和通过与其配置相符的 QA。
4. `theme: 'engineering-blueprint'` 和 `density` 现有能力在默认、演讲者、观众路径保持正确。
5. demo 与 blueprint 原有语言内容迁移无丢失。
6. 至少一个独立目录的最小外部课件只通过 `@slidecraft/core` 公共 API 构建并离线运行。
7. `@slidecraft/qa` 支持 `content`、`visual`、`smoke`、`offline` 和统一 JSON 报告，硬失败均返回非零。
8. QA 默认自动使用临时 Vite server、系统分配端口和本机 Edge，不要求预启动长期 dev server；并发、失败、信号和外部 URL 模式测试通过。
9. 生产 `dist/index.html` 模块图中没有 QA 包、Playwright、QA 配置或 QA Bridge。
10. QA 截图和报告在课件目录外部工作产物区生成，不进入 `src/assets` 或离线 HTML。
11. 无头浏览器检查通过后，离线 `file://` 断网检查也通过；多屏演讲者模式按人工实机清单另行验收，不夸大自动化覆盖范围。
12. README、authoring、i18n、architecture、deployment、development、engineering-blueprint 和旧分离方案的状态说明均已同步。

> 阶段 5 完成时核对记录（12 条逐项确认）：
>
> 1. **已满足**：`packages/core/src/App.vue` 只接收 `deck` prop，框架字典 `i18n` 仅含 `app`/`showcase` 与运行时注册的 `decks` 根，core 源码不 import `decks/*`（有自动化边界测试）。
> 2. **已满足**：页面为按页聚合的 `slides/<id>/Slide.vue` + `defineSlide` TS `content`，图片/附件在课件目录内静态导入或 `?attachment`，无 JSON 页面描述渲染器。
> 3. **已满足**：中文单语 `zh-only` 夹具（部分固定英文文案）与 `partial-en` 通过 `check:content`、对应 `locales` 的 `visual`、`smoke` 及 `offline` 检查，自动化测试覆盖退出码 0。
> 4. **已满足**：`DeckDefinition.theme: 'engineering-blueprint'` 与 `Slide` `density`（`'auto'|'low'|'regular'|'full'`）在普通演示、演讲者当前/下一页预览和观众视图统一经 `DeckSlide` + `SlideViewport` 透传，主题样式作用域隔离；蓝图 profile 也显式可选且实测通过。
> 5. **已满足**：`decks/demo` 与 `decks/blueprint` 三语言内容在阶段 2 已做迁移前后深比对；阶段 5 外置 `examples/external-blueprint` 时再次自动化核对 `content`/`messages`/页序/`theme`/`locales` 与原 `decks/blueprint` 完全一致。
> 6. **已满足**：`examples/external-minimal` 独立目录、`file:` 安装、只经 `@slidecraft/core` 公共入口构建并通过离线 `file://` 检查；另有 9 页三语言独立工程 `examples/external-blueprint` 完成同样验证。
> 7. **已满足**：`@slidecraft/qa` 支持 `content`、`visual`、`smoke`、`offline`（并新增 `sheets`、`probes`、`snapshot`、`verify-snapshot`）与统一 JSON 报告（`report.json` + `<command>-report.json`），硬失败均真实非零退出（自动化测试逐项断言子进程 `status !== 0`）。
> 8. **已满足**：QA 默认内部 Vite server 系统分配空闲端口 + 本机 Edge，`--base-url` 先探测不 fallback 且不关闭外部服务；§9.5 全部进程测试（端口预占、并发双 visual 不同端口、端口释放、失败非零清理、SIGINT/SIGTERM 清理、外部 URL 存活、`offline` 零 TCP 监听）在测试套件中持续通过；`sheets` 有缓存图时不启动 server/浏览器，`snapshot`/`verify-snapshot` 不启动浏览器。
> 9. **已满足**：生产 `app/dist/index.html` 与两个外部示例 `dist/index.html` 模块图均无 QA 包、Playwright、QA 配置或 QA Bridge，HTML 特征字符串检查通过（`moduleGraphGuard` 在每次构建期拦截 + 测试断言单一 Vue 模块）。
> 10. **已满足**：QA 截图、报告、缩略拼图 `sheets/` 均生成在 `<cwd>/.slidecraft-qa/`（或显式 `--out-dir` 工作产物目录，已 gitignore），不进 `src/assets`，也不进入离线 HTML。
> 11. **部分自动满足，多屏部分保留人工实机验收**：无头浏览器检查后离线 `file://` + `offline: true` 断网检查通过（demo/blueprint/external-minimal/external-blueprint 与夹具均有自动化覆盖）；**多屏演讲者模式（Window Management 权限、真实副屏弹窗与双屏同步、指定屏幕全屏、用户激活限制）未声称自动化已覆盖，须按人工实机清单另行验收**。此项中的多屏部分因此属于「已如实划分边界并保留人工验收」，而非宣称自动完成。
> 12. **已满足**：根 `README.md`、根 `AGENTS.md`、`packages/core/README.md`、`packages/core/MIGRATION.md`、`packages/qa/README.md`、`docs/development.md`、`docs/authoring.md`、`docs/engineering-blueprint.md`、`docs/architecture.md`、`docs/deployment.md`、`docs/internationalization.md`、`docs/courseware-separation-plan.md`（顶部状态）、`docs/README.md`、外部示例 README/AGENTS 及本方案状态说明均已同步。

## 十九、新对话中的推荐启动指令

把下面内容连同本文路径一起发给新对话即可：

```text
请阅读 AGENTS.md 和 docs/ai-coding-friendly-plan.md，并严格按该方案实施。
先检查当前工作区的未提交改动，保留现有工程蓝图主题及其他用户修改，不要 reset 或 commit。
本次只实施阶段 X（如用户未指定则从最早未完成阶段开始），完成后执行该阶段全部类型检查、构建、QA 与负向验收，并同步受影响文档。
不要引入 JSON 页面描述，不要强制课件三语言齐全，不要让 QA 或 Playwright 进入生产 HTML。
```
