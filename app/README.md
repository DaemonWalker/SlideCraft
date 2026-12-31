# SlideCraft 开发外壳与组件展示站（`app/`）

本目录是 SlideCraft 的**开发组装层**和 GitHub Pages 组件展示站，不再是框架运行时或 QA 检查脚本的源码归属目录。

- 框架运行时、公共组件、主题样式和 i18n 引擎位于 [`../packages/core/`](../packages/core/README.md)，包名为 `@slidecraft/core`（源码导出）。
- 内容检查、模块图守卫等 Node 侧 QA 实现位于 [`../packages/qa/`](../packages/qa/README.md)，包名为 `@slidecraft/qa`。
- 默认示例课件与工程蓝图示例课件位于 [`../decks/demo/`](../decks/demo) 和 [`../decks/blueprint/`](../decks/blueprint)。
- 可复制的公共页面模板位于 [`../templates/slides/`](../templates/slides)。

## 安装与启动

先在**仓库根目录**执行一次 `npm install`（npm workspaces 统一安装并链接 `@slidecraft/core` 与 `@slidecraft/qa`，生成根 `package-lock.json`），然后可在 `app/` 或根目录执行命令：

```bash
cd app
npm run dev                            # 默认课件开发预览（端口 7100，占用时顺延）
npm run dev -- --port 7200             # 覆盖端口
npm run dev:showcase -- --port 7101    # 展示站开发预览（--mode showcase）
```

开发预览默认挂载 `decks/demo`；打开 `http://localhost:7100/?deck=blueprint` 预览 `decks/blueprint`。

## 检查与构建

```bash
npm run typecheck      # vue-tsc --noEmit（检查 app/src、vite.config.ts 和 ../templates/slides）
npm run typecheck:core # 调用 ../packages/core 的 vue-tsc 类型检查
npm run check:content  # slidecraft-qa content，默认同时检查 ../decks/demo 与 ../decks/blueprint
npm run check:content -- --entry ../decks/my-course/index.ts   # 自定义入口，--entry 可重复
npm test               # node --test tests/*.test.mjs（本包内容/边界/模块图/模板测试）
npm run check          # npm run typecheck + npm run check:content
npm run build          # npm run typecheck && vite build -> dist/index.html（普通课件离线单文件）
npm run build:offline  # 调用 npm run build
npm run build:pages    # npm run typecheck && vite build --mode showcase -> dist/index.html（展示站）
npm run preview        # vite preview
```

根目录提供对应的便捷转发脚本（`npm run build`、`npm run build:pages`、`npm run check`、`npm run typecheck` 等）。根 `npm test` 会依次执行 core、app、`@slidecraft/qa` 的全部测试（含本机 Edge 与联网干净安装测试）；无浏览器／无外网的快速纯单测使用根 `npm run test:unit`。

### 注意：`dist/index.html` 会被两种构建共用

- `npm run build` 输出普通课件根组件产物（默认 `demo`，支持 `?deck=blueprint`）。
- `npm run build:pages` 输出 `ShowcaseApp.vue` 展示站产物。
- 交付离线课件前最后执行一次 `npm run build`（或 `build:offline`），并用 `file://` 打开验证。

### 自动化模块图与包边界保护

- `vite.config.ts` 配置 `resolve.dedupe: ['vue', '@lucide/vue']` 保证单一 Vue 运行时，并直接从 `@slidecraft/qa/module-graph` 导入 `moduleGraphGuard()`（仓库已无 `app/scripts/` 兼容包装）。守卫在 `generateBundle` 检查 `this.getModuleIds()` 与 chunk `modules`：禁止 QA、`@slidecraft/qa`、Playwright、QA 配置进入任何产物；普通课件构建还禁止 `ShowcaseApp.vue` 和路径含 `/src/showcase/` 的模块，并检查 HTML 中的 QA 特征字符串。因此展示站拆分出的所有模块都必须留在 `app/src/showcase/` 内。
- `app/tests/` 的 content 测试从 `@slidecraft/qa/content` 导入 API，并 spawn `packages/qa/bin/slidecraft-qa.mjs content` 验证 CLI。
- `package-boundaries.test.mjs` 使用 TypeScript AST 提取真实 import（忽略代码示例模板字符串与 SFC 非 `<script>` 文本）：
  - 静态扫描 `packages/core/src` 不反向依赖 `decks`、`app`、showcase、QA 或 Playwright，相对导入不越出 core 包。
  - 动态枚举 `decks/*` 下含 `.ts`/`.vue` 源码的目录，并扫描 `examples/external-minimal/src`、`examples/external-blueprint/src`：相对导入不越出各自根目录，裸导入只允许 `@slidecraft/core` 公共入口、公开样式子路径、`vue`（含 `vue/jsx-runtime`）与 `@lucide/vue`。
  - 扫描 `templates/slides`（目录内自包含，裸导入同上）与 `app/src`（相对导入仅允许落在 `app/src` 或 `decks/<课件>`，裸导入禁止 QA、Playwright、`@slidecraft/core/vite` 与 core 深路径）。
  - 校验 `@slidecraft/core` 与 `@slidecraft/qa` 的 `package.json` `exports`/`bin` 目标文件存在、`files` 数组非空。
