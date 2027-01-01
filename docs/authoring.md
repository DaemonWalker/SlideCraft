# 课件制作

SlideCraft 的页面结构使用 **Vue SFC**（不引入 JSON 页面描述），页面本地化内容放在同目录 TypeScript `content` 对象中。**不要求三语言齐全**：可以只做中文，也可以只给部分页面、部分字段提供英文或日文。

两类课件位置：

- **仓库内课件**：`decks/<course>/`（内置 `decks/demo/`、`decks/blueprint/`），由开发组装层 `app/src/main.ts` 传给 `createSlideCraftApp({ deck })`。
- **独立外部课件**：自己的目录或仓库，参考 [`examples/external-minimal/`](../examples/external-minimal/) 和 [`examples/external-blueprint/`](../examples/external-blueprint/)，通过 `file:` 安装 `@slidecraft/core` 与 `@slidecraft/qa`，拥有自己的 `package.json`、lockfile、`index.html`、`src/main.ts` 与 `vite.config.ts`。

框架组件、类型和 API 一律从 `@slidecraft/core` 公共入口导入，**禁止**深引 `packages/core/src/...`。

## 0. 选择视觉主题（可选）

默认主题为 `'default'`；工程培训、架构或流程讲解可在 `defineDeck` 中设置 `theme: 'engineering-blueprint'`。蓝图会自动统一标题、卡片、结论条、表格与图节点样式，并用 `Slide` 的 `density`（`'auto' | 'low' | 'regular' | 'full'`）控制空间分配；未声明该主题的课件外观不变。

