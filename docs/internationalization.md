# 多语言

多语言状态与框架字典位于 `packages/core/src/i18n/index.ts`（随 `@slidecraft/core` 源码导出），课件多语言内容位于各课件的 `messages.ts` 和 `slides/<id>/index.ts`。框架当前支持三种语言代码（`Locale` 定义在 `packages/core/src/core/types.ts`，并从 `@slidecraft/core` 作为类型导出）：

| 语言代码 | 语言 | 框架界面 `app.*` 默认回退 | 课件内容默认回退 |
| --- | --- | --- | --- |
| `zh-CN` | 中文 | 是（固定回退到 `zh-CN`） | 仅当课件 `defaultLocale` 为 `'zh-CN'`（默认值）时 |
| `ja` | 日文 | 当前语言有 `app.*` 时直接用日文 | 当前语言页面字段 → 课件 `defaultLocale` |
| `en` | 英文 | 当前语言有 `app.*` 时直接用英文 | 当前语言页面字段 → 课件 `defaultLocale` |

语言状态是模块级共享响应式 `ref`，界面、课件正文、总览、讲师备注、演讲者视图和浏览器标题会随语言切换更新。消息容器使用 Vue `reactive`，运行时注册的课件字典同样具有响应式。

## 1. 框架字典与课件字典的边界

`packages/core/src/i18n/index.ts` **只保留框架字典**（框架代码中不 import 任何 `decks/*`）：

```text
app        # 工具栏、导航、弹层、备注空态、演讲者界面、快捷键与无障碍标签
showcase   # 组件展示站字典（来自 ./showcase.ts）
decks      # 运行时课件注册根（启动时由 registerDeckMessages 填充，不在源码中硬编码课件）
```

框架源码中没有顶层 `deck` 或 `blueprintDeck` 字典，也不 import `decks/*`。每个应用实例加载一套课件，`createSlideCraftApp({ deck })` 在挂载前调用 `registerDeckMessages(deck)`，将课件内容注册到：

```text
decks.<deck.id>
├─ title / subtitle / ...     # 来自 deck.messages[locale]
└─ slides.<slide.id>          # 来自 slide.content[locale]
   ├─ title / section / duration? / notes?
   └─ 页面自己的正文、数组、对象字段
```

一次应用只加载一套课件；`?deck=blueprint` 的选择只发生在开发组装入口 `app/src/main.ts`。

## 2. 课件语言策略：`defaultLocale` 与 `locales`

课件通过 `defineDeck` 声明语言策略（类型 `Locale` 为 `'zh-CN' | 'ja' | 'en'`）：

- `defaultLocale`：可选，默认 `'zh-CN'`。它是课件内容（包括页面 `content` 和课件级 `messages`）的**唯一回退语言**。例如 `defaultLocale: 'en'` 时，日文缺字段回退到英文，不会先回退中文。
- `locales`：可选，本课件启用并计划巡检的语言数组。提供时必须包含 `defaultLocale`，元素必须属于支持的 `Locale`。
- `locales` 省略时，有效语言列表为 `[defaultLocale]`（运行时可用 `getDeckLocales(deck)` 获取，`getDeckDefaultLocale(deck)` 获取基础语言）。
- **允许单语言课件**：只写 `locales: ['zh-CN']`（甚至省略 `locales`）并只提供 `'zh-CN'` 内容是合法的。
- **允许固定文案**：页面里写死中文、英文、命令或术语，或不同语言下正文不变，都是合法的。
- **允许非基础语言只翻译部分字段**：例如 `en` 只给 `title`、`section`，不翻译 `bullets`；切到 `en` 时标题用英文、`bullets` 回退到 `defaultLocale`。不同语言 `content` 的键集合不需要一致。

## 3. 页面内取词：`useSlideI18n()`

实现位于 `packages/core/src/runtime/useSlideI18n.ts`，由 `@slidecraft/core` 公共入口导出，返回 `{ t, tm }`：

