# 构建与离线交付

## 仓库内课件构建产物

在**仓库根目录**安装依赖并执行构建：

```bash
npm install
npm run build          # app 的 typecheck + vite build，输出单文件 app/dist/index.html
npm run check:offline  # 先普通 build，再以 file:// + offline:true 做断网检查
```

`npm run build` 会：

1. 对 `app`（含 `templates/slides`）执行 `vue-tsc --noEmit`。
2. 编译 `@slidecraft/core` 源码和组装入口 `app/src/main.ts` 所选课件（默认 `demoDeck`，运行时用 `?deck=blueprint` 选蓝图示例），内嵌全局与蓝图 CSS。
3. 通过 `vite-plugin-singlefile` 把 CSS、JS、SVG 与 Base64 附件内嵌进单个 HTML。
4. 通过 `moduleGraphGuard()` 拒绝 QA／Playwright／QA 配置以及普通构建下的 `src/showcase/`、`ShowcaseApp.vue` 模块，并检查 HTML 不含相关特征字符串。

交付前注意：根 `npm run check` 的 typecheck 覆盖 core、`app`（含模板）与 QA；根脚本没有 `build:offline`（它定义在 `app` 和外部示例课件中，根目录直接用 `npm run build` 或 `npm run check:offline`）。

`check:offline` 不启动 Vite/HTTP server，在全新 `offline: true` 上下文中通过 `file://` 打开 `app/dist/index.html`，拦截外部 HTTP/HTTPS 请求，遍历课件的 `locales` × 全部页面检查溢出、图片、`pageerror`、console error，并验证 Hash 深链接和键盘导航。对蓝图示例离线产物复验：

```bash
npx slidecraft-qa offline --html app/dist/index.html --query "?deck=blueprint"
```

`build:pages` 和普通 `build` 都写入 `app/dist/index.html`，因此构建过展示站后，交付离线课件前**最后必须再执行一次 `npm run build`**。仓库已跟踪的 HTML 只有 `app/index.html` 与 `examples/external-minimal/index.html` 入口模板；不要把 `app/dist/` 复制到根目录覆盖用户交付文件。

## 独立外部课件构建与 QA（`file:` 依赖）

独立课件放在自己的目录或仓库，无需复制整个 `app/`。可直接复制和运行的参考工程（均不加入根 workspaces，在自身目录独立 `npm install`）：

- [`examples/external-minimal/`](../examples/external-minimal/)：最小课件，含本地 SVG 与 `?attachment` 附件下载。
- [`examples/external-blueprint/`](../examples/external-blueprint/)：9 页三语言蓝图外置课件，自带已启用的蓝图 `typography`、`probes` 基线与 `snapshot` 配置。

### 1. `package.json` 与 scripts

直接以 [`examples/external-minimal/package.json`](../examples/external-minimal/package.json) 为模板，按需修改包名与 `file:` 相对路径。它包含完整的非递归 scripts：

- `dependencies`：`@slidecraft/core: file:...`、`vue`；`devDependencies` 另含 `@slidecraft/qa: file:...`、Vite、`@vitejs/plugin-vue`、`vite-plugin-singlefile`、`typescript`、`vue-tsc`。
- `check` = `typecheck` + `check:content` + `build:offline`；`build:offline` 调用 `build`；`check:offline` 先 `build:offline` 再跑 `slidecraft-qa offline`。

`@slidecraft/qa` 自带 `playwright-core`（驱动本机 Edge，不下载 Chromium）和 `sharp` 依赖。在外部工程运行 `npm install` 后会自动生成 `node_modules/.bin/slidecraft-qa` shim，不依赖外部 `.qa/node_modules`，也不需要 Python/Pillow。

### 2. `vite.config.ts` 与入口

以 [`examples/external-minimal/vite.config.ts`](../examples/external-minimal/vite.config.ts) 为可直接运行的模板：

