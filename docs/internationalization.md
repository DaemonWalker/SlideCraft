# 多语言

多语言状态与框架字典源码位于 `packages/core/src/i18n/index.ts`（随 `@slidecraft/core` 预编译进 `dist` 公共入口导出），课件多语言内容位于各课件的 `messages.ts` 和 `slides/<id>/index.ts`。框架当前支持三种语言代码：`locales = ['zh-CN', 'ja', 'en'] as const` 与 `type Locale = (typeof locales)[number]` 定义在 `packages/core/src/core/locales.ts`，`core/types.ts` 与 `i18n/index.ts` 转发导出 `Locale`，从 `@slidecraft/core` 导入的类型不变。`LocaleMessages<T>` 仍为 `Partial<Record<Locale, T>>`（未收紧为全语言必填），只提供部分语言的课件与内容合法：

| 语言代码 | 语言 | 框架界面 `app.*` 默认回退 | 课件内容默认回退 |
| --- | --- | --- | --- |
| `zh-CN` | 中文 | 是（固定回退到 `zh-CN`） | 仅当课件 `defaultLocale` 为 `'zh-CN'`（默认值）时 |
| `ja` | 日文 | 当前语言有 `app.*` 时直接用日文 | 当前语言页面字段 → 课件 `defaultLocale` |
| `en` | 英文 | 当前语言有 `app.*` 时直接用英文 | 当前语言页面字段 → 课件 `defaultLocale` |

语言状态是模块级共享响应式 `ref`，界面、课件正文、总览、讲师备注、演讲者视图和浏览器标题会随语言切换更新。消息容器使用 Vue `reactive`，运行时注册的课件字典同样具有响应式。

## 1. 框架字典与课件字典的边界

`packages/core/src/i18n/index.ts` **只内置框架字典**（框架代码中不 import 任何 `decks/*` 或展示站模块），初始消息树只有两个顶层分支：

```text
app        # 工具栏、导航、弹层、备注空态、演讲者界面、快捷键与无障碍标签
decks      # 运行时课件注册根（启动时由 registerDeckMessages 填充，不在源码中硬编码课件）
```

