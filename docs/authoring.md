# 课件制作

以下示例假设在 `app/src/decks/my-course/` 中创建一套新课件。当前应用一次加载一套课件，由组装入口 `app/src/main.ts` 选择课件并传给 `createSlideCraftApp({ deck })`；`App.vue` 只接收抽象的 `deck` prop，不导入任何 `decks/*` 模块。

页面结构始终是 Vue SFC（不引入 JSON 页面描述），页面本地化内容放在与页面同目录的 TypeScript `content` 对象中。**不要求三语言齐全**：可以只做中文，也可以只给部分页面、部分字段提供英文或日文。

## 0. 选择视觉主题（可选）

SlideCraft 默认使用原有默认主题（`default`）；工程培训、架构讲解或流程说明类课件可以在 `defineDeck` 中主动选用内置的工程蓝图主题：

```ts
import { defineDeck } from '../../core/define'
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
- 它支持 `Slide` 的 `density` 属性（`'auto' | 'low' | 'regular' | 'full'`），按实际内容高度决定成组居中或顶部对齐，页脚固定、结论跟随内容。
- 未启用主题的课件外观完全不变。

完整规范见[工程蓝图主题](engineering-blueprint.md)。开发模式下可打开 `http://localhost:7100/?deck=blueprint`（或构建后打开 `dist/index.html?deck=blueprint`）预览内置的 9 页蓝图示例课件（源码在 `app/src/decks/blueprint/`）。

## 1. 创建按页面聚合的目录

复制 `app/src/decks/demo/` 的结构并改名，例如：

```text
app/src/decks/my-course/
├─ index.ts                         # defineDeck：id、语言、theme、slides 顺序
├─ messages.ts                      # 课件级多语言 title、subtitle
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
- 不再需要在 `slides` 注册表里另外抄一遍中文 `title/section/duration/notes`，所有元数据只存于各语言的 `content`。

## 2. 编写页面 `Slide.vue`

页面内使用 `useSlideI18n()` 返回的 `t` / `tm` 取词，路径**相对于本页当前语言的 `content`**（不要写 `deck.slides...` 前缀）：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import Slide from '../../../../core/Slide.vue'
import { TwoColumn, BulletList, ImageFigure } from '../../../../components'
import { useSlideI18n } from '../../../../runtime/useSlideI18n'
import flowImage from '../../../../assets/flow.svg'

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
- 也可在页面中直接写固定中文、英文或其他语言文案（例如命令、代码、专有名词、固定英文术语），切换语言时保持不变是完全合法的，不会被检查判为错误。
- `useSlideI18n()` 只能在 `DeckSlide` 包装的页面（框架普通、演讲者当前页／下一页、观众视图均已自动包装）或其子组件中使用；在包装器外调用会抛出错误。
- 普通组件按钮标签等属于框架界面的文字使用 `useI18n().t('app.xxx')`，不要用 `useSlideI18n` 读取 `app.*`。

特殊页面可以直接编写 HTML、CSS 或 SVG，不必强行套用现有组件。深色页面使用 `<Slide dark>`，并使用 `--on-dark`、`--on-dark-muted`、`--accent-on-dark` 等主题变量。工程蓝图主题下还可使用 `.bp-icon`、`.bp-number` 和 `.bp-svg-*` 辅助类，正文不要低于 20px。

## 3. 编写页面内容 `slides/<id>/index.ts`

每页用 `defineSlide` 定义 `id`、`component` 和 `content`，所有字段（包括 `title`、`section`、`duration`、`notes`、`bullets` 等）只在这里维护：

```ts
import { defineSlide } from '../../../../core/define'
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

- 基础语言（`defaultLocale`）必须提供该页 `content`，且 `title`、`section` 必须为字符串；`duration`、`notes` 可省略，界面按现有空值逻辑处理（如无备注时显示框架 `app.noNotes`）。
- 非基础语言**只校验实际提供的字段**，不要求与基础语言键集合一致；未提供的字段运行时自动回退到 `defaultLocale`。
- `content` 支持字符串、数字、布尔值以及由它们组成的数组和普通对象；不要放函数、组件实例或 `null` / `undefined` 字段值。

## 4. 编写课件级 `messages.ts` 与 `index.ts`

