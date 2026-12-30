# 开发规范

## 仓库布局与依赖安装

仓库采用根目录 **npm workspaces** 管理依赖与版本解析：

- 根 `package.json` 为 `private: true`，`workspaces` 为 `["app", "packages/*", "decks/*"]`；根 `package-lock.json` 是唯一锁文件（已移除旧的 `app/package-lock.json`）。
- 根 `.npmrc` 指定 npm registry；原先位于 `app/.npmrc` 的配置已上移，避免 npm 在 workspace 模式下提示忽略子目录配置。
- `@slidecraft/core` 位于 `packages/core`，`app` 与 `decks/*` 通过 `"file:..."` 依赖声明引用它，npm workspaces 将其链接为根 `node_modules/@slidecraft/core` 符号链接，根 `node_modules` 下只有一套提升的依赖（如单一 `vue` 副本）。

**首次安装或 lockfile 更新一律在仓库根目录执行 `npm install`（CI 执行 `npm ci`）**，不要在 `app/` 单独生成子 lockfile。

## 工作目录与命令

### 根目录便捷脚本（转发到 workspace，无递归调用）

| script | 实际作用 |
| --- | --- |
| `npm run dev` | `npm run dev --workspace slidecraft-vue`（默认端口 7100，占用时顺延） |
| `npm run dev:showcase` | `npm run dev:showcase --workspace slidecraft-vue`（`vite --mode showcase`） |
| `npm run typecheck:core` | 对 `packages/core` 执行 `vue-tsc --noEmit -p tsconfig.json` |
| `npm run typecheck` | `typecheck:core` ＋ `app` 的 `typecheck`（`app` 的 `tsconfig.json` 同时包含 `../templates/slides`） |
| `npm run check:content` | 运行 `app` 的 `check:content`（默认检查 demo 与 blueprint） |
| `npm test` | 运行 `app` 的 `test`（`node --test tests/*.test.mjs`） |
| `npm run check` | 根 `typecheck`（core＋app＋templates）＋ `check:content` |
| `npm run build` / `npm run build:pages` | 分别转发到 `app` 的普通课件构建和展示站构建 |

### `app/` 与 `packages/core` 脚本

| 位置 / script | 实际命令与作用 |
| --- | --- |
| `packages/core` `typecheck` | `vue-tsc --noEmit -p tsconfig.json`，覆盖 `packages/core/src/**/*.ts` 与 `.vue`（含 `src/env.d.ts` 中 `.vue`、`?attachment`、Vite 客户端类型声明） |
| `app` `dev` / `dev:showcase` | 启动课件开发服务器或 `--mode showcase` 展示站开发服务器 |
| `app` `typecheck` | `vue-tsc --noEmit` |
| `app` `typecheck:core` | `npm run --prefix ../packages/core typecheck` |
| `app` `check:content` | `node scripts/check-content.mjs`；无 `--entry` 时默认同时检查 `../decks/demo/index.ts` 和 `../decks/blueprint/index.ts`；`--entry <path>` 可重复指定其他课件入口（相对路径以 `app/` 为基准，也可传绝对路径） |
| `app` `test` | `node --test tests/*.test.mjs`：内容检查与回退、包边界静态扫描、真实 Vite 构建模块图与单 Vue 实例断言、模板编译渲染测试 |
| `app` `check` | `npm run typecheck` ＋ `npm run check:content` |
| `app` `build` / `build:offline` | `npm run typecheck && vite build`（`build:offline` 调用 `build`），输出单文件 `dist/index.html` |
| `app` `build:pages` | `npm run typecheck && vite build --mode showcase`，输出展示站 `dist/index.html`（覆盖同目录构建产物；交付离线课件前最后重跑 `npm run build`） |
| `app` `preview` | `vite preview --host 0.0.0.0` 预览构建目录 |

开发服务器默认使用 7100 端口。`check:content`、`npm test` 以及 Node 直接加载 `@slidecraft/core/vite` 都依赖 Node 原生类型擦除（Node 22.18+，推荐 Node 24）。

