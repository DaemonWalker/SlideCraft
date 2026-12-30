# SlideCraft 开发外壳与组件展示站（`app/`）

本目录是 SlideCraft 的**开发组装层**、GitHub Pages 组件展示站和框架自检脚本所在处，不再是框架运行时的源码归属目录。

- 框架运行时、公共组件、主题样式和 i18n 引擎位于 [`../packages/core/`](../packages/core/README.md)，包名为 `@slidecraft/core`（源码导出）。
- 默认示例课件与工程蓝图示例课件位于 [`../decks/demo/`](../decks/demo) 和 [`../decks/blueprint/`](../decks/blueprint)。
- 可复制的公共页面模板位于 [`../templates/slides/`](../templates/slides)。

## 安装与启动

先在**仓库根目录**执行一次 `npm install`（npm workspaces 统一安装并链接 `@slidecraft/core`，生成根 `package-lock.json`），然后可在 `app/` 或根目录执行命令：

```bash
cd app
npm run dev                            # 默认课件开发预览（端口 7100，占用时顺延）
npm run dev -- --port 7200             # 覆盖端口
npm run dev:showcase -- --port 7101    # 展示站开发预览（--mode showcase）
```

开发预览默认挂载 `decks/demo`；打开 `http://localhost:7100/?deck=blueprint` 预览 `decks/blueprint`。

## 检查与构建

```bash
npm run typecheck      # vue-tsc --noEmit（检查 app/src、vite.config.ts、scripts/*.ts 和 ../templates/slides）
npm run typecheck:core # 调用 ../packages/core 的 vue-tsc 类型检查
npm run check:content  # 默认同时检查 ../decks/demo 与 ../decks/blueprint
npm run check:content -- --entry ../decks/my-course/index.ts   # 自定义入口，--entry 可重复
npm test               # node --test tests/*.test.mjs
npm run check          # npm run typecheck + npm run check:content
npm run build          # npm run typecheck && vite build -> dist/index.html（普通课件离线单文件）
npm run build:offline  # 调用 npm run build
npm run build:pages    # npm run typecheck && vite build --mode showcase -> dist/index.html（展示站）
npm run preview        # vite preview
```

根目录提供对应的便捷转发脚本（`npm run build`、`npm run build:pages`、`npm run test`、`npm run check`、`npm run typecheck` 等）。

### 注意：`dist/index.html` 会被两种构建共用

- `npm run build` 输出普通课件根组件产物（默认 `demo`，支持 `?deck=blueprint`）。
- `npm run build:pages` 输出 `ShowcaseApp.vue` 展示站产物。
- 交付离线课件前最后执行一次 `npm run build`（或 `build:offline`），并用 `file://` 打开验证。

### 自动化模块图与包边界保护

- `vite.config.ts` 配置 `resolve.dedupe: ['vue', '@lucide/vue']` 保证单一 Vue 运行时，并通过 `scripts/module-graph-guard.ts` 在 `generateBundle` 检查 `this.getModuleIds()` 与 chunk `modules`：禁止 QA、`@slidecraft/qa`、Playwright、QA 配置进入任何产物；普通课件构建还禁止 `ShowcaseApp.vue` 和 `src/showcase/` 下任何模块。
- `npm test` 额外执行真实 Vite 构建（输出到临时目录并在 `finally` 删除）验证模块图无 showcase/QA 且只有一个 `vue.runtime.esm-bundler.js`，同时静态扫描 `packages/core/src` 无 `decks`、`app`、showcase、QA 反向引用，扫描 `decks/*` 和 `examples/external-minimal/src` 无框架深路径导入，并在 `DeckSlide` 中真实编译渲染 7 个公共模板。

## `app/` 目录结构

```text
app/
├─ src/
│  ├─ main.ts                      # 组装入口：按 MODE 和 ?deck=blueprint 选择根组件/课件
│  ├─ env.d.ts                     # .vue / ?attachment 类型声明（vite/client）
│  └─ showcase/
│     ├─ ShowcaseApp.vue           # 组件目录展示站根组件（导入 @slidecraft/core）
│     ├─ ComponentExample.vue      # 各组件真实画布示例（导入 @slidecraft/core）
│     ├─ catalog.ts                # 组件元数据目录
│     └─ assets/                   # 展示站自用的示意 SVG 与示例附件
├─ scripts/
│  ├─ content-check.mjs            # check:content 可复用核心（Vite createServer + ssrLoadModule）
│  ├─ check-content.mjs            # CLI（--entry 可重复；无参数默认 demo + blueprint）
│  └─ module-graph-guard.ts        # Rollup 模块图守卫与纯策略函数 findForbiddenModules
├─ tests/                          # content-check / package-boundaries / templates 测试
├─ index.html
├─ package.json
├─ tsconfig.json
└─ vite.config.ts                  # base './'、attachmentLimits + vue + singlefile + moduleGraphGuard
```

`createSlideCraftApp` 的 `rootComponent` 选项与展示站分支说明：

`app/src/main.ts` 在 `import.meta.env.MODE === 'showcase'` 时通过动态 `import('./showcase/ShowcaseApp.vue')` 获取展示站根组件，调用 `createSlideCraftApp({ rootComponent: ShowcaseApp })`；普通模式传 `demoDeck` 或 `blueprintDeck` 给 `createSlideCraftApp({ deck })`。因此 `@slidecraft/core` 内部不包含展示站依赖，独立课件离线包也不会打入展示站代码。

## 多语言与页面开发约定

- 框架界面字典 `app.*` 与展示站字典 `showcase` 位于 `packages/core/src/i18n/`；三语言维护并回退到 `zh-CN`。
- 课件文案写在各页 `slides/<id>/index.ts` 的 `content` 和课件 `messages.ts` 中；页面组件只从 `@slidecraft/core` 导入 `Slide`、组件和 `useSlideI18n()`（返回 `{ t, tm }`，路径相对本页 `content`，按当前语言 → `defaultLocale` 回退）。
- 页面组件、类型、`defineDeck` / `defineSlide` 一律 `import { ... } from '@slidecraft/core'`，禁止从 `packages/core/src/...` 或旧 `app/src/core/...` 深路径导入。