- `base: './'`、`@vitejs/plugin-vue()`、`viteSingleFile()`、`attachmentLimits()`（来自 `@slidecraft/core/vite`）和 `moduleGraphGuard()`（来自 `@slidecraft/qa/module-graph`）缺一不可；后者只用在 Node 构建配置中，不进入产物。
- `resolve.dedupe` 在独立外部 `file:` 课件中**只写 `['vue']`**。若强 dedupe `'@lucide/vue'`，当外部课件位于 SlideCraft 目录树之外时，npm 可能把 `@lucide/vue` 放在 core 包旁而不是外部工程根目录，导致 Rollup 从课件根目录解析失败。原理与完整配置说明见 [`packages/core/README.md`](../packages/core/README.md#vite-配置建议)。
- 在 `src/env.d.ts`（或同名声明文件）中包含 `declare module '*?attachment'`。core 是源码导出，消费方 Vite 直接编译 `.ts`/`.vue`，无需预构建 core `dist`。
- 消费方 `tsconfig.json` 建议开启 `"allowImportingTsExtensions": true` 与 `"noEmit": true`（两个外部示例均已开启）。core 中被 Node `.mjs` 单测直接加载的自包含纯 `.ts` 模块链及部分共享纯工具在相对**值** import 上带显式 `.ts` 后缀；若外部工程运行 `tsc`/`vue-tsc` 时未开 `allowImportingTsExtensions`，会在这些 `.ts` 源文件上遇到 TS5097（`skipLibCheck` 不会跳过 `.ts` 源文件）。

### 3. 构建、报告与基线管理

```bash
npm install
npm run check
npm run check:visual
npm run check:smoke
npm run check:offline
```

报告和截图输出在课件目录 `.slidecraft-qa/`（gitignored，不提交也不进产物）：

- `probes` 的 `baselineFile`（默认 `qa-baseline.json`）和长期保真的 `snapshot.file`（如 `qa-snapshot.json`）放在**可提交路径**，不要放 `.slidecraft-qa/`。
- 普通 `visual`/`probes` 和 `verify-snapshot` 只读基线/快照；确认布局变化符合预期并实看截图后，才显式用 `--update-baseline` 或 `snapshot` 更新并审查 diff。详细规则见 [`packages/qa/docs/advanced-checks.md`](../packages/qa/docs/advanced-checks.md)。

## 本地预览与 GitHub Pages

- `npm run dev` / `npm run dev:showcase` 仅用于人工预览（默认 7100，占用顺延），QA 默认使用系统分配端口的临时 server。
- 在线组件库：https://daemonwalker.github.io/SlideCraft/ 。源码在 `app/src/showcase/`，`npm run build:pages` 使用 Vite `showcase` 模式动态挂载 `ShowcaseApp`；普通 `npm run build` 不含展示站代码。
- CI 工作流 `.github/workflows/pages.yml`（`ubuntu-latest`、Node 24）在根目录 `npm ci` 后依次执行三个不依赖本机 Microsoft Edge、无需公网干净安装测试的验证步骤：`npm run typecheck`、`npm run test:unit`、`npm run check:content`，全部通过后再执行原有的 `npm run build:pages --workspace slidecraft-vue`（内部会再跑一次 typecheck，属正常行为），最后上传 `app/dist` 到 Pages。完整 `npm test`（含浏览器 Edge 与 `production-install` 联网安装）不在该 Pages 工作流中运行。首次部署需在 **Settings → Pages** 将 Source 设为 **GitHub Actions**。

## 离线验收清单

自动执行（按任务范围，交付离线 HTML 前至少跑 `check`、`build`、`check:offline`，视觉相关再加 `check:visual` 和 `check:smoke`；CI 门禁为 `typecheck` + `test:unit` + `check:content` + `build:pages`）：

- [ ] `npm run check`（typecheck + `check:content`）与 `npm run test:unit` 通过；改动 core、QA、交互或模块图时 `npm test` 也通过（`npm test` 需本机 Microsoft Edge 与公网 npm registry，QA 测试内部串行，不并行跑两套）。
- [ ] `npm run build` 成功，最后留在 `dist/index.html` 的是普通课件而非展示站。
- [ ] `npm run check:offline` 通过：`file://` + `offline: true` 遍历全部目标页面 × 启用语言，0 溢出、0 图片加载失败、0 `pageerror`、0 console error、0 外部 HTTP/HTTPS 请求，Hash 深链接与键盘导航正常；有附件时下载成功。
- [ ] 涉及布局、样式、资源或交互时，对应 `check:visual` 与 `check:smoke` 通过，失败页和代表页截图已人工查看。

人工／实机补充：

- [ ] 按实际浏览器策略检查 `localStorage` 语言持久化（受限 `file://` 策略下刷新后可能恢复初始语言，当次切换不受影响）。
- [ ] 图片放大后的关闭方式与焦点归还、附件下载文件名与内容在浏览器中抽查，控制台无异常；验证 `Ctrl+F`/`Alt+方向键` 不被快捷键拦截、语言下拉展开时翻页键不穿透。
- [ ] **多屏演讲者实机验收**（准备“扩展”模式副屏并允许弹窗）：
  - [ ] 支持 Window Management API 的 Chrome／Edge 显示“演讲者”入口；授权后直接继续，无需二次点击。
  - [ ] 自动模式下观众窗口位于副屏并全屏，演讲者窗口在原主屏（URL 带 `presenter=1&session=<id>`），显示当前页、下一页、备注和计时。
  - [ ] 拒绝权限或自动跨屏全屏失败时自动进入兼容双窗口；把带“兼容模式”操作条的观众窗口移到副屏点击“全屏”后，操作条隐藏。
  - [ ] 演讲者窗口翻页和切换语言能同步到观众窗口；在观众窗口改地址栏 Hash 或按翻页键不会偏离演讲者页码；切回旧页时该页累计讲述时间继续累加；页面内逐步显现或图片预览等局部状态按设计保持各自独立。
  - [ ] 刷新演讲者弹窗：用同一 `sessionId` 自动重连握手，观众保持观众视图与全屏、不弹启动失败提示。刷新观众主窗口：主窗口回到普通 `normal` 演示，演讲者弹窗在 8s 无观众心跳后指示灯变灰并继续单机。
  - [ ] 点击演讲者窗口“退出”：URL 中 `presenter`/`session` 先被 `replaceState` 清除（保留 `deck` 等参数与 `#/n`），观众收到 `exit` 回到普通演示并退出全屏；即使浏览器拦截弹窗的 `window.close()`，刷新该演讲者窗口也不会复活 presenter 角色。
  - [ ] 在观众窗口全屏按 `Esc` 或点退出按钮：观众发送 `exit` 并清理本端会话与全屏；直接刷新（非关闭清理）不会触发 `beforeunload` 的 `exit` 广播。
  - [ ] 直接用 X 关闭演讲者弹窗：观众在约 1s 轮询检测到 `window.closed` 后自行恢复普通演示并退出全屏；模拟观众超过 9s 无演讲者心跳但弹窗未关闭的场景时，观众仅本端恢复普通演示、不强关残留弹窗。

## 离线资源规则与附件限制

- 图片和 SVG 从课件目录内部静态 ES import；禁止 CDN、远程字体、远程脚本、运行时外部图片 URL 和运行时 `fetch()` 本地文件。
- `?attachment` 由 `attachmentLimits`（`@slidecraft/core/vite`）在构建时校验大小并生成 Base64 Data URL。默认单文件 ≤10MiB、同一构建总量 ≤30MiB、达到 80% 警告，可通过 `attachmentLimits({ maxFileSize, maxTotalSize, warningThreshold })` 调整。Base64 增大约三分之一体积，调大预算后需复查 HTML 打开速度。
