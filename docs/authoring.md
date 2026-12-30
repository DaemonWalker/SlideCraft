# 课件制作

SlideCraft 的页面结构使用 **Vue SFC**（不引入 JSON 页面描述），页面本地化内容放在与页面同目录的 TypeScript `content` 对象中。**不要求三语言齐全**：可以只做中文，也可以只给部分页面、部分字段提供英文或日文。

当前有两类课件位置：

- **仓库内示例／开发外壳课件**：`decks/<course>/`（内置示例为 `decks/demo/` 和 `decks/blueprint/`），由框架开发组装层 `app/src/main.ts` 选择并传给 `createSlideCraftApp({ deck })`。
- **独立外部课件**：自己的目录或独立仓库（最小示例 [`examples/external-minimal/`](../examples/external-minimal/)，完整 9 页三语言蓝图外置示例 [`examples/external-blueprint/`](../examples/external-blueprint/)），通过 `"@slidecraft/core": "file:..."` 安装依赖，拥有自己的 `index.html`、`src/main.ts`、`vite.config.ts` 和独立 `package-lock.json`。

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

1. 在独立目录创建 `package.json`：`dependencies` 中写 `"@slidecraft/core": "file:../../packages/core"`（按实际相对路径）和 `"vue": "^3.5.13"`；`devDependencies` 写 `"@slidecraft/qa": "file:../../packages/qa"`、`vite`、`@vitejs/plugin-vue`、`vite-plugin-singlefile`、`typescript`、`vue-tsc`。并配置统一 QA scripts（无递归调用）：

   ```json
   {
     "scripts": {
       "dev": "vite --host 127.0.0.1",
       "typecheck": "vue-tsc --noEmit",
       "check:content": "slidecraft-qa content",
       "check": "npm run typecheck && npm run check:content && npm run build:offline",
       "check:visual": "slidecraft-qa visual",
       "check:offline": "npm run build:offline && slidecraft-qa offline",
       "check:smoke": "slidecraft-qa smoke",
       "build:offline": "npm run build",
       "build": "npm run typecheck && vite build"
     }
   }
   ```

2. 独立运行 `npm install`（本目录刻意不加入根 `workspaces`，在自身目录生成锁文件和 `node_modules/.bin/slidecraft-qa` shim，不需要也不允许依赖外部 `.qa/node_modules`）。`package.json` 旁的 `AGENTS.md` 直接复制 `packages/qa/templates/AGENTS.md`（覆盖 §12 全部 11 条规则，可直接作为 AI 助手的项目约定）。
3. 页面组件、`defineSlide` / `defineDeck` / `createSlideCraftApp` 全部从 `@slidecraft/core` 导入：

   ```ts
   // src/main.ts
   import { createSlideCraftApp } from '@slidecraft/core'
   import deck from './deck'

   createSlideCraftApp({ deck })
   ```

4. `vite.config.ts` 使用 `base: './'`、`resolve: { dedupe: ['vue'] }`（**只 dedupe `'vue'`**，不强 dedupe `'@lucide/vue'`，原因见 `examples/external-minimal/README.md`）、`attachmentLimits()`（来自 `@slidecraft/core/vite`）、`vue()`、`viteSingleFile()`、`moduleGraphGuard()`（来自 `@slidecraft/qa/module-graph`，Node 构建期守卫）以及单文件资源内联配置，确保只有一个 Vue 运行时且 QA 不入包。
5. 执行检查与构建：`npm run check`、`npm run check:visual`、`npm run check:smoke`、`npm run check:offline`，最后用浏览器直接打开 `dist/index.html` 人工抽查。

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

所有内容检查与浏览器 QA 统一由 `@slidecraft/qa` 的 `slidecraft-qa` CLI 提供（根目录和 `app/` 的 `check:content` 已直接转发给它；`app/scripts/` 下的旧脚本保留为兼容包装）：

```bash
# 仓库根目录：
npm run check:content                                              # 默认同时检查 demo 与 blueprint
npm run check:content -- --entry decks/my-course/index.ts          # 检查指定课件入口（--entry 可重复）
npm run check                                                      # typecheck（core+app+qa）+ check:content
npm run check:visual                                               # demo 截图 + 溢出检查 + reduced-motion pass
npm run check:smoke                                                # demo 框架交互冒烟
npm run check:offline                                              # 先普通 build，再 file:// offline:true 断网检查

# 独立外部课件（examples/external-minimal 或复制它的新课件目录）：
npm run check                                                      # typecheck + check:content + build:offline
npm run check:visual -- --slides 1,3 --locales zh-CN               # 局部复验（支持页码区间如 1-3）
npm run check:offline                                              # 先 build:offline 再离线检查
```

`check:content`（即 `slidecraft-qa content`）在进程内用 Vite `createServer`（系统分配空闲端口、`configFile: false`、含 `attachmentLimits()` 和 `vue()`、`resolve.dedupe: ['vue']`、`ssrLoadModule` 并在 `finally` 关闭 server）真实加载 `.vue`、SVG 与 `?attachment` 模块图，校验 ID、语言配置、基础语言必填字段、`MessageValue` 类型、组件有效性以及静态 `density`/`theme` 合法值；**不会**因为缺 `ja`/`en`、各语言键集合不同或固定英文文案没翻译而报错。

