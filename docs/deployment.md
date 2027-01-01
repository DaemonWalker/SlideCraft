# 构建与离线交付

## 仓库内课件构建产物

在**仓库根目录**安装依赖并执行构建：

```bash
npm install
npm run build:packages # 可选但推荐：显式强制构建 core/qa dist（根 prebuild 也会按内容 hash 自动确保新鲜）
npm run build          # prebuild 确保包 dist 新鲜 + app typecheck + vite build，输出单文件 app/dist/index.html
npm run check:offline  # 先普通 build，再以 file:// + offline:true 做断网检查
```

`npm run build` 会：

1. 先经根 `prebuild` 检查 `@slidecraft/core` 与 `@slidecraft/qa` 的 `dist` 是否与源码 hash 一致（不一致才重建），并对 `app`（含 `templates/slides`）执行 `vue-tsc --noEmit`（类型解析到 core `dist/index.d.ts`）。
2. 由 Vite 把 `@slidecraft/core` 预构建 ESM（`dist/index.js`，样式从 `dist/style.css` 自动引入）和组装入口 `app/src/main.ts` 所选课件（默认 `demoDeck`，运行时用 `?deck=blueprint` 选蓝图示例）打包，内嵌全局、蓝图与组件 scoped CSS。
3. 通过 `vite-plugin-singlefile` 把 CSS、JS、SVG 与 Base64 附件内嵌进单个 HTML（不内联 core 的 external sourcemap）。
4. 通过 `moduleGraphGuard()` 拒绝 QA／Playwright／QA 配置以及普通构建下的 `src/showcase/`、`ShowcaseApp.vue` 模块（按模块路径中的 `@slidecraft/qa`/`playwright` 等识别，对 core dist 同样有效），并检查 HTML 不含相关特征字符串。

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
- 在 `src/env.d.ts`（或同名声明文件）中包含 `declare module '*?attachment'`。core 已是预构建 `dist`（ESM JS + `.d.ts` + CSS），消费方 Vite 只需用 `@vitejs/plugin-vue` 编译课件自己的 `.vue` 文件，不再编译 core 的 `.vue` 源码。
- 消费方 `tsconfig.json` **不再需要** `"allowImportingTsExtensions": true`（两个外部示例已移除该开关，只保留自身 `vue-tsc --noEmit` 用的 `"noEmit": true`）。core `dist` 的 `.d.ts` 内部 `.ts` 说明符已改写为 `.js`，普通 `tsc` 非 `noEmit` 编译引用 core 类型的纯 `.ts` 文件也不会报 TS5097（tarball 集成测试专门覆盖了这一点）。

### 2.1 `file:` 过渡期与 tarball 正式分发的差异（W9 因果说明）

- **`file:` 过渡期（软链 + 已预构建 `dist`）**：npm 对 `file:../../packages/core` / `file:../../packages/qa` 在消费方 `node_modules/@slidecraft/` 下创建的是**符号链接**，模块 realpath 仍回到上游 `packages/core` / `packages/qa`。因为包入口现在指向 `dist/`：
  - 消费方 Vite 加载的是上游已编译好的 `dist/index.js`（仍 import 裸包 `vue` 与 `@lucide/vue`），Node/QA 加载的是 `dist/cli.js` 等纯 JS，**不再要求 Node 擦除 `node_modules` 内的 `.ts`**。上游修改 `src` 后须在上游跑 `npm run build:packages`（或带 `pre*` 钩子的根命令）刷新 `dist`，再在外部工程重装/重启检查。
  - **仍保留 `resolve.dedupe: ['vue']`**：软链 realpath 在上游仓库内，`vue` 可能被解析到上游 `node_modules/vue` 或消费方 `node_modules/vue`，`dedupe: ['vue']` 把两边强制归到消费工程那一份 Vue，避免响应式/provide/inject 双实例。`startQaServer` 与 `createContentCheckServer` 内部 Vite 也配了 `resolve: { dedupe: ['vue'] }`，QA SSR 烟测用原生 `import('vue')` / `import('@vue/server-renderer')` 与 `ssrLoadModule('@slidecraft/core')` 共享同一 Vue 实例。
  - `server.fs.allow`（QA 临时 Vite server）会自动加入消费方 root/cwd、entry 目录、`os.tmpdir()` 和解析到的 `@slidecraft/core` 真实目录（realpath 后的 `packages/core`），因此软链外的 core dist 与内部 CSS/JS chunk 都能正常 serve。
