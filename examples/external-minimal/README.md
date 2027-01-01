# 外部最小课件（external-minimal）

独立于 npm workspaces 的最小消费方示例：在 SlideCraft 仓库之外（或独立目录）通过本地 `file:` 依赖安装 `@slidecraft/core` 与 `@slidecraft/qa`，构建单文件离线课件并用官方 QA CLI 完成内容、视觉、交互冒烟和断网验收。

## 快速开始

环境要求 **Node.js 22.18+** 与本机 **Microsoft Edge**（QA 通过 `playwright-core` 驱动，不需要下载 Chromium）。在本目录执行：

```bash
npm install
npm run dev              # 交互预览（仅人工浏览时使用；自动 QA 不需要预启它）
npm run typecheck        # vue-tsc --noEmit
npm run check            # typecheck + check:content + build:offline（无递归调用）
npm run check:content    # 内容结构检查
npm run check:visual     # 1920×1080 画布截图、溢出/异常/图片检查 + reduced-motion pass
npm run check:smoke      # 键盘/Hash、总览/备注/帮助弹层、全屏、小视口、语言选择器、图片预览冒烟
npm run check:offline    # 先 build:offline，再以 file:// + offline:true 断网检查全部页面与附件下载
npm run build:offline    # 普通单文件构建（调用 build：vue-tsc && vite build）
npm run build            # typecheck + vite build
```

产物为 `dist/index.html`，可直接双击或用 Chrome／Edge 通过 `file://` 离线打开。QA 报告与截图输出到 `.slidecraft-qa/`（已加入 `.gitignore`），可用 `-- --out-dir <dir>` 修改。

### QA 参数与局部复验

`slidecraft-qa` 常用参数：

- `content`：`--entry <path>`（可重复）、`--out-dir <dir>`。
- `visual`：`--slides 1,3`（或 `1-3`）、`--locales zh-CN,en`、`--no-reduced-motion`、`--base-url <url>`、`--edge-path <msedge.exe>`、`--headed`、`--out-dir <dir>`。也可对仓库开发入口使用 `--query "?deck=blueprint"`。
- `smoke`：`--base-url <url>`、`--edge-path`、`--headed`、`--query`、`--out-dir`。
- `offline`：`--html <dist/index.html>`、`--slides`、`--locales`、`--out-dir`。`offline` 不启动任何 Vite 或 HTTP 服务。

局部失败后先跑 `npm run check:visual -- --slides 2 --locales zh-CN` 复验，最终修复后跑完整命令确认退出码为 0。也可在本目录新建 `slidecraft.qa.config.ts`（仅由 QA CLI 在 Node 侧通过 Vite 加载，**不要**在 `src/main.ts` 或 `src/deck/index.ts` 中 import）：

```ts
export default {
  locales: ['zh-CN'],
  rules: { 'dom-overflow': 'warning' },
  reducedMotion: { enabled: true, excludeSelectors: [], excludeSlides: [] },
}
```

## 复制模板与查阅 Props / Slots

1. 从 SlideCraft 仓库 `templates/slides/` 复制 `CoverSlide.vue`、`BulletSlide.vue`、`TwoColumnSlide.vue` 等普通 Vue SFC 到 `src/deck/slides/<my-page>/<PageName>Slide.vue`（如 `CoverSlide.vue`，保持 `<PageName>Slide.vue` 命名避免与外壳组件 `Slide` 同名），参考同名 `.ts` 编写同目录 `index.ts`（`defineSlide` + `content`），并把导入路径中的框架入口保持为 `@slidecraft/core`。
2. 组件 Props、Slots 与示例查阅 SlideCraft 仓库 `docs/components.md`、在线组件库（`npm run dev:showcase` / GitHub Pages）以及 `templates/slides/` 对应示例。
3. 更多协作规则见本目录 `AGENTS.md`；新独立课件可直接复制 `packages/qa/templates/AGENTS.md` 为自身 `AGENTS.md`。