```vue
<script setup lang="ts">
import { computed } from 'vue'
import { useSlideI18n } from '@slidecraft/core'

const { t, tm } = useSlideI18n()
const bullets = computed(() => tm<string[]>('bullets'))
</script>

<template>
  <h2>{{ t('title') }}</h2>
  <p>{{ t('greeting', { name: 'Ada' }) }}</p>
  <p v-for="item in bullets" :key="item">{{ item }}</p>
</template>
```

### `t(path, params?)`

- `path` 相对于当前页面本地化 `content`：例如 `t('title')` 读取本页 `content[lang].title`，`t('flow.title')` 读取嵌套字段。不要拼 `deck.slides.<id>.` 或 `blueprintDeck.` 前缀。
- 读取顺序：`当前 locale 的页面字段` → `当前课件 defaultLocale 的页面字段`。
- 如果两处都不是字符串：返回明确失败标记（传入的 `path`）并在开发模式下输出 `[SlideCraft]` 警告；**绝不会写死回退 `'zh-CN'`**，正常情况下也不会出现原始路径字符串。
- `params` 支持 `{参数}` 替换。

### `tm<T>(path)`

- 用于读取数组或对象，读取顺序同样是当前 `locale` → `defaultLocale`。
- 在 `script setup` 中通过 `computed(() => tm<T>('bullets'))` 使用，泛型 `T` 为调用方类型断言；切语言后计算属性会重新求值。

### 作用域约束与三条渲染路径

`useSlideI18n` 通过 Vue `provide/inject` 获取当前 `deck.id`、`slide.id` 和 `defaultLocale`，提供者是统一包装器 `packages/core/src/runtime/DeckSlide.vue`（亦从 `@slidecraft/core` 导出）（props `{ deck, slide }`）。框架的普通演示、演讲者当前页、演讲者下一页预览和观众视图都使用 `<SlideViewport><DeckSlide ... /></SlideViewport>` 路径。在包装器之外（或未包装的普通组件 `setup` 中）调用 `useSlideI18n()` 会直接抛出带 `DeckSlide` 说明的错误。

## 4. 外壳元数据与框架界面取词

- 课件级标题、页面标题、章节、时长和备注统一由 `packages/core/src/i18n/index.ts` 的 `useDeckContent(deck)` 读取（也从 `@slidecraft/core` 导出），回退顺序为当前 `locale` → `defaultLocale`。它返回 `{ deckT, slideTitle, slideSection, slideDuration, slideNotes }`，供 `App.vue`、`PresenterView.vue` 和 `useDeck` 的标题回调使用，因此底部导航、总览、备注弹层、演讲者页眉和 `document.title` 来源完全一致。可选的 `duration`/`notes` 在两种语言都缺失时返回空字符串，不显示原始路径。
- 框架工具栏、按钮、弹层标题和无障碍标签使用 `useI18n()` 的 `t('app.*')`，回退规则仍是 `当前 locale` → `'zh-CN'`（框架界面始终按三语言维护完整）。页面里如需引用框架按钮文案，也用 `useI18n()` 而不是 `useSlideI18n()`。
- `useI18n()` 继续返回 `{ locale, locales, t, tm, setLocale }`：`locale` 为当前语言响应式 ref，`locales` 为框架支持语言常量数组，`setLocale(value)` 设置语言。框架的 `t`/`tm` 仍使用 `当前 locale → zh-CN` 回退。

注意：框架界面语言选择器（`LanguagePicker`）始终列出框架支持的三种界面语言（选项带 `data-locale`）。即使课件 `locales` 只声明 `['zh-CN']`，用户仍可切换界面语言；此时框架按钮切到对应界面语言，课件正文和元数据回退到 `defaultLocale`（例如中文）。

### QA 语言巡检契约（已由 `@slidecraft/qa` 落地）