- **tarball / registry 正式分发（真实目录）**：`.tgz` 安装到消费方 `node_modules/@slidecraft/core` 与 `@slidecraft/qa` 是**真实目录而非 symlink**，向上查找依赖必命中消费方自己的 `node_modules`。此时 `vue`（core peer）由消费方直接安装，`@lucide/vue` 作为 core `dependencies` 自动装进消费方树；core dist 里 `@lucide/vue` 是外部 bare import，由 Vite 从 core dist 文件位置向上解析，**不强 dedupe `@lucide/vue`** 的规则依然安全。QA 的 `vite` / `@vitejs/plugin-vue` / `@slidecraft/core/vite` 等 peer 由 `packages/qa/src/resolve-peer.ts` **优先从消费工程 `cwd`** 按包 `exports` 解析 ESM 入口（`module-sync`/`import`/`default` 条件，避开 CJS `index.cjs`），失败回退 QA 自身上下文，仍失败报 `qa-peer-missing`。QA 包体只含编译后 `.js`/`.d.ts`（`files` 为 `dist`、`bin`、`templates`、`docs`、`README.md`、`CHANGELOG.md`），Node 可直接在 `node_modules` 真实目录中执行。消费方仍需显式安装 `vue`、`@lucide/vue`（或依赖 core dependency 自动安装，但直接 import 时须显式声明）、`vite`、`@vitejs/plugin-vue`、`vite-plugin-singlefile`（以及 QA 相关 `@vue/compiler-sfc`、`@vue/server-renderer`、类型工具 `typescript`/`vue-tsc`）。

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
- CI 工作流：
  - `.github/workflows/ci.yml`（`pull_request` 与 `push` 到 `main`，`ubuntu-latest`、Node 24）在 `npm ci` 后运行 `npm run build:packages` → `npm run typecheck` → `npm run test:unit` → `npm run check:content` → `npm run build` → `node scripts/verify-tarball-consumer.mjs --no-browser`（非 Edge tarball 干净安装冒烟：非 symlink、无 `allowImportingTsExtensions` 且非 `noEmit` 的 `vue-tsc`/`tsc`、`content` SSR 烟测、`vite build`、LF 校验）。`ubuntu-latest` 未预装本机 Microsoft Edge，该工作流不跑 Edge `visual`；含 Edge 的完整 tarball 验证（`visual` + `offline`）由本地或带 Edge 环境的 `npm test`（`tarball-install.test.mjs`）执行。
  - `.github/workflows/pages.yml`（`push` 到 `main` 与手动触发，`ubuntu-latest`、Node 24）在根目录 `npm ci` 后依次运行 `npm run build:packages`、`npm run typecheck`、`npm run test:unit`、`npm run check:content`，再执行 `npm run build:pages --workspace slidecraft-vue`（其内部 `pre`/`typecheck` 均经 hash 缓存秒级跳过包重建），最后上传 `app/dist` 到 Pages。Pages job 的 `app/dist` 是该 job 独立构建的展示站产物，不当普通离线课件交付。首次部署需在 **Settings → Pages** 将 Source 设为 **GitHub Actions**。

## 离线验收清单

自动执行（按任务范围，交付离线 HTML 前至少跑 `check`、`build`、`check:offline`，视觉相关再加 `check:visual` 和 `check:smoke`；CI 门禁见上节 `ci.yml` 与 `pages.yml`，均先 `build:packages`）：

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
  - [ ] 演讲者窗口翻页和切换语言能同步到观众窗口；当前页逐步显现步进与多个 `TabPanel` 页签选择同步到观众窗口，且下一页预览的 `StepReveal` 不被当前页步进污染；图片预览打开/关闭同步到观众窗口，观众本地按 Esc 只关本端直到演讲者下一次改变预览（`previewSeq` 变化）。在观众窗口改地址栏 Hash 或按翻页键不会偏离演讲者页码；切回旧页时该页累计讲述时间继续累加。
  - [ ] 刷新演讲者弹窗：用同一 `sessionId` 自动重连握手，观众保持观众视图与全屏、不弹启动失败提示。刷新观众主窗口：主窗口回到普通 `normal` 演示，演讲者弹窗在 8s 无观众心跳后指示灯变灰并继续单机。
  - [ ] 点击演讲者窗口“退出”：URL 中 `presenter`/`session` 先被 `replaceState` 清除（保留 `deck` 等参数与 `#/n`），观众收到 `exit` 回到普通演示并退出全屏；即使浏览器拦截弹窗的 `window.close()`，刷新该演讲者窗口也不会复活 presenter 角色。
  - [ ] 在观众窗口全屏按 `Esc` 或点退出按钮：观众发送 `exit` 并清理本端会话与全屏；直接刷新（非关闭清理）不会触发 `beforeunload` 的 `exit` 广播。
  - [ ] 直接用 X 关闭演讲者弹窗：观众在约 1s 轮询检测到 `window.closed` 后自行恢复普通演示并退出全屏；模拟观众超过 9s 无演讲者心跳但弹窗未关闭的场景时，观众仅本端恢复普通演示、不强关残留弹窗。