- `npm test` 还执行模块图策略正负向用例与真实 Vite 构建测试（输出到临时目录并在 `finally` 删除），断言普通构建模块图无 showcase/QA 且只有一个 `vue.runtime.esm-bundler.js`；`templates.test.mjs` 在 `DeckSlide` 中真实编译渲染 7 个公共模板。

## `app/` 目录结构

```text
app/
├─ src/
│  ├─ main.ts                      # 组装入口：按 MODE 和 ?deck=blueprint 选择根组件/课件
│  ├─ env.d.ts                     # .vue / ?attachment 类型声明（vite/client）
│  └─ showcase/
│     ├─ ShowcaseApp.vue           # 组装外壳 + 模板；源码链接指向 packages/core/src/components/...
│     ├─ ComponentExample.vue      # 唯一外层 <Slide> + 30 个内联 v-else-if 分支（componentId: CatalogId）
│     ├─ catalog.ts                # CatalogId（30 个字面量联合）、componentCatalog 等目录元数据
│     ├─ exampleFixtures.ts        # supportedComponentIds（satisfies Record<CatalogId, true>）与代码样例/fixture
│     ├─ messages.ts               # 展示站三语字典（从 core 迁出，挂载前注册到 showcase 命名空间）
│     ├─ composables/              # useShowcaseRoute / useCopyFeedback / useExampleFlowPreview
│     └─ assets/                   # 展示站自用的示意 SVG 与示例附件
├─ tests/                          # content-check / package-boundaries / templates 测试
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts                  # base './'、dedupe、attachmentLimits + vue + singlefile + moduleGraphGuard（均来自正式包入口）
```

`createSlideCraftApp` 的 `rootComponent` 选项与展示站分支说明：

`app/src/main.ts` 在 `import.meta.env.MODE === 'showcase'` 时并行动态 `import('./showcase/ShowcaseApp.vue')` 与 `import('./showcase/messages')`，先调用 `registerMessages('showcase', showcaseMessages)` 再调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })`；普通模式传 `demoDeck` 或 `blueprintDeck` 给 `createSlideCraftApp({ deck })`。`ShowcaseApp.vue` 是组装外壳，蓝图预览等页面路径通过 `DeckSlide` 提供 `useSlideI18n` 上下文。因此 `@slidecraft/core` 内部不包含展示站依赖，独立课件离线包也不会打入展示站代码。

## 多语言与页面开发约定

- 框架界面字典 `app.*` 位于 `packages/core/src/i18n/index.ts`（三语言并回退到 `zh-CN`）；展示站字典 `showcase` 位于 `app/src/showcase/messages.ts`，由展示站入口在挂载前注册。
- 课件文案写在各页 `slides/<id>/index.ts` 的 `content` 和课件 `messages.ts` 中；页面组件从 `@slidecraft/core` 导入组件与 `useSlideI18n()`（返回 `{ t, tm }`，路径相对本页 `content`，按当前语言 → `defaultLocale` 回退），并用 `DeckSlide` 渲染 `deck.slides[i]` 以获得页面上下文。`Slide` 只是视觉排版容器，不代替 `DeckSlide` 提供上下文。
- 页面组件、类型、`defineDeck` / `defineSlide` 从 `@slidecraft/core` 公共入口或其公开样式子路径导入；`vue`、`@lucide/vue` 可直接裸导入。禁止 `@slidecraft/core/src/...`、`@slidecraft/core/components/...` 等深路径及浏览器代码导入 `@slidecraft/core/vite`；构建辅助只在 `vite.config.ts` 等 Node 构建配置中使用 `@slidecraft/core/vite` 与 `@slidecraft/qa/module-graph`。