`messages.ts` 只放课件级多语言信息（`title` 必填于基础语言，`subtitle` 可选）：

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
import { defineDeck } from '../../core/define'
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

- `defaultLocale` 可选 `'zh-CN' | 'ja' | 'en'`，默认 `'zh-CN'`，是课件内容的最终回退语言（非基础语言缺字段时回退到它，而不是写死中文）。
- 如果提供 `locales`，其中必须包含 `defaultLocale`，元素来自上述三种支持语言。只配 `locales: ['zh-CN']` 完全合法。
- `locales` 未提供时，有效巡检/启用语言列表为 `[defaultLocale]`（框架辅助函数 `getDeckLocales(deck)` 返回该列表）。后续视觉/离线 QA 按此列表巡检语言。

## 5. 在应用中启用课件

不要修改 `App.vue` 来引入课件。编辑组装入口 `app/src/main.ts`，在调用 `createSlideCraftApp()` 前选择你的课件：

```ts
import { createSlideCraftApp } from './createSlideCraftApp'
import { myCourse } from './decks/my-course'

createSlideCraftApp({
  deck: myCourse,
})
```

- 只需传 `deck`；`createSlideCraftApp` 会在挂载前自动调用 `registerDeckMessages(deck)` 把内容注册到 `decks.<deck.id>`，普通演示、总览、备注、浏览器标题、演讲者视图和观众视图统一从这份数据读取。已没有 `messageRoot` 参数。
- `deck.theme` 会自动应用到普通画布、演讲者当前页／下一页预览和观众画布。
- 如需同时保留内置示例预览，可在 `main.ts` 中像 `?deck=blueprint` 一样按 URL 参数选择不同 `deck` 对象；不要在 `App.vue` 中导入课件。

## 6. 添加图片和其他资源

现阶段公共资源放在 `app/src/assets/`，通过 ES Module 导入（注意按页面目录深度调整 `../` 层数，也可以就近放在 `slides/<id>/` 目录内导入）：

```ts
import architectureImage from '../../../../assets/architecture.svg'
```

```vue
<ImageFigure :src="architectureImage" alt="系统架构图" />
```

推荐 SVG、WebP 或压缩后的 PNG。不要通过运行时 `fetch()` 读取本地资源，也不要依赖 CDN、远程字体或远程脚本；这些方式会破坏离线交付。

`ImageFigure` 默认支持点击放大，装饰性或不需要放大的图片可设置 `:zoomable="false"`。

### 添加可下载附件

将附件放入 `app/src/assets/attachments/`，使用 `?attachment` 导入并传给 `AttachmentDownload`：

```vue
<script setup lang="ts">
import { AttachmentDownload } from '../../../../components'
import practiceFile from '../../../../assets/attachments/practice.zip?attachment'
</script>

<template>
  <AttachmentDownload
    :src="practiceFile"
    file-name="practice.zip"
    description="本节课的源码与练习。"
  />
</template>
```

`?attachment` 会在构建时校验原始文件大小并生成 Base64 Data URL。默认单个附件不超过 10MiB，全部附件总计不超过 30MiB，重复导入同一文件只计算一次。

## 7. 检查页面

在 `app/` 下执行：

```bash
npm run check:content                                          # 检查默认 demo 入口
npm run check:content -- --entry src/decks/my-course/index.ts  # 检查你的课件入口
npm run check                                                  # typecheck + demo 与 blueprint 内容检查
npm run build                                                  # 类型检查 + 单文件构建
```

`check:content` 会校验 ID、语言配置、基础语言必填字段、已提供字段的 `MessageValue`/`SlideContent` 类型、组件有效性、静态 `density`/`theme` 合法值以及图片/SVG/附件导入解析；**不会**因为缺 `ja`/`en`、各语言键集合不同或固定英文文案没翻译而报错。

开发环境中还需人工或浏览器检查：

- 控制台没有 `[SlideCraft]` 内容溢出警告，页面没有红色溢出轮廓。
- 启用语言的页面正文、总览、备注和浏览器标题正确；非基础语言缺字段时回退到 `defaultLocale` 且不出现路径字符串。
- 翻页、Hash 定位、图片预览、演讲者预览和全屏正常。
- `theme: 'engineering-blueprint'` 与 `density` 效果正常。