### 多屏验收分层口径与实机验收记录表模板

- **自动化分层结论**：Playwright 编排测试（`packages/qa/tests/presenter-sync.test.mjs`）通过 mock `getScreenDetails` 与 `requestFullscreen`、使用真实双窗口 `BroadcastChannel` 验证授权调用顺序、交互同步、权限/全屏失败回退、刷新重连与心跳失联恢复——这类结论**只能表述为“多屏逻辑与同步仿真通过”**。**自动化通过 ≠ 实机 Window Management 权限弹窗、跨屏全屏实际落屏或 OS 扩展模式已验收**，这些仍必须按上面 8 项清单在副屏实机上人工逐项勾选。
- **AI 汇报纪律**：未完整做完下表实机验收时，AI 在总结/交付说明中只能声明“**未做实机多屏验收**”或写 `hardware-verified: no`；只有验收人填完全部 8 项勾选、`hardware-verified: yes` 且记录表已留存时，才可引用该表声明实机验收完成（引用时同时给出表内日期与浏览器版本）。

可直接复制到验收记录 issue／交付报告的模板：

```markdown
## 实机多屏验收记录（Window Management / 跨屏全屏）

- 日期：YYYY-MM-DD
- 浏览器及版本：Microsoft Edge（或 Chrome）版本号：__________
- 屏幕环境：
  - 主屏分辨率 / 缩放（DPR）：____ × ____ / ____%（如 1920×1080 / 125%），排列坐标：____
  - 副屏分辨率 / 缩放（DPR）：____ × ____ / ____%（如 2560×1440 / 100%），排列坐标：____，连接方式：扩展 / 其它：____
- 课件与版本：deck id / 版本或 commit：__________；`npm run build` 普通离线 HTML 或 dev server URL：__________
- 8 项逐项勾选（全部满足才勾 [x]，异常请写备注）：
  - [ ] 1. 支持 Window Management API 的浏览器显示“演讲者”入口，授权后直接继续无需二次点击
  - [ ] 2. 自动模式下观众窗口位于副屏并全屏，演讲者窗口在原主屏（URL 带 presenter=1&session=<id>），显示当前页、下一页、备注和计时
  - [ ] 3. 拒绝权限或自动跨屏全屏失败时自动进入兼容双窗口；手动移到副屏全屏后“兼容模式”操作条隐藏
  - [ ] 4. 翻页、切换语言、当前页步进（StepReveal）与多页签（TabPanel）同步；图片预览开关同步且观众 Esc 只关本地、previewSeq 变更后再同步；下一页预览不被当前页步进污染；观众改 Hash/翻页键不偏离；讲述时间切回继续累加
  - [ ] 5. 刷新演讲者弹窗同 sessionId 自动重连且观众保持 audience/全屏不弹错；刷新观众主窗口回 normal，演讲者弹窗 8s 无心跳后指示灯变灰
  - [ ] 6. 点演讲者“退出”清除 URL presenter/session（保留 deck 与 #/n），观众回普通演示并退出全屏；拦截 window.close() 后刷新不复活 presenter
  - [ ] 7. 观众全屏 Esc 或退出按钮发送 exit 并清理本端会话/全屏；直接刷新不广播 beforeunload exit
  - [ ] 8. 直接 X 关闭演讲者弹窗观众约 1s 内恢复普通演示；模拟观众 >9s 无心跳且弹窗未关时观众仅本端恢复、不强关残留弹窗
- 实机异常与备注：__________
- 验收人：__________
- hardware-verified: yes | no
```

## 离线资源规则与附件限制

- 图片和 SVG 从课件目录内部静态 ES import；禁止 CDN、远程字体、远程脚本、运行时外部图片 URL 和运行时 `fetch()` 本地文件。
- `?attachment` 由 `attachmentLimits`（`@slidecraft/core/vite`）在构建时校验大小并生成 Base64 Data URL。默认单文件 ≤10MiB、同一构建总量 ≤30MiB、达到 80% 警告，可通过 `attachmentLimits({ maxFileSize, maxTotalSize, warningThreshold })` 调整。Base64 增大约三分之一体积，调大预算后需复查 HTML 打开速度。