## 升级 `@slidecraft/core` 与 `@slidecraft/qa`

1. 修改 `package.json` 中的 `file:` 路径或版本标签并重新执行 `npm install`（更新锁文件）。
2. 依次运行 `npm run typecheck`、`npm run check:content`、`npm run build`。
3. 运行 `npm run check:visual`、`npm run check:smoke` 与 `npm run check:offline`，查看 `.slidecraft-qa/report.json` 与截图。
4. 若遇公共 API 不兼容，按上游迁移说明文件 [`packages/core/MIGRATION.md`](../../packages/core/MIGRATION.md)（迁移记录与 SemVer 约定固定位置）调整导入与 Props（不承诺跨版本零改动），检查 `git diff` 确认改动范围。

## 可选 P1 命令

本工程 scripts 保持阶段 4 的统一契约不变；需要时也可在本目录直接用 `npx slidecraft-qa <子命令>` 调用阶段 5 的 P1 能力：

- `npx slidecraft-qa sheets`：把 `check:visual` 已生成的截图拼成按 locale 分组的缩略六宫格并输出 `.slidecraft-qa/sheets/sheets.json`（不自动随 visual 生成）。
- `npx slidecraft-qa snapshot --file qa-snapshot.json` / `npx slidecraft-qa verify-snapshot --file qa-snapshot.json`：样式任务前后的内容与页序保真对比（`verify-snapshot` 绝不改写快照）。
- `probes` / `typography`：在 `slidecraft.qa.config.ts` 中声明 `probes`/`baselineFile` 或 `typography` 配置启用。完整示例见 [`examples/external-blueprint`](../external-blueprint/)。

## 关键约束

- 所有框架组件、`defineDeck`、`defineSlide`、`useSlideI18n` 和 `createSlideCraftApp` 一律从 `@slidecraft/core` 导入。
- `@slidecraft/core` 自 `0.2.0` 起采用**预构建 `dist` 分发**（入口为编译后的 `dist/index.js` + `dist/index.d.ts`，`./vite` 为 `dist/vite.js`），`@slidecraft/qa` 同样运行预编译 `dist`（bin 指向薄 `.mjs` 包装 → `dist/cli.js`）。消费方 Vite 仍需 `@vitejs/plugin-vue` 编译本课件自己的 `.vue` 文件，但**本工程 `tsconfig.json` 已无需 `allowImportingTsExtensions`**（普通 `tsc` 非 `noEmit` 引用 core 类型也不会遇到 TS5097）。
- `file:` 安装仍是符号链接（realpath 回到上游 `packages/core`/`packages/qa`）：因此保留 `resolve.dedupe: ['vue']`（**只 dedupe `vue`**），保证整个构建只有一个 Vue 运行时实例；不要强 dedupe `'@lucide/vue'`。在上游修改 core 或 QA `src/` 后，先在仓库根跑 `npm run build:packages` 刷新上游 `dist`，再在本目录运行检查或 `npm install`。若改用上游 `npm pack` 产出的 `.tgz` tarball 安装，`node_modules/@slidecraft/*` 为真实目录而非软链，不需要 `allowImportingTsExtensions` 的原理相同（详见 [`docs/deployment.md`](../../docs/deployment.md)）。
- `vite.config.ts` 通过 `@slidecraft/qa/module-graph` 挂载 `moduleGraphGuard()`，在构建期从模块图和 HTML 字符串双重拒绝 QA／Playwright／QA 配置混入产物；该插件只在 Node 构建期运行，不进入 `dist/index.html`。
- `?attachment` 附件需配置 `attachmentLimits()`（`@slidecraft/core/vite`）与 `src/env.d.ts` 中的 `*?attachment` 类型声明。
- 本目录刻意**不加入根 `package.json` 的 `workspaces`**，以便真实验证独立 `npm install` 的 `file:` 安装方式；QA 依赖声明在 `devDependencies`（`"playwright-core"` 由 `@slidecraft/qa` 自身 `dependencies` 声明）。
