# 课件制作

SlideCraft 的页面结构使用 **Vue SFC**（不引入 JSON 页面描述），页面本地化内容放在与页面同目录的 TypeScript `content` 对象中。**不要求三语言齐全**：可以只做中文，也可以只给部分页面、部分字段提供英文或日文。

当前有两类课件位置：

- **仓库内示例／开发外壳课件**：`decks/<course>/`（内置示例为 `decks/demo/` 和 `decks/blueprint/`），由框架开发组装层 `app/src/main.ts` 选择并传给 `createSlideCraftApp({ deck })`。
- **独立外部课件**：自己的目录或独立仓库（如示例 [`examples/external-minimal/`](../examples/external-minimal/)），通过 `"@slidecraft/core": "file:..."` 安装依赖，拥有自己的 `index.html`、`src/main.ts` 和 `vite.config.ts`。

无论哪类课件，框架代码一律只通过 `@slidecraft/core` 公共入口导入，**禁止**深层导入 `packages/core/src/...` 或 `../../core/...` 等内部路径。

## 0. 选择视觉主题（可选）

SlideCraft 默认使用默认主题（`default`）；工程培训、架构讲解或流程说明类课件可以在 `defineDeck` 中主动选用内置的工程蓝图主题：

```ts
import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import orderApi from './slides/order-api'
import messages from './messages'

export const myCourse = defineDeck({
  id: 'my-course',
  defaultLocale: 'zh-CN',
  locales: ['zh-CN'],
  theme: 'engineering-blueprint', // 省略则为默认主题 'default'
  messages,
  slides: [cover, orderApi],
})
```

- 工程蓝图会自动统一页面标题（48px）、卡片（白底 1px 描边无顶部彩条）、结论条、表格首列、功能色语义和图节点配色。
- 它支持 `Slide` 的 `density` 属性（`'auto' | 'low' | 'regular' | 'full'`，不另造枚举），按实际内容高度决定成组居中或顶部对齐，页脚固定、结论跟随内容。
- 未启用主题的课件外观完全不变。

完整规范见[工程蓝图主题](engineering-blueprint.md)。开发模式下可打开 `http://localhost:7100/?deck=blueprint`（或构建后打开 `dist/index.html?deck=blueprint`）预览内置的 9 页蓝图示例课件（源码在 `decks/blueprint/`）。

## 1. 创建按页面聚合的目录

复制 `decks/demo/` 的结构并改名：

```text
decks/my-course/
├─ package.json                     # 可选（纳入根 workspaces 时建议建，声明 @slidecraft/core 与 vue）
├─ index.ts                         # defineDeck：id、语言、theme、messages、slides 顺序
├─ messages.ts                      # 课件级多语言 title、subtitle
├─ assets/                          # 课件专属图片、SVG、附件（就近也可放 slides/<id>/ 下）
└─ slides/
   ├─ cover/
   │  ├─ Slide.vue                  # 页面组件（普通 Vue SFC）
   │  └─ index.ts                   # defineSlide：id、component、content
   └─ order-api/
      ├─ Slide.vue
      └─ index.ts
```

- `slides` 数组顺序决定页序；新增、删除、排序页面只需改 `index.ts` 的 `slides` 数组和对应子目录。
- 每个 `defineSlide` 的 `id` 必须非空、在当前课件内唯一且**不含 `.`**（建议与目录名一致，如 `'order-api'`）。`deck.id` 同样非空且不含 `.`。
- 不需要在 `slides` 注册表里另外抄一遍中文 `title/section/duration/notes`，所有元数据只存于各语言的 `content`。
- 若给课件建 `package.json` 并纳入根 `workspaces`，`dependencies` 声明 `"@slidecraft/core": "file:../../packages/core"` 与 `"vue": "^3.5.13"`，在根目录运行 `npm install` 即可。

## 2. 复制公共页面模板（推荐起点）

仓库在 `templates/slides/` 维护 7 个可直接复制的普通 Vue SFC 模板，每个模板配一个同名 `.ts` 内容定义示例（演示 `defineSlide` + `content`）：