启用示例、色板、字阶与 `density` 规范统一见[工程蓝图主题](engineering-blueprint.md#1-启用主题)。预览内置 9 页蓝图示例可打开 `http://localhost:7100/?deck=blueprint`（或离线 HTML 加 `?deck=blueprint`）。

## 1. 创建按页面聚合的目录

参考 `decks/demo/` 结构：

```text
decks/my-course/
├─ package.json                     # 可选（纳入根 workspaces 时建议建）
├─ index.ts                         # defineDeck：id、语言、theme、messages、slides 顺序
├─ messages.ts                      # 课件级多语言 title、subtitle
├─ assets/                          # 课件专属图片、SVG、附件（也可就近放 slides/<id>/ 下）
└─ slides/
   ├─ cover/
   │  ├─ CoverSlide.vue             # 页面组件（首选 <PageName>Slide.vue 命名）
   │  └─ index.ts                   # defineSlide：id、component、content
   └─ order-api/
      ├─ OrderApiSlide.vue
      └─ index.ts
```

- 新建页面文件首选 `slides/<id>/<PageName>Slide.vue`（与 `templates/slides/` 源文件名一致，复制后无需改名），避免与框架外壳组件 `Slide` 同名。若沿用旧式 `slides/<id>/Slide.vue`（`decks/demo`、`decks/blueprint` 现存页面即此命名），模板里写 `<Slide>` 必须显式 `import { Slide } from '@slidecraft/core'`，或推荐 `import { Slide as SlideLayout } from '@slidecraft/core'` 后写 `<SlideLayout>`；漏 import 会让 Vue 把 `<Slide>` 解析为当前文件自身而自递归栈溢出，`content` 检查会以 `slide-self-reference`（`bypassRules` 默认 `error`）直接拦截。
- `slides` 数组顺序决定页序；增删或排序页面只改 `index.ts` 的 `slides` 数组和对应目录。
- `slide.id` 与 `deck.id` 必须非空且不含 `.`；`slide.id` 在课件内唯一（建议与目录名一致）。
- 不在 `slides` 注册表另存一份 `title/section/duration/notes`；这些元数据只存各语言 `content`。
- 若给 `decks/my-course` 建 `package.json` 并纳入根 workspaces，`dependencies` 声明 `"@slidecraft/core": "file:../../packages/core"` 与 `"vue": "^3.5.13"`，然后在根目录运行 `npm install`。

## 2. 复制公共页面模板（推荐起点）

`templates/slides/` 提供 7 个普通 Vue SFC 模板，每个配同名 `.ts` 的 `defineSlide` 内容示例：

| 模板文件 | 配套内容示例 | 适用场景 | `density` 示例 |
| --- | --- | --- | --- |
| `CoverSlide.vue` | `CoverSlide.ts` | 深色封面 + `TitleLayout` + 标签 | 封面（`dark`） |
| `BulletSlide.vue` | `BulletSlide.ts` | 要点列表 + `Callout` 结论 | `auto` |
| `TwoColumnSlide.vue` | `TwoColumnSlide.ts` | 左右双栏 `Card` 组对照 | `regular` |
| `CodeExplainSlide.vue` | `CodeExplainSlide.ts` | 左 `CodeBlock` + 右要点 `BulletList` | `regular` |
| `DataTableSlide.vue` | `DataTableSlide.ts` | `DataTable` 主表 + 结论条 | `regular` |
| `ArchitectureSlide.vue` | `ArchitectureSlide.ts` | `ArchitectureDiagram` 主图 + 结论 | `low` |
| `CustomSlide.vue` | `CustomSlide.ts` | 自定义 HTML/CSS 网格（引用主题变量） | `auto` |

使用步骤：

1. 复制 `templates/slides/<Name>Slide.vue` 到课件的 `slides/<my-page>/<Name>Slide.vue`（保持 `<PageName>Slide.vue` 命名，不再改名成 `Slide.vue`）。
2. 参考同名 `.ts` 新建 `slides/<my-page>/index.ts`，`import PageComponent from './<Name>Slide.vue'`（或你选用的 `SlideComponent` 本地名），改 `id` 与 `content`，保留 `title` 和 `section`。
3. 保持从 `@slidecraft/core` 导入 `defineSlide` 和组件，不要改成相对路径深引。
4. 在课件 `index.ts` 的 `slides` 数组中按页序加入该页。
5. 搭配蓝图时在 `defineDeck` 写 `theme: 'engineering-blueprint'`。完整组合示例见 `templates/slides/index.ts` 的 `templateExampleDeck`。

## 3. 编写页面 `<PageName>Slide.vue`

所有组件、类型和取词 API 从 `@slidecraft/core` 导入：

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
      <template #left><BulletList :items="bullets" /></template>
      <template #right><ImageFigure :src="flowImage" :alt="t('imageAlt')" /></template>
    </TwoColumn>
  </Slide>
</template>
```

- 字符串用 `t('field')`（支持 `{param}` 插值）；数组、对象用 `computed(() => tm<T>('field'))` 保证响应式。
- 可选字符串字段可用 `tm<string | undefined>('subtitle') ?? ''`，避免读取不存在字段时提示缺失。
- 命令、代码、专有名词或固定中英文案可以直接写死；非基础语言缺字段回退到 `defaultLocale`。语言参数和巡检规则见[多语言](internationalization.md)。
- `useSlideI18n()` 只能在 `DeckSlide` 包装的页面或其子组件中使用（普通演示、演讲者当前/下一页与观众视图已自动包装）；包装器外调用会抛错。框架界面标签用 `useI18n().t('app.xxx')`。

特殊页面可直接写 HTML、CSS 或 SVG。深色页用 `<Slide dark>` 和 `--on-dark`、`--on-dark-muted`、`--accent-on-dark` 等主题变量。蓝图主题下可用 `.bp-icon`、`.bp-number`、`.bp-svg-*` 辅助类，普通正文不要低于 20px。

## 4. 编写页面内容 `slides/<id>/index.ts`

每页用 `defineSlide` 定义 `id`、`component` 和按语言聚合的 `content`：

```ts
import { defineSlide } from '@slidecraft/core'
import SlideComponent from './OrderApiSlide.vue'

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
      bullets: ['Receive request', 'Query data'],
    },
  },
})
```

- 每个提供的语言对象至少满足 TS `SlideContent` 的 `title`、`section` 字符串要求；运行时 `check:content` 强制校验基础语言必填，非基础语言只校验已提供字段类型。
- `content` 只放字符串、有限数字、布尔值及其数组和普通对象，不放函数、组件实例或 `null` / `undefined` 字段值。上例 `en` 省略的字段会自动回退 `'zh-CN'`。

## 5. 编写课件级 `messages.ts` 与 `index.ts`

`messages.ts` 放课件级多语言信息（`defaultLocale` 对应的 `title` 必填，`subtitle` 可选）：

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
  locales: ['zh-CN'],               // 可省略，默认 [defaultLocale]；提供时必须包含 defaultLocale
  messages,
  slides: [cover, orderApi],
})

export default myCourse
```

