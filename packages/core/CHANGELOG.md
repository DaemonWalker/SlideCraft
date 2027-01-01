# Changelog — `@slidecraft/core`

本包与 `@slidecraft/qa` 采用联动版本号与轻量手工维护的 CHANGELOG：每次改变公共契约或 QA 契约的 PR 在对应 PR 内同步更新 `CHANGELOG.md` 与版本号；发布时由维护者单独打 `vX.Y.Z` git tag（打 tag 不属于普通功能 PR 步骤）。

## [0.2.0] - 2027-01-01

### 预构建与分发（PR 5 / W9）

- **从源码导出切换为预构建 `dist` 分发**：浏览器入口 `.` 指向 `./dist/index.js`（类型 `./dist/index.d.ts`），Node 构建辅助 `./vite` 指向 `./dist/vite.js`（类型 `./dist/vite.d.ts`），公开样式子路径 `./styles/global.css`、`./styles/engineering-blueprint.css` 指向 `dist/styles/` 下原样拷贝的 CSS，并新增 `./package.json` 导出。
- 组件 SFC 由 `@vitejs/plugin-vue` 预编译 render 函数；全局样式、工程蓝图主题与全部 scoped 样式由 Vite 汇总为 `dist/style.css`，`dist/index.js` 通过带浏览器环境守卫（`window`/`document`/`matchMedia`）的动态 `import('./style.css')` 自动副作用加载（浏览器与消费方 Vite 构建均加载 CSS，同时保证 Vite SSR external 后 Node 原生 `import` core dist 不触碰 `.css` 扩展名）。`vue` 与 `@lucide/vue` 保持 external，不打进 core 包体。
- `.d.ts` 由 `vue-tsc` 生成后整理到 `dist/`，所有相对 `.ts` 说明符改写为 `.js`，无后缀相对说明符补齐 `.js`；消费方 `tsconfig.json` **不再需要** `allowImportingTsExtensions`（普通 `tsc` 非 `noEmit` 编译也可直接引用 core 类型）。
- 包内 `files` 改为 `dist`、`README.md`、`MIGRATION.md`、`CHANGELOG.md`；`engines.node` 为 `>=22.18`；`peerDependencies` 保持 `vue ^3.5.13`，`@lucide/vue` 作为普通 `dependencies` 安装。`@slidecraft/qa` 对 core 的 peer range 同步为 `^0.2.0`。
- 仓库工程化：根 `.gitattributes` 统一文本 `eol=lf`、二进制标记图片与字体；维护者首次提交时单独执行 `git add --renormalize .`（独立于功能提交）。SemVer 0.x 阶段破坏性契约通过 minor 位（`0.2.0`）承载并单列迁移说明，详见 [`MIGRATION.md`](./MIGRATION.md)。

### 组件与运行时行为（PR 3 / PR 4，W4–W6 中 core 相关部分）

- `App.vue` 外壳新增 `data-deck-id` 属性；普通演示入口 `app/src/main.ts` 对未知非空 `?deck=` 渲染提示页而非静默回退 demo（属仓库组装层行为）。
- `useSlideI18n().tm()` 在当前语言与 `defaultLocale` 均缺失时返回 `undefined` 并在 DEV 输出实例内去重的 `[SlideCraft]` 警告；`content` 对模板 `t()`/`tm()` 路径与类型做静态检查，自定义含 `.` 的 key 报 `message-key-invalid`。
- `CodeDiff` `lines` 支持 `string | DiffLine[]`（空串归一 `[]`、非法类型抛明确 `TypeError`），代码/正文/元信息字号与字重收敛至蓝图 typography profile 兼容范围。
- `CycleDiagram` 超 5 步新增生产可见本地化截断提示（新字典键 `app.cycleDiagram.truncated`）与 DOM 标记；`SequenceDiagram` 采用统一 `sequenceLayout` 几何、最小 `messageGap` 收敛 56、自调用槽位 ≥72，丢弃非法引用消息并输出 `data-sequence-dropped-messages`；`ArchitectureDiagram` 新增 `wrap`（默认 `true`）折行与 `data-node-text-truncated` 标记。
- `Card` / `Callout` 的 `tone` 增加运行时 prop `validator`（TS 类型不变）；多个组件 label/`items` 默认值与 `TypewriterText`/`StepReveal` 状态细节修正（详见 [`MIGRATION.md`](./MIGRATION.md)）。

### 演讲者交互同步与受控组件（PR 6 / W8）

- `PresenterMessage` `state` 扩展可选字段 `steps`（`slideId -> 非负整数步进`）、`activeTabs`（`<slideId>:<tabGroupKey>` -> `activeId`）、`preview`（`{ slideId, src } | null`）与顶层 `previewSeq`（非负整数序号）；`parsePresenterMessage` 校验合法后透传（剥离 `preview` 内部多余键与顶层未知键），任一可选字段类型非法返回 `null`，旧消息解析后新字段保持 `undefined`。
- 新增内部 `src/runtime/slideInteraction.ts` 响应式 store、纯 reducer `reduceAudienceInteractionState` 与 context key（不改变根 barrel 运行时导出键集合）；provider 挂在 `App.vue` 覆盖普通/观众/`PresenterView` 分支，`DeckSlide` 提供每子树独立自动 tab 组序号分配器。`usePresenterSession` 支持内部 `timing` 与测试钩子 `window.__SLIDECRAFT_PRESENTER_TIMING__` 计时覆盖，默认常量保持不变。
- `StepReveal` 明确受控 `activeStep` 跟随与 store 双向（防循环 emit，按 `slideId` 隔离，RM 下仍全展开）；`TabPanel` 新增 `activeId`（支持 `v-model:active-id`）、`tabGroupKey` 与 `'update:activeId'` emit（无效 `activeId` 忽略）；`ImageFigure` 接入 `previewSeq` 预览同步（观众本地 Esc 只关本地，新 `previewSeq` 才重应用，包括 `preview: null` 关闭）。
- 演讲者同步仍保持 presenter → audience 单向权威、hash `#/n` 不变，协议向后兼容旧发送方。多屏自动化仅声明“多屏逻辑与同步仿真通过”，实机 Window Management 权限/跨屏全屏验收见 `docs/deployment.md` 新增的可复制验收记录表（`hardware-verified`）。

### CJK 防孤行样式（PR 6 / W7.3）

- `global.css` 与 `engineering-blueprint.css` 为页标题、卡片标题等标题块加 `text-wrap: balance`，为副标题、段落、卡片正文、列表项、Callout 正文等文本块加 `text-wrap: pretty`；未改 `word-break`，不做全局 `keep-all`。属于视觉微调，迁移注意见 `MIGRATION.md`。