| 模板文件 | 配套内容示例 | 适用场景 | `density` 示例 |
| --- | --- | --- | --- |
| `CoverSlide.vue` | `CoverSlide.ts` | 深色封面 + `TitleLayout` + 标签 | 封面（`dark`） |
| `BulletSlide.vue` | `BulletSlide.ts` | 要点列表 + `Callout` 结论 | `auto` |
| `TwoColumnSlide.vue` | `TwoColumnSlide.ts` | 左右双栏 `Card` 组对照 | `regular` |
| `CodeExplainSlide.vue` | `CodeExplainSlide.ts` | 左 `CodeBlock` + 右要点 `BulletList` | `regular` |
| `DataTableSlide.vue` | `DataTableSlide.ts` | `DataTable` 主表 + 结论条 | `regular` |
| `ArchitectureSlide.vue` | `ArchitectureSlide.ts` | `ArchitectureDiagram` 主图 + 结论 | `low` |
| `CustomSlide.vue` | `CustomSlide.ts` | 自定义 HTML/CSS 网格（引用主题变量） | `auto` |

使用方法：

1. 把 `templates/slides/<Name>Slide.vue` 复制到你的课件 `slides/<my-page>/Slide.vue`。
2. 参考 `templates/slides/<Name>Slide.ts` 新建 `slides/<my-page>/index.ts`，把 `id` 改成你的页面 ID，`content` 改成你的文案，保留 `title` 和 `section`。
3. 在 `slides/<id>/index.ts` 中检查 `import { defineSlide } from '@slidecraft/core'` 与 `import SlideComponent from './Slide.vue'` 正确无误；模板中的 `@slidecraft/core` 导入**不需要改动**。
4. 在课件 `index.ts` 的 `slides` 数组中按顺序加入该页。
5. 搭配工程蓝图时，在 `defineDeck` 写 `theme: 'engineering-blueprint'`；模板里的 `density="auto"`、`"low"` 或 `"regular"` 会自动生效。`templates/slides/index.ts` 中的 `templateExampleDeck` 就是一份启用蓝图主题的完整示例课件，且已通过 `app` 类型检查与 `node:test` 编译渲染测试。

## 3. 编写页面 `Slide.vue`

所有框架组件、类型和取词 API 都从 `@slidecraft/core` 导入：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { BulletList, ImageFigure, Slide, TwoColumn, useSlideI18n } from '@slidecraft/core'
import flowImage from '../../assets/flow.svg'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <Slide
    :eyebrow="t('eyebrow')"
    :title="t('title')"
    :subtitle="t('subtitle')"
    :duration="t('duration')"
    footer="业务开发培训"
  >
    <TwoColumn ratio="1.2fr 0.8fr">
      <template #left>
        <BulletList :items="bullets" />
      </template>
      <template #right>
        <ImageFigure :src="flowImage" :alt="t('imageAlt')" />
      </template>
    </TwoColumn>
  </Slide>