视觉与离线检查要点：

- **无需手动启动 `npm run dev`**：`visual`/`smoke` 内部自动启动临时 Vite server（用完即关），只在显式传 `--base-url <url>` 时复用外部服务。
- `visual` 截图在 `<out-dir>/screenshots/visual/`（默认 `.slidecraft-qa/screenshots/visual/`），尺寸严格为 1920×1080，文件名含页码、页面 ID 和语言；`report.json` 中失败项含 `rule`、`pageId`/`slideId`、`pageIndex`、`locale`、`phase` 与截图相对路径。视觉任务必须实际打开失败页和代表页截图查看。
- 默认硬失败：`data-overflow`、`pageerror`、`[SlideCraft]` 溢出警告、图片加载失败（以及离线的外部 http/https 请求与 console error）。`dom-overflow` 通用 DOM 越界测量默认是 `warning`，可通过 `slidecraft.qa.config.ts` 的 `rules` 或 `domOverflow` 配置调整。
- 独立 `reduced-motion` pass 默认随 `visual` 执行（可用 `--no-reduced-motion` 临时跳过），检查 reduce 模式下溢出与应可见文字 `opacity: 0`；交互步骤有意隐藏的文字可加 `data-qa-ignore` 或在 `reducedMotion.excludeSelectors`/`excludeSlides` 中排除。
- 独立课件可在根目录放 `slidecraft.qa.config.ts` 声明 `locales`、`rules` severity、`reducedMotion`/`domOverflow` 排除项以及阶段 5 的 P1 配置；该文件只能由 QA CLI 在 Node 加载，**不要**在课件入口或 `index.html` 中引用，QA 代码与配置绝不会进入 `dist/index.html`（由 `moduleGraphGuard` 验证）。

### P1 增强配置示例（字阶 profile、测量基线、保真快照与缩略拼图）

以下能力均可按课件需求选用；完整契约见 [`packages/qa/README.md`](../packages/qa/README.md)，真实可运行示例见 [`examples/external-blueprint/`](../examples/external-blueprint/)（蓝图 profile + probes 基线 + 内容快照均已提交配置文件和基线文件）：

```ts
// slidecraft.qa.config.ts（只由 QA CLI 加载）
export default {
  // 1. 可配置字重/最小字号（默认不开启；普通主题绝不自动套用蓝图字阶）
  typography: {
    enabled: true,
    preset: 'engineering-blueprint', // 可选：蓝图 preset（400/600/700/800，minFontSize 20，内置语义 18px 例外）
    // 也可以不用 preset，写自定义规则：
    // allowedFontWeights: [400, 600, 700, 800],
    // minFontSize: 20,
    // exceptions: ['[data-font-size-exception]', '.my-footer-label'],
    // exceptionMinFontSize: 18,      // 可选：限制 exceptions 内最低字号（不设则豁免 minFontSize）
    // severity: 'error',             // 也可用 rules['typography-font-weight' / 'typography-font-size'] 覆盖
  },

  // 2. 自定义选择器测量基线（配置非空 probes 后 visual 自动比较，也可单独 slidecraft-qa probes）
  baselineFile: 'qa-baseline.json', // 建议放项目内可提交路径（不要放已 gitignore 的 .slidecraft-qa/）
  probeTolerancePx: 2,              // 像素容差，默认 2px
  probes: [
    {
      name: 'content-block',
      selector: '.slide__content',
      pages: [2, 'concept'],        // 可选：页码数字或页面 id；省略则全部巡检页
      fields: ['top', 'left', 'width'], // 可选 top/bottom/left/width/height/right，默认 top/left/width/height
      spacing: { selector: '.slide__title', axis: 'vertical' }, // 垂直间距 = target.top - other.bottom（另一选择器底边到本元素顶边）
    },
  ],

  // 3. 内容与页序保真快照（仅建议用于「只改样式/布局，不改文案和页序」的任务前后核对）
  snapshot: {
    file: 'qa-snapshot.json',       // 默认 qa-snapshot.json，可用 --file 覆盖
    allowChanges: ['content.*.*.notes'], // 可选 dot-path 允许修改规则
  },
}
```

使用要点：