- `slidecraft-qa visual` 与 `slidecraft-qa offline` 只遍历课件的 `deck.locales ?? [deck.defaultLocale]`（运行时不引入 Bridge：从 `.app-shell[data-locales]` 读取；也可被 `slidecraft.qa.config.ts` 的 `locales` 或 CLI `--locales` 覆盖）。**不会因为只启用 `zh-CN`、缺 `ja`/`en` 或固定文案在不同语言下不变而报错。**
- 每个巡检语言使用干净的浏览器 `Context`，通过初始化脚本预置 `localStorage['slidecraft-locale']`（包 `try/catch`）并在打开后核对 `document.documentElement.lang`；若受限环境存储不可用导致不一致，则回退用真实 `LanguagePicker` UI（`data-locale` 定位）切换，并等待 `<html lang>` 更新后共享 `settlePage()` 再检查。
- 非基础语言缺 `bullets`/`subtitle`/`notes` 等可选字段时按当前语言 → 课件 `defaultLocale` 回退；冒烟测试另外用真实键盘（focus、Enter、方向键、Escape、`aria-expanded`）和 `data-locale` 点击验证选择器本身可用及 `<html lang>` 变化。框架界面按钮等 `app.*` 文案仍按 `当前语言 → 'zh-CN'` 字典回退，与课件内容回退相互独立。
- 阶段 5 的 P1 检查同样按课件语言策略工作：
  - 缩略拼图 `sheets` 默认按 `locale` 分组生成不同拼图文件（如 `sheet-01-zh-CN.jpg`），避免不同语言的截图混在同一张走查图里；`sheets.json` 逐项记录每格的 `locale`、`pageId`、`pageIndex` 与原截图路径。
  - `probes` 基线条目键格式为 `<locale>#<pageIndex>:<pageId>:<probeName>`，同一探针在不同语言的布局分别记录与比较；`--locales` 局部运行/更新只处理对应语言范围。
  - `typography` pass 在 `visual` 中按本轮 `locales` 逐语言扫描，issue 带 `locale`；文案与 `messages` 的 `snapshot`/`verify-snapshot` 保真对比覆盖所有已提供的语言键（语言文案改动默认会被 `content.<slideId>.<locale>...` 路径报告，样式保真任务不要混入文案改动）。

## 5. 语言持久化

语言选择保存在 `localStorage` 的 `slidecraft-locale` 键中，同时更新 `<html lang>`，行为未改变：

- 首次打开或保存值无效（不在 `zh-CN`/`ja`/`en` 中）时使用 `zh-CN`（框架界面的初始语言；课件正文仍按当前语言和 `defaultLocale` 解析）。
- 每次语言变化都会写入 `localStorage` 并更新 `<html lang>`。
- 存储被禁用或不可用时（如部分 `file://` 受限策略），语言切换仍有效，但刷新后不一定保留；读写存储均有异常捕获。
- `http://` 与 `file://` 可能使用不同的存储区域。
- SSR（如 `check:content` 的 Vite `ssrLoadModule`）下没有 `window`/`document` 时，初始化和监听回调会自动跳过 DOM 与存储访问，因此可直接在 Node 中加载页面模块。

## 6. 维护检查清单

- 基础语言 `messages[defaultLocale].title` 存在且为字符串。
- 每页基础语言 `content[defaultLocale]` 有字符串 `title` 和 `section`；`duration`/`notes` 可省略。
- 字符串用 `useSlideI18n().t`（或框架界面用 `useI18n().t`）；数组和对象用 `computed(() => tm<T>(...))`。
- 图片 `alt`、无障碍标签和讲师备注按需翻译；非基础语言缺字段允许回退，不必机械补齐所有键。
- 长文本在启用的各语言下切换后无内容溢出。
- 在根目录或 `app/` 运行 `npm run check:content -- --entry <课件入口>`（如 `decks/my-course/index.ts`）与 `npm run build` 验证；独立课件直接运行 `npm run check:content` 与 `npm run check:visual`（会按 `locales` 巡检并包含 `reduced-motion` pass）。

如需为**框架本身**新增一种界面语言（例如 `ko`），属于框架级改动而非普通课件操作：需在 `packages/core/src/core/types.ts` 的 `Locale`、`packages/core/src/i18n/index.ts` 的 `locales` 和 `app` 字典、`i18n/showcase.ts` 的展示站字典、`LanguagePicker.vue` 的 `labels` 以及 `global.css` 的排版规则中同步扩展，并运行完整构建与测试。普通课件不需要扩展框架语言列表。