</template>
```

- 字符串用 `t('field')`（支持 `{param}` 插值参数：`t('welcome', { name })`）；数组、对象用 `computed(() => tm<T>('field'))`，确保切换语言后响应式更新。
- 可选字符串字段若不想为缺省写检查提示，可用 `tm<string | undefined>('subtitle') ?? ''`（公共模板即采用这一写法），避免对不存在的可选字段调用 `t()`。
- 也可在页面中直接写固定中文、英文或其他语言文案（例如命令、代码、专有名词、固定英文术语），切换语言时保持不变是完全合法的，不会被检查判为错误。
- `useSlideI18n()` 只能在 `DeckSlide` 包装的页面（框架普通、演讲者当前页／下一页、观众视图均已自动包装）或其子组件中使用；在包装器外调用会抛出错误。
- 框架按钮等界面标签使用 `useI18n().t('app.xxx')`，不要用 `useSlideI18n` 读取 `app.*`。

特殊页面可以直接编写 HTML、CSS 或 SVG，不必强行套用现有组件。深色页面使用 `<Slide dark>`，并使用 `--on-dark`、`--on-dark-muted`、`--accent-on-dark` 等主题变量。工程蓝图主题下还可使用 `.bp-icon`、`.bp-number` 和 `.bp-svg-*` 辅助类，正文不要低于 20px。

## 4. 编写页面内容 `slides/<id>/index.ts`

每页用 `defineSlide` 定义 `id`、`component` 和 `content`：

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
      notes: '介绍订单查询的请求与响应流程。',
      eyebrow: '01 · 核心流程',
      subtitle: '从接收请求到返回响应',
      bullets: ['接收请求', '查询数据', '组装响应'],
      imageAlt: '订单查询流程图',
    },
    en: {
      title: 'Order Query API',
      section: 'Core Flow',
      duration: '5 min',
      notes: 'Walk through the order query request and response.',
      eyebrow: '01 · Core Flow',
      subtitle: 'From request to response',
      bullets: ['Receive request', 'Query data', 'Build response'],
      imageAlt: 'Order query flow diagram',
    },
  },
})
```

规则：

- `defineSlide` 通过泛型保留 `content` 字面类型；TS 类型 `SlideContent` 要求每个提供的语言对象含 `title`、`section` 字符串（运行时 `check:content` 强制校验基础语言必填、非基础语言只校验已提供字段类型）。
- 非基础语言缺字段时运行时自动回退到课件 `defaultLocale`，不要求不同语言的键集合完全一致。
- `content` 支持字符串、有限数字、布尔值以及由它们组成的数组和普通对象；不要放函数、组件实例或 `null` / `undefined` 字段值。

## 5. 编写课件级 `messages.ts` 与 `index.ts`

`messages.ts` 放课件级多语言信息（基础语言 `title` 必填，`subtitle` 可选）：

```ts
export default {
  'zh-CN': {
    title: '业务开发培训',
    subtitle: '订单查询 API',
  },
}
```

课件 `index.ts` 用 `defineDeck` 汇总并决定页序：

```ts
import { defineDeck } from '@slidecraft/core'
import cover from './slides/cover'
import orderApi from './slides/order-api'
import messages from './messages'

export const myCourse = defineDeck({
  id: 'my-course',
  defaultLocale: 'zh-CN',           // 可省略，默认 'zh-CN'
  locales: ['zh-CN'],               // 本课件启用/巡检的语言；可省略（默认 [defaultLocale]）
  messages,
  slides: [cover, orderApi],
})

export default myCourse
```

`defaultLocale` 与 `locales` 约束：

- `defaultLocale` 可选 `'zh-CN' | 'ja' | 'en'`，默认 `'zh-CN'`，是课件内容的最终回退语言。
- 如果提供 `locales`，其中必须包含 `defaultLocale`，元素来自上述三种支持语言。只配 `locales: ['zh-CN']` 完全合法。
- `locales` 未提供时，有效语言列表为 `[defaultLocale]`（辅助函数 `getDeckLocales(deck)` 从 `@slidecraft/core` 导出）。

## 6. 在应用中启用课件

### 仓库内开发预览

不要修改 `App.vue`。编辑开发组装入口 `app/src/main.ts`，在调用 `createSlideCraftApp()` 前选择课件：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import { myCourse } from '../../decks/my-course'