`check:content` 不依赖长期运行的 dev server：它通过 Vite Node API `createServer` 在进程内创建临时 server（`configFile: false`、`appType: 'custom'`、`port: 0`、`hmr: false`、`optimizeDeps: { noDiscovery: true, include: [] }`、`plugins: [attachmentLimits(), vue()]`、`resolve: { dedupe: ['vue'] }`、`server.fs.allow: [REPO_ROOT]`），用 `server.ssrLoadModule()` 加载 `.vue`、SVG、`?attachment` 和 `@slidecraft/core` 源码模块图，并在 `finally` 中 `await server.close()`。

当前有基于 `node:test` 的自动化测试，没有配置 ESLint 或格式化脚本；类型检查、内容检查、自动化测试和浏览器检查都是必要步骤。修改公共组件时，还需在展示站检查对应示例及三语言排版。

## `@slidecraft/core` 公共 API 与源码导出模式

- **源码导出**：`packages/core/package.json` 的 `exports["."]` 直接指向 `./src/index.ts`，内部引用 `.ts` 和 `.vue` 源文件。修改 `packages/core/src` 后消费方无需构建 core 包即可生效；本项目不建 core 的预构建 `dist`。
- **消费方要求**：Vite 项目必须使用 `@vitejs/plugin-vue`，并配置 `resolve: { dedupe: ['vue'] }`（本项目同时 dedupe `@lucide/vue`），确保源码形式的 core 与消费方共享同一个 Vue 模块实例。
- **`./vite` 构建辅助子路径**：`export { attachmentLimits } from '@slidecraft/core/vite'`（同时导出类型 `AttachmentLimitsOptions`）。该文件仅使用 `node:fs/promises`、`node:path` 和 `import type`（不含运行时的 Vite 模块依赖），内部相对导入写显式 `./attachment-limits.ts`，以便 Node 24 原生类型擦除直接加载（如 `app/scripts/content-check.mjs`）。
- **样式**：`createSlideCraftApp()` 自动导入 `global.css` 和 `themes/engineering-blueprint.css`；如需手动引用也可用 `@slidecraft/core/styles/global.css` 和 `@slidecraft/core/styles/engineering-blueprint.css`。
- **公共导出**（`packages/core/src/index.ts`）：
  - `createSlideCraftApp`（支持 `{ deck, mount?, rootComponent? }`）、`defineDeck`、`defineSlide`、`DeckSlide`；
  - `Slide`、`SlideViewport`、`LanguagePicker`，以及全部 8 个布局组件和 22 个内容组件；
  - `useSlideI18n`、`useI18n`、`useDeckContent`、`useReducedMotion`、`registerDeckMessages`、`getDeckDefaultLocale`、`getDeckLocales`、`getDeckMessageRoot`；
  - `DeckDefinition`、`DeckMessages`、`DeckTheme`、`Locale`、`LocaleMessages`、`MessageValue`、`SlideContent`、`SlideDefinition`、`SlideDensity`、`SlideInput`、`CreateSlideCraftAppOptions` 及全部组件数据接口类型。
- **禁止深层导入**：`decks/*`、`templates/*`、`examples/*` 和 `app/src/showcase/` 中的页面与示例一律写 `import { ... } from '@slidecraft/core'` 或 `import type { ... } from '@slidecraft/core'`。自动化测试会扫描并拒绝指向 `packages/core/src` 或越出课件目录的框架引用。

## 包边界与模块图保护