`defaultLocale` 与 `locales` 完整语义见[多语言 §2](internationalization.md#2-课件语言策略defaultlocale-与-locales)。

## 6. 在应用中启用课件

### 仓库内开发预览

不要修改 `App.vue`。编辑开发组装入口 `app/src/main.ts` 选择课件：

```ts
import { createSlideCraftApp } from '@slidecraft/core'
import { myCourse } from '../../decks/my-course'

createSlideCraftApp({ deck: myCourse })
```

如需保留 `?deck=blueprint` 切换，可仿照 `main.ts` 现有 `URLSearchParams` 逻辑选择不同 `deck`。`createSlideCraftApp` 会自动注册课件消息，普通演示、总览、备注、浏览器标题、演讲者与观众视图共用这份数据。

### 独立外部课件（`file:` 依赖）

以可直接运行的 [`examples/external-minimal/`](../examples/external-minimal/) 为起点：

1. 复制其 [`package.json`](../examples/external-minimal/package.json) 与 [`vite.config.ts`](../examples/external-minimal/vite.config.ts) 到独立目录，按相对位置调整 `"@slidecraft/core": "file:..."` 和 `"@slidecraft/qa": "file:..."`，不把它加入外部无关的 workspaces。scripts 与 Vite 配置细节见[构建与交付](deployment.md#独立外部课件构建与-qafile-依赖)。
2. 在该目录独立运行 `npm install`，生成自己的 lockfile 和 `node_modules/.bin/slidecraft-qa`；不要依赖外部 `.qa/node_modules`。
3. 复制 `packages/qa/templates/AGENTS.md` 到课件根目录作为 AI 协作规则（含 11 条规则与自验证顺序）。若使用模板里的 `docs/components.md` 等仓库文档路径查阅参考，请在 SlideCraft 仓库中打开或改用项目文档地址。
4. 按 `src/deck/` 结构组织课件，`src/main.ts` 调用 `createSlideCraftApp({ deck })`；运行 `npm run check`、`check:visual`、`check:smoke`、`check:offline` 并浏览器打开 `dist/index.html` 抽查。

外部 Vite 配置的关键点：`base: './'`、`attachmentLimits()`、`vue()`、`viteSingleFile()`、`moduleGraphGuard()`，以及**只 dedupe `'vue'`**（不强 dedupe `'@lucide/vue'`）。

## 7. 添加图片和其他资源

图片、SVG 和附件放在课件自己的目录（如 `assets/` 或 `slides/<id>/assets/`），通过静态 ES import 引入：

```ts
import architectureImage from '../../assets/architecture.svg'
```

```vue
<ImageFigure :src="architectureImage" alt="系统架构图" />
```

推荐 SVG、WebP 或压缩后的 PNG。不要运行时 `fetch()` 本地资源，也不要依赖 CDN、远程字体或脚本。跨课件或展示站共享的资源才放共享资源目录（展示站自用资源在 `app/src/showcase/assets/`）。

### 添加可下载附件

使用 `?attachment` 导入并通过 `AttachmentDownload` 展示：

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

`attachmentLimits` 在构建时校验大小并生成 Base64 Data URL：默认单文件 ≤10MiB、同一构建总量 ≤30MiB、重复导入同一文件只计一次。消费方需在类型声明文件中加入 `declare module '*?attachment'`；调整构建上限见[构建与交付](deployment.md#离线资源规则与附件限制)。

注意 `check:content`（`slidecraft-qa content`）的 QA 专用 Vite server 固定 `configFile: false` 并使用 `attachmentLimits()` **插件默认上限**（不读课件 `vite.config.ts` 里的自定义 `maxFileSize`/`maxTotalSize`）。附件超限会单独归因为 `attachment-limit-exceeded`（不会误报成 `module-load-failed`）：`file` 指向超限的附件文件本身（识别不到具体文件时回退入口 `.ts`），`path` 为 `attachment`，`message` 含实际上限与实际大小，`suggestion` 给出压缩/精简文件或调整 `attachmentLimits` 的建议。该规则默认 `error`、可被 `rules['attachment-limit-exceeded']` 调整严重度或设为 `'off'`（若确实需要为 content 检查放宽/收紧，应直接精简附件；自定义构建上限请在项目的 `vite.config.ts` 中配置并跑 `build` 验证）。

## 8. 检查页面

QA 统一使用 `@slidecraft/qa` 的 `slidecraft-qa` CLI（根目录和 `app/` 的 `check:content` 已转发到它）：

```bash
# 仓库根目录
npm run check                                                   # typecheck + check:content
npm run check:content -- --entry decks/my-course/index.ts       # 指定课件入口（--entry 可重复）
npm run check:visual -- --slides 1,3 --locales zh-CN            # 局部截图与 reduced-motion 检查
npm run check:smoke                                             # 框架交互冒烟
npm run check:offline                                           # 普通 build + file:// 断网检查

# 独立外部课件（按 examples/external-minimal 的 scripts）
npm run check                                                   # typecheck + check:content + build:offline
npm run check:offline                                           # build:offline + 离线检查
```

使用要点：

- 无需预启 `npm run dev`；QA 自己管理临时 Vite server、端口和 Edge 生命周期（Node 要求 `>=22.18`；自 `0.2.0` 起 `@slidecraft/qa` 与 `@slidecraft/core` 分发预构建 `dist` ESM，`file:` 或 tarball 安装均可直接运行）。`check:content` 用 Vite SSR 加载真实模块图，校验 ID、语言配置、基础语言必填字段、`MessageValue` 类型、组件有效性以及静态 `density`/`theme`；**不会**因缺少 `ja`/`en`、各语言键集合不同或固定英文文案报错。`check:content` 排查字段时看报告中的 `path`、`locale`、`slideId`/`pageId`、`file` 与 `suggestion`：
  - **`path` 约定**：课件级字段错误为 `deck.id`/`deck.theme`/`deck.defaultLocale`/`deck.locales`（数组元素错误带下标如 `deck.locales[1]`）；`messages` 字段错误为 `messages.<lang>` 或 `messages.<lang>.<field>`（如 `messages.en.title`，`MessageValue` 嵌套值错误带嵌套路径如 `messages.zh-CN.tags[0]`），页面内容字段错误为 `content.<lang>` 或 `content.<lang>.<field>`（如 `content.en.title`）。**历史兼容保留的短路径**：基础语言必填 `title`/`section` 缺失仍是 `content.title`/`content.section`（规则 `content-base-field-missing`），基础语言 `messages.title` 缺失是 `messages.title`（规则 `deck-title-missing`），它们靠同一 issue 上的 `locale`（基础语言代码）和 `slideId`（页面类错误）定位具体语言与页面。入口导出缺失为 `path: 'default'`（`deck-export-missing`），`content` 对象本身非法为 `path: 'content'`。
  - **`invalid-density` 的 `file` 指向 `.vue` 页面文件**：`path` 固定为 `'density'`（可选值 `'auto' | 'low' | 'regular' | 'full'`），但 `issue.file` 是静态扫描出问题的那个 `.vue` 组件文件路径，而不是入口 `index.ts`。扫描器会屏蔽注释/`<script>`/`<style>`，正确识别引号内属性值含 `>` 的 `<Slide title="a > b" density="...">` 标签与 `:density="'full'"` 字符串字面量绑定（非字面量的动态 `:density` 表达式跳过）。
  - **`invalid-tone` 与 `diagram-items-limit` 静态字面量校验**（均为普通规则，默认 `error`，可 `rules` 调整）：`invalid-tone` 检查 `<Card tone>`、`<Callout tone>` 静态属性或字符串字面量绑定、`:participants="[{ ... tone: '...' }]"` 与 `:edges="[{ ... tone: '...' }]"` 对象数组字面量里的 `tone` 字符串字面量（动态变量/函数表达式跳过）；错误消息列出该组件合法值并提示“蓝色用 `'accent'`，绿色用 `'success'`”。`diagram-items-limit` 检查 `<CycleDiagram :items="[...]">` 无 spread 的纯数组字面量长度 >5；动态 `:items="expr"` 交给浏览器运行时 DOM 标记检查。`CodeDiff` 的 `lines` 可直接传代码字符串（`''` 归一化为 `[]`）或结构化数组。
  - **`slide-self-reference` 防自递归（默认 `error`，`bypassRules` 不可通过 `rules` 关闭）**：用 `@vue/compiler-sfc` 解析每个页面 SFC，当模板组件标签规范化后与文件 basename（去 `.vue`）相同、且不在 `<script setup>`/`<script>` 绑定中（排除 `<component :is>`）时报错，`path: 'component.selfReference'`，`message`/`suggestion` 指明自递归栈溢出原因与两种修复（`import { Slide }` 或 `import { Slide as SlideLayout }` + `<SlideLayout>`）。确为有意递归组件时可在模板写 `<!-- slidecraft-allow-self-reference -->` 豁免（`Slide.vue` 漏 `import { Slide }` 正是靠这条拦截）。因属 `bypassRules`，`rules: { 'slide-self-reference': 'off' }` 不会屏蔽它。
  - **content SSR 渲染烟测（默认开启，`slide-render-failed` 默认 `error`）**：仅当入口模块加载成功且上述结构/静态校验 0 issue 时，对每一页、每个启用语言在 Vite SSR 中加载框架 `DeckSlide` provider（含 `registerDeckMessages` 与当前语言切换）用 `@vue/server-renderer` 的 `renderToString` 实际执行 `setup` 与模板渲染；单页单语言独立 `try/catch`（带 10s 超时与 HTML 长度上限保护），异常报 `slide-render-failed`（`path: 'component.render'`，带 `slideId`、`locale`、`file` 与原始报错原因及 `details.stack`），不阻断其它页继续检查。可在 `slidecraft.qa.config.ts` 设 `ssrSmoke: false` 显式关闭烟测，或用 `rules['slide-render-failed']` 调整/关闭该规则。**边界**：SSR 烟测不执行 `onMounted`/`onUnmounted`、`ResizeObserver`、真实 DOM 尺寸测量与浏览器事件，也不对渲染结果 HTML 做字面 key 猜测；通过不代表浏览器视觉无问题，仍须跑 `visual` + `sheets` 实看截图（含 `TabPanel`/`StepReveal`/图片预览非初始态）。
  - **i18n/key 与 `requireNotes` 静态门禁**：模板里由 `useSlideI18n()` 提供的 `t`/`tm` 以字符串字面量首参调用时（含插值、`:prop` 绑定、`v-if`、事件和三元/逻辑表达式内部的嵌套调用），对照本页 `content[defaultLocale]` 检查：默认语言缺路径（`undefined`/`null`）报 `i18n-key-missing`（默认 `error`）；`t(...)` 路径存在但默认语言值非字符串报 `i18n-value-type-mismatch`（默认 `error`）；`tm` 接受任意非 nullish 值；非基础语言缺键回退 `defaultLocale` 不报错。非字面量首参跳过，脚本引用 `useSlideI18n` 且跳过 `app.*` 全局 UI 前缀以避免误伤 `useI18n().t('app.*')`。静态 i18n error 会让本次跳过 SSR 烟测，优先暴露真实缺键原因。`content` 中任何含 `.` 的自定义业务 key 报 `message-key-invalid`（默认 `warning`，`preset: 'strict'` 升 `error`）——自定义 key 只用字母数字、`-`、`_`，点号只作层级分隔。`requireNotes: true` 额外要求 `defaultLocale` 与 `deck.locales` 每个语言的 `notes` 都是 trim 后非空字符串，缺失报 `content-notes-missing`（默认 `error`、可 `rules` 调）。循环引用或共享子对象也不会让 `MessageValue` 检查栈溢出：祖先链重复才判循环，共享非循环对象放行。
  - **外部真值与 `strict` 预设**：在 `slidecraft.qa.config.ts` 配置 `expectedSlides`（正整数）与 `expectedDeckId`（trim 非空字符串），可防“课件被裁成 1 页仍自证自洽 PASS”或 `?deck=` 指错课件：`content` 比对加载后的 `deck.slides.length`/`deck.id`，`visual`（含 `--probes`）/`smoke`/`offline`/`probes` 在拿到运行时外壳后立即比对 `data-slide-count`/`data-deck-id`；不等发不可被 `rules` 屏蔽的 `slide-count-mismatch`/`deck-id-mismatch`（`bypassRules` `error`），写 `ok: false` 报告退出 `1` 并清理资源。`preset: 'strict'` 把 `console-error`、`dom-overflow`、`settle-timeout`、`slidecraft-warning`、`message-key-invalid`、`text-clipped`、`svg-text-overlap` 共 7 项默认升为 `error`（优先级：`rules` 显式单项 > `strict` > `domOverflow.severity` 等子配置 > 默认），不自动开启 `typography.enabled`，不写 `preset` 行为完全不变。
  - **附件超限与缺 peer 的区分**：附件超限报 `attachment-limit-exceeded`（可调 `rules`，见上文附件节）；`content` 运行所需的 optional peer（`vite`、`@vitejs/plugin-vue`、`@slidecraft/core`、`vue`）缺失时报 `qa-peer-missing`（默认 `error` 且 `bypassRules`，**不可**被 `rules` 设为 `'off'`/`'warning'` 屏蔽，`path: 'peerDependencies'`，按 `suggestion` 提示执行 `npm install -D <包名>` 安装即可，不要当成业务 import 路径错误去改源码）。其余常规 `content` 结构规则默认 `error`，均可用 `rules` 调整严重度或关闭。
- **默认硬失败与 `console-error` 默认放宽**（报告和截图默认在 `.slidecraft-qa/`）：
  - `visual` 默认硬失败（`error`）包括 `slide-overflow`（`data-overflow` 容器越界，每页最多一条，`details` 带 `{ count, items }` 越界宿主与最多 10 个主要越界子元素 selector/文本/四向溢出像素明细）、`page-error`（`pageerror`）、`slidecraft-overflow-warning`、图片加载失败（`image-load-failed`）、`diagram-items-truncated`（`CycleDiagram` 超 5 步截断 DOM 标记）和 `diagram-invalid-reference`（`SequenceDiagram` 因非法 `from`/`to` 丢弃消息 DOM 标记）。默认 `warning` 的有 `dom-overflow`、`slidecraft-warning` 和 `settle-timeout`。
  - **`console-error` 默认改为 `warning`（visual 与 offline 一致）**：这是默认严格度放宽——`offline` 的 `console-error` 原先默认 `error`，现与 `visual` 对齐为 `warning`，计入 `warningCount`/`summary.warnings` 而不再默认翻转 `report.ok`（`page-error` 保持默认 `error`；offline 的 `issueCount` 只数 `error`）。`offline` 默认 `error` 硬失败为 `slide-overflow`、`page-error`、`image-load-failed`、`diagram-items-truncated`、`diagram-invalid-reference`（同样基于生产 DOM 标记，不依赖 console）、`offline-external-request`、`offline-hash-deeplink`、`attachment-download-failed` 等。若 CI 要求离线控制台报错也硬失败，在 `slidecraft.qa.config.ts` 设 `rules: { 'console-error': 'error' }`。
  - `text-clipped` 与 `svg-text-overlap`（默认均为 `warning` 的普通规则，`preset: 'strict'` 升 `error`）：前者检查 `overflow: hidden`/`line-clamp` 容器内可见文本是否被裁掉（纯装饰图片/SVG 圆角裁剪容器、sr-only、`data-qa-allow-overflow`/`data-qa-ignore` 等豁免沿用现有约定），后者检查画布内可见 SVG `<text>` 两两包围盒重叠是否超过较小文本面积的 15%。若页面设计确需裁切或重叠，优先实看报告截图确认；确认是有意设计后可用 `data-qa-allow-overflow`、`domOverflow.excludeSelectors`/`excludeSlides` 或 `rules` 精确豁免/降级。
  - `reduced-motion` pass 默认随 `visual` 运行（`--no-reduced-motion` 可跳过）。视觉检查必须实际打开失败页和代表页 PNG 查看（`console-error`/`settle-timeout`/`text-clipped`/`svg-text-overlap` 这类 warning 即使退出码 0 也值得看报告 `summary.warnings` 排查），必要时显式运行 `npx slidecraft-qa sheets` 生成六宫格。**交互组件非初始态验证**：六宫格与默认 `visual` 只看初始状态，`TabPanel` 多页签与 `StepReveal` 页面建议加跑 `npx slidecraft-qa visual --interaction-states`（或配置 `interactionStates: true`，仅 `visual` 有效）自动巡检各 tablist 非默认 tab 和 StepReveal 完成态，查看 `screenshots/interaction/` 下截图；`ImageFigure` 图片预览打开态未被该自动巡检点击覆盖，仍需人工抽查预览开关与焦点归还。
- **退出码、`--slides`/`--locales` 语法与旧报告残留**：
  - 退出码 `0` 通过、`2` 为 CLI 参数语法/数值域/跨命令白名单/`--slides` 格式预检失败、`1` 为检查失败或运行时目标页/locales 校验失败（`target-slides-invalid`/`target-locales-invalid`）或 QA 配置文件加载与 schema 失败；信号中断为 `130`/`143` 且报告 `ok: false`。
  - 每个命令只收自己的 flag 白名单（如 `smoke` 不支持 `--slides`、`offline` 不支持 `--base-url`、`content` 不支持 `--locales`、`sheets` 不支持 `--update-baseline`），传了不支持或未知的参数一律退出码 `2` 而不是忽略。`content` 的 `--entry` 可重复，`snapshot`/`verify-snapshot` 只能传一个。
  - `--slides` 只接受正整数与 `A-B`（`A<=B`）闭区间的逗号组合（如 `'1'`、`'1-2'`、`'2,3'`），`'abc'`/`'3-1'`/`'0'`/`'1,,2'` 在 CLI 预检退出 `2`（并写本轮 `ok: false` 报告覆盖同名 `report.json`，rule 为 `cli-args-invalid`）；语法合法但越界（如总页数不足时传 `--slides 99`）在运行时读取总页数后报 `target-slides-invalid` 退出 `1` 写报告。CLI `--locales` 是逗号分隔字符串（如 `zh-CN,en`），配置 `locales` 则**必须是非空、不重复的语言数组**（`['zh-CN']`，限 `zh-CN`/`ja`/`en`，不能写字符串 `'zh-CN'`）；运行时校验失败报 `target-locales-invalid` 退出 `1`（不要求必须是 `deck.locales` 子集）。
  - 退出码 `2` 与配置文件加载/schema 失败（退出码 `1`）都不启动 session，但**都会写出本轮 `ok: false` 的失败报告覆盖同名 `report.json`**（command 合法时同时覆盖 `<command>-report.json`，分别为 `bypassRules` `error` 的 `cli-args-invalid` 与 `qa-config-invalid`），不会残留上一次的 PASS 报告。脚本或 CI 仍建议每次使用独立 `--out-dir` 并先看退出码、再核对本轮 `runId` 的报告。程序化 `run*Command({ config })` 的 schema 失败统一在 `runSession` 开头报 `qa-config-invalid` 退出 `1` 并写报告。CLI 数值域预检（如 `--settle-timeout 0`、`--columns`/`--rows` 越出 `1..8` 或 `--per-sheet` 越出 `1..columns×rows`）同样在 CLI 层直接退出 `2`（`--settle-timeout` 必须 `> 0`）。
- **配置 `rules` 的可调边界（重要）**：`slidecraft.qa.config.ts` 只由 QA CLI 在 Node 侧加载，绝不要在页面或课件入口中 import。`rules` 的值只能是 `'error' | 'warning' | 'info' | 'off'`，可对**普通检查规则**（如 `slide-overflow`、`dom-overflow`、`console-error`、`page-error`、`probe-baseline-mismatch`、`probe-selector-changed`、`snapshot-content-changed` 等）覆盖严重度或关闭；但**配置、前置条件、门禁、导航/切语言与资源清理类硬失败**（带 `bypassRules`）不受 `rules` 影响，设 `'off'` 或 `'warning'` 也压不住且保证 `report.ok === false`——典型如 `qa-config-invalid`、`probes-config-invalid`、`target-slides-invalid`、`target-locales-invalid`、`probes` 前置失败、`navigation-failed`、`locale-switch-failed`、`cleanup-failed`、`snapshot-file-missing`、`qa-peer-missing` 等（完整精确清单见 [`packages/qa/README.md`](../packages/qa/README.md) 的“规则严重度、`rules` 覆盖与 `bypassRules` 边界”一节，不在此重复维护整张表）。程序化 `runVisualCommand` 等传入非法 `config` 对象会发 `qa-config-invalid` 在起 server/browser 前失败退出 `1`。
- **页面导航 / 语言切换失败不再首错即停，但不伪造覆盖数**：`visual` 主 pass、`offline` 主循环与独立 `probes` 遇到某页跳页失败（`navigation-failed`）或切语言失败（`locale-switch-failed`）时，会发不可屏蔽的 `error`（带 `pageIndex` 和 `locale`，不带伪造 `pageId`，有 best-effort 截图则附 `screenshot`），**失败页不写进 `pages` 数组**（所以 `summary.pagesChecked` 是实际检查成功的诚实页数，可能小于目标页数），随后整页 reload 回第 1 页恢复（offline 不注入 capture CSS）继续后续页；同一 locale 连续失败 3 次（正常页清零）或恢复 reload 失败则跳到下一 locale，信号中断立即退出。测量不完整时 visual/probes 会跳过基线比较与写入（`details.probes.skipped: true`、`skippedReason: 'incomplete-measurement'`，并发 info `probe-evaluation-skipped`），剩余页和 RM pass 仍继续。
- 可选的高级能力——字阶校验（含蓝图 profile）、`probes` 测量基线、`snapshot`/`verify-snapshot` 内容保真和 `sheets` 缩略拼图——按需查阅 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md) 与可运行示例 [`examples/external-blueprint/`](../examples/external-blueprint/)。蓝图字阶 profile 只有显式设置 `typography.preset: 'engineering-blueprint'` 才启用。
  - **`probes` 的 `pages` 合法形式与保护**：`pages` 若提供必须是非空数组，元素可以是正整数页码（如 `2`）、正整数字符串（如 `'4'`）或无首尾空白的非空页面 id（如 `'concept'`）；只写部分页（如 `[1]`）合法，拒绝 `0`/`'0'`/空串/首尾空白/小数/`1.5`。页码超出 `1..slideCount` 在测量前报 `probe-pages-out-of-range`，全量巡检（未传 `--slides` 子集）时拼错的非数字 pageId 与实际页面 id 完全不匹配报 `probe-pages-unmatched`——两者都是不可被 `rules` 屏蔽的 `error`，退出 `1` 且不测量/不写基线。选择器 CSS 语法错误报 `probe-selector-invalid`（不可屏蔽，`issue.selector` 指出错选择器），合法未命中才是 `probe-selector-not-found`（可用 `rules` 调）；基线同 key 条目的选择器变更报 `probe-selector-changed`（默认可调 `error`，确认变更预期后用 `--update-baseline` 更新）。`--update-baseline` 在任何测量失败（`errorKind` 非空，即使对应 issue 被 `rules` 关掉）、不完整测量、空测量或信号中断时都拒绝写入基线文件，失败报告 `ok: false` 退出非 0。
- 样式保真任务可在开工前确认快照，收尾用 `npx slidecraft-qa verify-snapshot` 核对未被 `allowChanges` 覆盖的文案与页序变化；它绝不写快照文件。
- `smoke` 已自动覆盖图片预览（Escape/按钮关闭与焦点归还）、触屏水平滑动阈值、弹层、语言选择器和键盘导航；多屏 Window Management、副屏同步与实机全屏仍需按[离线验收清单](deployment.md#离线验收清单)做人工实机检查。