createSlideCraftApp({
  deck: myCourse,
})
```

如需保留内置 `?deck=blueprint` 参数切换，可仿照 `main.ts` 中现有的 `URLSearchParams` 逻辑选择不同 `deck` 对象。`createSlideCraftApp` 会在挂载前自动调用 `registerDeckMessages(deck)` 把内容注册到 `decks.<deck.id>`，普通演示、总览、备注、浏览器标题、演讲者视图和观众视图统一从这份数据读取（没有 `messageRoot` 参数）。

### 独立外部课件（`file:` 依赖）

参考可直接运行的 [`examples/external-minimal/`](../examples/external-minimal/)：

1. 在独立目录创建 `package.json`：`dependencies` 中写 `"@slidecraft/core": "file:../../packages/core"`（按实际相对路径）和 `"vue": "^3.5.13"`；`devDependencies` 写 `vite`、`@vitejs/plugin-vue`、`vite-plugin-singlefile`、`typescript`、`vue-tsc`。
2. 独立运行 `npm install`（本目录刻意不加入根 `workspaces`，所以不会复用工作区根依赖树）。
3. 页面组件、`defineSlide` / `defineDeck` / `createSlideCraftApp` 全部从 `@slidecraft/core` 导入：

   ```ts
   // src/main.ts
   import { createSlideCraftApp } from '@slidecraft/core'
   import deck from './deck'

   createSlideCraftApp({ deck })
   ```

4. `vite.config.ts` 使用 `base: './'`、`resolve: { dedupe: ['vue', '@lucide/vue'] }`、`attachmentLimits()`（来自 `@slidecraft/core/vite`）、`vue()`、`viteSingleFile()` 以及单文件资源内联配置，确保只有一个 Vue 运行时。
5. 运行 `npm run typecheck` 与 `npm run build`，直接用浏览器打开 `dist/index.html`。

## 7. 添加图片和其他资源

图片、SVG 和附件放在**课件自己的目录**（如 `decks/my-course/assets/` 或 `slides/<id>/assets/`）内，通过 ES Module 静态导入（按页面目录深度写正确的相对路径）：

```ts
import architectureImage from '../../assets/architecture.svg'
```

```vue
<ImageFigure :src="architectureImage" alt="系统架构图" />
```

推荐 SVG、WebP 或压缩后的 PNG。不要运行时 `fetch()` 本地资源，也不要依赖 CDN、远程字体或远程脚本。只有多个课件或框架／展示站本身共用的资源才放到共享资源目录（展示站自用资源在 `app/src/showcase/assets/`）。`ImageFigure` 默认支持点击放大，装饰性图片可设置 `:zoomable="false"`。

### 添加可下载附件

将附件放入课件的 `assets/`（如 `assets/attachments/practice.zip`），使用 `?attachment` 导入并传给 `AttachmentDownload`：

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

`?attachment` 由 `attachmentLimits` 插件在构建时校验原始文件大小并生成 Base64 Data URL（已在消费方 Vite 配置中通过 `@slidecraft/core/vite` 注册）。默认单个附件不超过 10MiB，全部附件总计不超过 30MiB，重复导入同一文件只计算一次。同时确保消费方 `src/env.d.ts`（或同名声明文件）包含 `declare module '*?attachment'` 声明。

## 8. 检查页面

在 `app/` 下执行（或从根目录用对应 workspace 脚本）：

```bash
npm run check:content                                              # 默认同时检查 demo 与 blueprint
npm run check:content -- --entry ../decks/my-course/index.ts       # 检查指定课件入口（--entry 可重复）
npm run check                                                      # app typecheck（含 templates）+ 内置示例内容检查
npm run build                                                      # 类型检查 + 单文件构建到 app/dist/index.html
```

`check:content` 通过 Vite `createServer`（`port: 0`、`configFile: false`、含 `attachmentLimits()` 和 `vue()`、`resolve.dedupe: ['vue']`、`ssrLoadModule` 并在 `finally` 关闭 server）真实加载 `.vue`、SVG 与 `?attachment` 模块图，校验 ID、语言配置、基础语言必填字段、`MessageValue` 类型、组件有效性以及静态 `density`/`theme` 合法值；**不会**因为缺 `ja`/`en`、各语言键集合不同或固定英文文案没翻译而报错。

开发环境中还需人工或浏览器检查：

- 控制台没有 `[SlideCraft]` 内容溢出警告，页面没有红色溢出轮廓。
- 启用语言的页面正文、总览、备注和浏览器标题正确；非基础语言缺字段时回退到 `defaultLocale` 且不出现路径字符串。
- 翻页、Hash 定位、图片预览、演讲者预览和全屏正常。
- `theme: 'engineering-blueprint'` 与 `density` 效果正常。