- `packages/core` 不得 import 任何具体课件（`decks/*`）、`app/` 源码、`ShowcaseApp`、`packages/qa`、`@slidecraft/qa` 或 Playwright；`package.json` 也不声明 QA 依赖。
- `App.vue` 只接收 `deck` prop，不知道 demo 或 blueprint 的存在；`createSlideCraftApp` 不再判断 `import.meta.env.MODE === 'showcase'`，而是通过可选 `rootComponent` 支持展示站挂载。
- 展示站选择逻辑放在 `app/src/main.ts`：当 `import.meta.env.MODE === 'showcase'` 时动态 `import('./showcase/ShowcaseApp.vue')` 并调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })`。普通构建中该分支被替换为常量并死代码消除。
- `app/scripts/module-graph-guard.ts` 在每次 `vite build` 的 `generateBundle` 中检查 `this.getModuleIds()` 和所有 chunk 的 `modules`：
  - 任何模式都拒绝 `packages/qa/`、`@slidecraft/qa`、`playwright` / `playwright-core`、`slidecraft.qa.config`、QA fixtures、`installQaBridge`；
  - 非 `showcase` 模式额外拒绝 `ShowcaseApp.vue` 和任何 `/src/showcase/` 模块。
- `app/tests/package-boundaries.test.mjs` 还会真实执行一次 `vite build` 到临时目录（`finally` 中删除），捕获完整模块 ID 集合并断言只存在 1 个 `vue.runtime.esm-bundler.js` 模块。
- 若某段代码确实只应在开发期存在，不能仅靠字符串或假设 Tree Shaking 兜底，必须以上述模块图检查为准。

## 代码风格

遵循现有代码风格，不引入另一套约定：

- Vue 单文件组件使用 `<script setup lang="ts">` 和 Composition API。
- TypeScript 开启严格模式；为 Props、课件结构和字典数组提供明确类型。
- 使用 2 空格缩进、单引号，不添加行尾分号。
- 框架组件统一从 `@slidecraft/core` 导入；新增公共组件需在 `packages/core/src/components/index.ts` 导出并确认根 `src/index.ts` 已覆盖（`export * from './components'` 会自动转发组件），同步更新公共类型导出与 `docs/components.md`。
- 页面独有样式放在对应 SFC 的 `<style scoped>` 中；跨组件颜色、字体、圆角和阴影复用 `packages/core/src/styles/global.css` 中的主题变量。
- 图标使用现有 `@lucide/vue`（core 已声明依赖，独立课件若直接在 SFC 中引入图标请在课件自身 `dependencies` 中也声明），不要新增远程图标或字体依赖。

## 课件与固定画布

- 所有页面按 1920 × 1080 逻辑尺寸设计；不要让窗口尺寸改变页面内部排版，适配由 `SlideViewport` 统一处理。
- 优先组合现有 `Slide`、布局和内容组件；特殊设计可使用页面局部 HTML、CSS 或 SVG。
- 内容过多时优先删减或拆页，不要通过破坏固定画布规则解决溢出。
- `deck.id` 与每个 `slide.id` 必须非空、不含 `.`，且 `slide.id` 在课件内唯一；页面定义通过 `defineSlide({ id, component, content })` 与页面组件放在同一目录 `slides/<id>/`。
- 页面元数据只存于各语言 `content`，`App.vue`、`PresenterView.vue` 统一从 `decks.<deck.id>` 读取。
- 普通演示、演讲者当前页／下一页、观众视图渲染页面都必须经过 `DeckSlide`（core 视图已内置），页面内部用 `useSlideI18n()` 取词。

## 多语言与可访问性

- 框架界面文案（`app.*`）维护中、日、英三种语言并回退到 `zh-CN`；具体课件不强制三语言齐全，由 `defaultLocale`（默认 `zh-CN`）和可选 `locales` 声明。
- 课件页面字符串使用 `useSlideI18n()` 的 `t()`，数组和对象使用 `computed(() => tm<T>(...))`；回退顺序为当前语言 → 课件 `defaultLocale`。
- 允许课件只提供 `zh-CN`、部分字段英文或固定英文文案。
- 新增交互控件时提供可访问名称、键盘操作和可见焦点样式；语言选项保持 `data-locale` 属性。
- 新增弹层时优先复用原生 `dialog` 行为；动效尊重现有 `prefers-reduced-motion` 设置。

## 资源与离线约束

- 课件图片放入课件自己的 `assets/` 并通过 ES Module 静态导入；展示站自用的示例资源放在 `app/src/showcase/assets/`。
- 可下载附件放在课件的 `assets/` 下并使用 `?attachment` 导入，通过 `@slidecraft/core/vite` 的 `attachmentLimits()` 校验与内嵌。
- 不使用 CDN、远程脚本、远程字体或运行时 `fetch()` 本地文件；优先 SVG、WebP 或压缩后的 PNG。
- 不直接手工编辑 `dist/index.html`；也不要把构建产物复制或覆盖到仓库根目录的已跟踪 HTML 文件。
- `node_modules/`、`dist/`、`.verification/`、`.slidecraft-qa/`、日志等已被忽略，不作为源码交付。

## 常见修改入口

| 任务 | 主要文件 | 还需检查 |
| --- | --- | --- |
| 修改页面结构 | `decks/<deck>/slides/<id>/Slide.vue`（或外部课件对应目录） | 各启用语言排版、溢出、`@slidecraft/core` 导入、`useSlideI18n` 字段名 |
| 修改页面文案／备注 | `decks/<deck>/slides/<id>/index.ts`（`content`） | 基础语言 `title`/`section` 必填、`defaultLocale` 回退、备注与总览 |
| 新增或排序页面 | 新建 `slides/<id>/` ＋ `decks/<deck>/index.ts` 的 `slides` 数组 | `id` 唯一且不含点、`check:content`、Hash、总览 |
| 修改课件标题等元信息 | `decks/<deck>/messages.ts` | `defaultLocale` 的 `title` 必填、浏览器标题与弹层 kicker |
| 更换内置预览课件 | `app/src/main.ts`（开发组装层） | 传给 `createSlideCraftApp({ deck })` 的课件对象；保持 `?deck=blueprint` 与 `showcase` 分支可用 |
| 修改框架界面文案 | `packages/core/src/i18n/index.ts`（`app` 字典） | 中、日、英三份框架字典同步（纯路径迁移无需改文案） |
| 为框架新增界面语言 | `packages/core/src/i18n/index.ts`、`src/core/types.ts`、`src/i18n/showcase.ts`、`src/components/LanguagePicker.vue`、`src/styles/global.css` | 语言排版与文档 |
| 修改内容检查规则 | `app/scripts/content-check.mjs`、`check-content.mjs` | `app/tests/content-check.test.mjs` 正反用例与非零退出码 |
| 修改公共组件／core API | `packages/core/src/components/`、`src/index.ts`、`packages/core/package.json` | 公共导出类型、包 typecheck、展示站示例、组件参考与 QA 不入包边界 |
| 修改默认主题或可选主题 | `packages/core/src/styles/global.css`、`themes/engineering-blueprint.css`、`src/core/Slide.vue` | 作用域隔离、深浅色、三语言与密度测量幂等 |
| 修改公共页面模板 | `templates/slides/<Name>.vue` 与 `<Name>.ts` | 同步更新配套 `content` 示例、`templates/slides/index.ts` 与文档对照表；跑 `npm test` 模板渲染断言 |
| 修改构建或工作区配置 | 根 `package.json`、根 `package-lock.json`、`app/vite.config.ts`、`app/scripts/module-graph-guard.ts`、`.github/workflows/pages.yml` | 根 lockfile 同步、离线打开、普通构建无 showcase/QA、CI 产物路径 |

## 修改后的最低验证

1. 在根目录执行 `npm run typecheck`（core＋app＋templates）和 `npm test`；在 `app/` 或根目录执行 `npm run check:content`。
2. 在 `app/` 执行 `npm run build:pages` 验证展示站，随后再执行 `npm run build`，确保最后留在 `app/dist/index.html` 的是普通课件离线版本。
3. 检查浏览器控制台，无新增错误和 `[SlideCraft]` 溢出警告，无多 Vue 实例警告。
4. 逐一查看受影响页面，并切换中文、日文、英文；验证翻页、Hash、总览、备注、图片预览、键盘交互与小窗口缩放。
5. 涉及交付或独立包消费改动时，直接以 `file://` 打开 `app/dist/index.html`（含 `?deck=blueprint`）断网复验；涉及 `file:` 安装链路时同步验证 `examples/external-minimal`（独立 `npm install`、`npm run build`、离线打开）。
6. 所有临时测试脚本、临时 Vite server 和无头浏览器必须在 `finally` 中清理并确认端口释放，不留后台进程或临时 profile 目录。
7. 更新受影响的 README、`docs/` 和必要的语言字典；不执行未授权的 `git commit`／`git push`。

根目录现有的已跟踪单文件 HTML（如 `AI-Coding入门培训-单文件版-20261217.html`）是独立交付文件；除非用户明确要求，不要用新构建结果覆盖它。