- **字阶扫描口径**：computed `font-size` 是 1920×1080 逻辑 CSS px（CSS `transform: scale(...)` 不影响它），字重解析 computed `font-weight`；只统计可见元素的非空直属文本节点（跳过 `display:none`、`visibility:hidden`、祖先链 `opacity < 0.05`、零尺寸、`data-qa-ignore`、`aria-hidden="true"`），嵌套相同文本去重只报最具体元素。开启 `error` 级后违规报 `typography-font-weight` / `typography-font-size`（`phase: 'typography'`）并非零退出，issue 带 `pageId`、`locale`、`selector` 与实际 `fontSize`/`fontWeight`。自定义 18px 编号或短标签可加语义属性 `data-font-size-exception`（蓝图 profile 已识别该属性），不必把业务 class 名写进通用规则。
- **测量基线纪律**：只有 `slidecraft-qa probes --update-baseline`（或 `visual --update-baseline`）会改写 `baselineFile`，普通比较绝不改写（mtime 与内容不变）。比较失败（超容差 `probe-baseline-mismatch`、缺基线记录、找不到选择器）退出码非零并在报告输出 `baseline`/`current`/`delta` 前后数值；`--update-baseline` 若遇到找不到选择器的错误也拒绝写入基线。局部 `--slides`/`--locales` 更新只替换对应范围条目。更新基线前先打开截图确认布局变化是预期的。
- **保真快照与 `allowChanges`**：
  - `npx slidecraft-qa snapshot --entry src/deck/index.ts`（或 `--file` 指定路径）通过 Vite `ssrLoadModule` 读取解析后的运行时 deck，记录页 ID 顺序 `slideIds`、每页各语言完整 `content`、`messages`、组件 SFC `__file` 相对路径标识与 `deck` 元数据；支持 `--update` 参数。仓库根同时匹配 demo/blueprint 两个默认入口时需显式 `--entry`。
  - `npx slidecraft-qa verify-snapshot` 绝不改写快照文件（快照缺失直接非零退出；传 `--update` 参数错误返回 2）。任何未被 `allowChanges` 覆盖的页序（`slideIds`）、`content`、`messages`、组件引用或 `deck` 元数据差异都会报 `error`（退出码非零）并指出字段路径（如 `content.cover.zh-CN.title`）和前后摘要。
  - dot-path 匹配规则：按 `.` 分段，`*` 匹配单段，`**` 匹配零或多段；模式匹配路径本身或其任意前缀段（如 `content.*.*.bullets` 命中 `content.cover.zh-CN.bullets` 与 `content.cover.zh-CN.bullets.0`）。内容路径为 `content.<slideId>.<locale>.<字段>`；页序路径为 `slideIds`（默认严格保护，除非显式写 `slideIds` 允许规则）。生效规则是快照内 `allowChanges`、配置 `snapshot.allowChanges` 与 `--allow` 的并集。
- **缩略拼图 `sheets` 与 AI 走查**：
  - `check:visual` 默认**不会**生成拼图。显式运行 `npx slidecraft-qa sheets`（在跑过 `visual` 的目录下）会用 `sharp` 直接拼接已有 `.slidecraft-qa/screenshots/visual/` 截图，不启动浏览器；默认 3 列 × 2 行六宫格（可用 `--columns`/`--rows`/`--per-sheet` 调整），按 `locale` 分组避免混语言，带 `#页码 页面ID (locale)` 标签。
  - 产物在 `.slidecraft-qa/sheets/`：`sheet-XX-<locale>.jpg`（默认 JPEG 640px 缩略宽，整张 2016×924）与 `sheets.json` 映射清单。AI 先看拼图走查整体一致性，再按 `sheets.json` 回查有疑点单页。若指定 `--from-dir <dir>` 直接拼指定 PNG 目录（无图报错退出非零，不重开浏览器）；默认目录无缓存截图时会先自动跑一次 `visual`（可用 `--no-visual-fallback` 改为报错或 `--run-visual` 强制先跑）。
  - `sheets` 依赖 `sharp` 声明在 `@slidecraft/qa` 自身 `dependencies`，外部 `file:` 独立 `npm install` 同样可用，无需 Python/Pillow，产物不进 `src/assets` 或离线 HTML。

### 冒烟中的图片预览与触屏手势

- `smoke` 对页面上的可放大图片（语义定位 `button[aria-haspopup="dialog"]`，即 `ImageFigure` 默认 `zoomable: true` 按钮）自动验证：打开后存在可见 `dialog[open]`（含 `getByRole('dialog')` 与图片可见断言）且焦点进入弹层；Escape 关闭和点击关闭按钮关闭两条路径都断言弹层消失、焦点精确回到原触发按钮。课件没有可放大图片时明确记为 skipped 并写一条 `image-preview-skipped` info，不影响退出码。
- `smoke` 也通过 CDP `Input.dispatchTouchEvent` 验证 core 在 `.deck-stage` 上实现的水平滑动翻页（阈值 `|dx| > 60` 且 `|dx| > |dy| * 1.3`），覆盖左滑下一页、右滑上一页、60px 恰好不翻、小位移不翻与垂直主导滑动不翻。
- 仍保留人工验收：多屏 Window Management 权限、双屏同步、真实副屏弹窗、指定屏幕全屏、用户激活限制与真实触屏硬件手感。

仍需人工／实机补充检查：

- 双屏演讲者模式、多屏权限与弹窗拦截回退（无头自动化不声称覆盖真实副屏体验）。
- 有头全屏视觉效果与演示手感；总览/备注/帮助和语言菜单的键盘交互已由 `smoke` 自动验证，异常时可在浏览器中复查。