框架初始字典树**不再内置 `showcase`**：展示站字典已迁移到 `app/src/showcase/messages.ts`。`app/src/main.ts` 在 `import.meta.env.MODE === 'showcase'` 分支动态 `import('./showcase/ShowcaseApp.vue')` 与 `import('./showcase/messages')`，在调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })` 挂载前先调用 `registerMessages('showcase', showcaseMessages)`。展示站字典本地用 `WidenMessages` 宽化类型形状（字符串宽化为 `string`、只读数组宽化为可变元素数组，因此允许中文/英文 `typewriterTokens` 为 5 段、日文为 4 段），`ja`/`en` 受 `ShowcaseShape` 约束，非数组 key 漏翻或拼错会被 `tsc` 抓住；静态 `app` 字典同样用 `WidenStrings` / `AppDictShape` 做宽化三语形状约束。动态课件内容使用宽松索引签名 `MessageTree`（`{ [key: string]: MessageValue }`）。

框架源码中没有顶层 `deck` 或 `blueprintDeck` 字典，也不 import `decks/*`。每个应用实例加载一套课件，`createSlideCraftApp({ deck })` 在挂载前调用 `registerDeckMessages(deck)`，将课件内容注册到：

```text
decks.<deck.id>
├─ title / subtitle / ...     # 来自 deck.messages[locale]
└─ slides.<slide.id>          # 来自 slide.content[locale]
   ├─ title / section / duration? / notes?
   └─ 页面自己的正文、数组、对象字段
```

`registerDeckMessages(deck)` **不再把 `defaultLocale` 内容预填拷贝进缺失语言的注册字典**：它只注册各语言实际提供的 `deck.messages[lang]` 与该语言存在的 `slide.content[lang]`，并整体替换 `decks.<deck.id>` 对应条目（不浅合并，不残留上一次注册的旧字段；某语言既无课件 `messages` 也无任何页面 `content` 时删除该语言下的旧条目）。运行时缺字段由 `useSlideI18n` / `useDeckContent` 按路径回退到课件 `defaultLocale`。

### 运行时注册命名空间：`registerMessages`

`registerMessages` 从 `@slidecraft/core` 公共入口导出，签名与类型 `MessageTree` 如下：

```ts
function registerMessages(namespace: string, namespaceMessages: Partial<Record<Locale, unknown>>): void
type MessageTree = { [key: string]: MessageValue }
```

- 写入行为：遍历三种支持语言，对 `namespaceMessages[lang]` 做运行时 `isPlainObject` 校验；是普通对象时浅拷贝写入 reactive 根下的 `messages[lang][namespace]`（按语言整体写入/替换），未提供该语言或值不是普通对象时 `delete messages[lang][namespace]` 旧的同名 namespace（便于 HMR 清理或撤下一门语言）。不影响其他 namespace。
- 命名空间限制：`namespace` 必须是非空字符串且不含 `.`，且不能是保留或原型污染风险名 `'app'`、`'decks'`、`'__proto__'`、`'constructor'`、`'prototype'`，违反时抛出 `Error`。

一次应用只加载一套课件；`?deck=blueprint` 的选择只发生在开发组装入口 `app/src/main.ts`。

## 2. 课件语言策略：`defaultLocale` 与 `locales`

课件通过 `defineDeck` 声明语言策略（类型 `Locale` 为 `'zh-CN' | 'ja' | 'en'`）：

- `defaultLocale`：可选，默认 `'zh-CN'`。它是课件内容（包括页面 `content` 和课件级 `messages`）的**唯一回退语言**。例如 `defaultLocale: 'en'` 时，日文缺字段回退到英文，不会先回退中文。
- `locales`：可选，本课件启用并计划巡检的语言数组。提供时必须包含 `defaultLocale`，元素必须属于支持的 `Locale`。`locales: []` 空数组**不是合法配置**：`content-check` 仍会报 `invalid-locales` / `locales-missing-default` 等问题；只是运行时 `getDeckLocales(deck)` 用 `deck.locales?.length` 判断，对空数组也保证返回非空的 `[defaultLocale]`，避免渲染与导航拿到空列表。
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
- 读取顺序：在候选 `[当前 locale, context.defaultLocale]` 中依次查找第一个**字符串**值——当前语言值存在但是数字、对象等非字符串时也会继续回退，而不会被 `??` 截住。
- 如果两处都找不到字符串：返回传入的 `path`，并在开发模式下输出 `[SlideCraft]` 警告（按 composable 实例内的 `Set` 以 `locale:path` 去重，同一路径同一语言不重复刷警告）；**绝不会写死回退 `'zh-CN'`**。
- `params` 支持 `{参数}` 替换（只对已解析到的字符串插值）。

### `tm<T>(path)`

- 用于读取数组或对象，读取顺序同样是当前 `locale` → `defaultLocale`，但采用 nullish（`??`）回退：只有当前值为 `null`/`undefined` 时才回退，不检查目标是否为字符串。
- `tm<T>` 不对对象/数组做插值，返回类型仍为 `T`（不追加 `undefined`）；泛型 `T` 为调用方类型断言，在 `script setup` 中通过 `computed(() => tm<T>('bullets'))` 使用，切语言后计算属性会重新求值。当当前 `locale` 与 `defaultLocale` 都解析为 `undefined`/`null` 时，开发模式（DEV）会输出一条带 `[SlideCraft]` 前缀的警告（格式含 `页面 <deckId>/<slideId>`、`缺少字段 "<path>"（tm）`），并在该 composable 实例内按 `tm:<locale>:<path>` 去重（QA 中归入 `slidecraft-warning`，`preset: 'strict'` 下为 `error`）；解析到任意非 null 值（数组、对象、数字、字符串、布尔等）保持静默，不检查泛型 `T`。`useI18n().tm`（框架全局字典读取）仍保持原样不发 DEV 警告，勿混淆。

### 作用域约束与三条渲染路径

`useSlideI18n` 通过 Vue `provide/inject` 获取当前 `deck.id`、`slide.id` 和 `defaultLocale`，提供者是统一包装器 `packages/core/src/runtime/DeckSlide.vue`（亦从 `@slidecraft/core` 导出）（props `{ deck, slide }`）。框架的普通演示、演讲者当前页、演讲者下一页预览和观众视图都使用 `<SlideViewport><DeckSlide ... /></SlideViewport>` 路径。在包装器之外（或未包装的普通组件 `setup` 中）调用 `useSlideI18n()` 会直接抛出带 `DeckSlide` 说明的错误。

## 4. 外壳元数据与框架界面取词

- 课件级标题、页面标题、章节、时长和备注统一由 `packages/core/src/i18n/index.ts` 的 `useDeckContent(deck)` 读取（也从 `@slidecraft/core` 导出）。它返回 `{ deckT, slideTitle, slideSection, slideDuration, slideNotes }`，供 `App.vue`、`PresenterView.vue` 和 `useDeck` 的标题回调使用，因此底部导航、总览、备注弹层、演讲者页眉和 `document.title` 来源完全一致。`deckT`/`slideText`（各 `slide*` 方法内部复用）在候选 `[当前 locale, defaultLocale]` 中找第一个**字符串**值，全部缺失时返回**空字符串 `''`**（不返回 key path）；`deckT(path = 'title', params)` 等签名不变。
- 框架工具栏、按钮、弹层标题和无障碍标签使用 `useI18n()` 的 `t('app.*')`：`t` 在候选 `[当前 locale, 'zh-CN']` 中找第一个**字符串**值，全部缺失时返回原 `path`（不输出 `console.warn`）。页面里如需引用框架按钮文案，也用 `useI18n()` 而不是 `useSlideI18n()`。
- `useI18n()` 返回 `{ locale, locales, t, tm, setLocale }`：`locale` 为当前语言响应式 ref，`locales` 为框架支持语言常量数组，`setLocale(value)` 设置语言；`tm<T>(path)` 为 nullish（`??`）回退到 `'zh-CN'`，返回类型为 `T`。注意三个家族 `t` 的最终兜底并不相同：`useI18n().t` 与 `useSlideI18n().t` 返回 `path`，`useDeckContent` 的字符串读取返回 `''`，共同点是候选列表里只接受字符串值。

注意：框架界面语言选择器（`LanguagePicker`）始终列出框架支持的三种界面语言（选项带 `data-locale`）。即使课件 `locales` 只声明 `['zh-CN']`，用户仍可切换界面语言；此时框架按钮切到对应界面语言，课件正文和元数据回退到 `defaultLocale`（例如中文）。

### QA 语言巡检契约（已由 `@slidecraft/qa` 落地）

- `slidecraft-qa visual` 与 `slidecraft-qa offline` 只遍历课件的有效语言列表（即 `getDeckLocales(deck)`：`deck.locales` 非空时取其副本，省略或为空数组时为 `[defaultLocale]`；运行时不引入 Bridge：从 `.app-shell[data-locales]` 读取；也可被 `slidecraft.qa.config.ts` 的 `locales` 或 CLI `--locales` 覆盖）。**不会因为只启用 `zh-CN`、缺 `ja`/`en` 或固定文案在不同语言下不变而报错。**
- 每个巡检语言使用干净的浏览器 `Context`，通过初始化脚本预置 `localStorage['slidecraft-locale']`（包 `try/catch`）并在打开后核对 `document.documentElement.lang`；若受限环境存储不可用导致不一致，则回退用真实 `LanguagePicker` UI（`data-locale` 定位）切换，并等待 `<html lang>` 更新后共享 `settlePage()` 再检查。
- 非基础语言缺 `bullets`/`subtitle`/`notes` 等可选字段时按当前语言 → 课件 `defaultLocale` 回退；冒烟测试另外用真实键盘（focus、Enter、方向键、Escape、`aria-expanded`）和 `data-locale` 点击验证选择器本身可用及 `<html lang>` 变化。框架界面按钮等 `app.*` 文案仍按 `当前语言 → 'zh-CN'` 字典回退，与课件内容回退相互独立。
- 高级 QA 能力同样遵循课件的 `locales` 策略：`sheets` 默认按语言分组拼图，`probes` 按语言分别记录和比较基线，`typography` 逐语言扫描，`snapshot`/`verify-snapshot` 覆盖快照中所有已提供语言的内容键。配置与字段格式见 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md)。

## 5. 语言持久化

语言选择保存在 `localStorage` 的 `slidecraft-locale` 键中，同时更新 `<html lang>`：

- 首次打开或保存值无效（不在 `zh-CN`/`ja`/`en` 中）时使用 `zh-CN`（框架界面的初始语言；课件正文仍按当前语言和 `defaultLocale` 解析）。读取初始值发生在模块 import 时。
- 持久化副作用采用**惰性启动**：模块 import 时不再立即执行 `watch(..., { immediate: true })` 去写 `localStorage` 或改 `<html lang>`，而是首次调用 `useI18n()` 时幂等执行 `ensureLocaleSync()`——在浏览器环境中通过 detached `effectScope(true)` 创建持久化 watcher 并立即同步一次 `<html lang>` 与 `localStorage`。它脱离单个组件生命周期（组件卸载不会停掉同步），且多次调用 `useI18n()` 只创建一次。
- 之后每次语言变化都会写入 `localStorage` 并更新 `<html lang>`。
- 存储被禁用或不可用时（如部分 `file://` 受限策略），语言切换仍有效，但刷新后不一定保留；读写存储均有异常捕获。
- `http://` 与 `file://` 可能使用不同的存储区域。
- SSR（如 `check:content` 的 Vite `ssrLoadModule`）下没有 `window`/`document` 时，初始化和 `ensureLocaleSync()` 会自动跳过 DOM 与存储访问（不创建 `effectScope`），因此可直接在 Node 中加载页面模块。

## 6. 维护检查清单

- 基础语言 `messages[defaultLocale].title` 存在且为字符串。
- 每页基础语言 `content[defaultLocale]` 有字符串 `title` 和 `section`；`duration`/`notes` 默认可省略（若 QA 配置 `requireNotes: true`，则 `defaultLocale` 与 `deck.locales` 声明的每个语言的 `notes` 都必须是 trim 后非空字符串，缺失报 `content-notes-missing`）。
- 字符串用 `useSlideI18n().t`（或框架界面用 `useI18n().t`）；数组和对象用 `computed(() => tm<T>(...))`。
- QA `content` 的静态 i18n 检查（`packages/qa/src/content-check/i18n-check.ts`）核对模板中 `useSlideI18n` 的 `t`/`tm` 字符串字面量路径：基础语言 `content[defaultLocale]` 缺路径报 `i18n-key-missing`（默认 `error`），`t` 对应基础语言值非字符串报 `i18n-value-type-mismatch`（默认 `error`）；`useSlideI18n` **只读页面 `slide.content`**（注册到 `decks.<id>.slides.<slideId>` 下）并回退 `defaultLocale`，不读 `deck.messages` 或全局 `app.*` 字典。非基础语言缺键回退 `defaultLocale` 属正常行为，不报错。`content` 自定义业务 key 只用字母数字、`-`、`_`；含 `.` 的 key 会被 `readMessageTree` 拆层读不到，QA 报 `message-key-invalid`（默认 `warning`，`preset: 'strict'` 升 `error`）。
- 图片 `alt`、无障碍标签和讲师备注按需翻译；非基础语言缺字段允许回退，不必机械补齐所有键。
- 长文本在启用的各语言下切换后无内容溢出。
- 在根目录或 `app/` 运行 `npm run check:content -- --entry <课件入口>`（如 `decks/my-course/index.ts`）与 `npm run build` 验证；独立课件直接运行 `npm run check:content` 与 `npm run check:visual`（会按 `locales` 巡检并包含 `reduced-motion` pass）。

如需为**框架本身**新增一种界面语言（例如 `ko`），属于框架级改动而非普通课件操作：需在 `packages/core/src/core/locales.ts` 的 `locales`（`Locale` 类型随之推导）、`packages/core/src/i18n/index.ts` 的 `app` 三语字典（`AppDictShape` 会校验形状）、`app/src/showcase/messages.ts` 的展示站字典（`ShowcaseShape` 会校验 `ja`/`en` 等语言形状，宽化数组长度差异）与 `showcaseMessages` 的 `Record<Locale, ...>` 映射、`LanguagePicker.vue` 的 `labels` 以及 `global.css` 的排版规则中同步扩展，并运行完整构建与测试。普通课件不需要扩展框架语言列表。
