# 构建与离线交付

## 仓库内课件构建产物

先在**仓库根目录**安装一次依赖：

```bash
npm install        # workspaces 统一生成根 package-lock.json，链接 @slidecraft/core 与 @slidecraft/qa
```

随后在 `app/` 目录（或根目录用 `npm run build`）执行：

```bash
npm run build          # = app 的 npm run typecheck && vite build（输出单文件 app/dist/index.html）
# 或根目录一键交付前离线检查：先普通 build，再 QA offline
npm run check:offline
```

`npm run build` 流程：

1. `npm run typecheck`（`vue-tsc --noEmit`）执行 TypeScript 类型检查（同时检查 `../templates/slides`）。
2. Vite 编译 `@slidecraft/core` 源码导出的 `.ts`／`.vue` 与组装入口 `app/src/main.ts` 所选课件（默认 `demoDeck`，`?deck=blueprint` 选择 blueprint），内嵌 `global.css` 和 `engineering-blueprint.css`。
3. `vite-plugin-singlefile` 将 CSS、JavaScript 和构建资源（含 SVG 与 Base64 附件）内嵌到单个 HTML。
4. `moduleGraphGuard()`（来自 `@slidecraft/qa/module-graph`，经 `app/scripts/module-graph-guard.ts` 再导出）在 `generateBundle` 读取 `this.getModuleIds()` 与 chunk `modules` 断言无 QA／Playwright／QA 配置及任何 `src/showcase/`／`ShowcaseApp.vue` 模块，并检查 HTML 不含 QA Bridge／`playwright-core` 等特征字符串。

交付前检查：

```bash
npm run check          # 根 typecheck（core + app + qa）+ check:content（demo + blueprint）
npm test               # 原 app 测试 + @slidecraft/qa 全套正/负向/进程测试
npm run build:pages    # 验证展示站构建通过后，务必重新执行 npm run build 恢复普通课件产物
npm run build
npm run check:offline  # 单文件普通构建 + file:// offline:true 全页×全语言断网检查
```

`npm run check:offline` 先执行 `npm run build`（**不是** `build:pages`），然后运行 `slidecraft-qa offline --html app/dist/index.html`：不启动任何 Vite/HTTP 服务器，全新 `offline: true` 上下文以 `file://` 打开 `app/dist/index.html`，拦截并报告一切外部 HTTP/HTTPS 请求，遍历 `zh-CN`/`ja`/`en` × 全部页面检查溢出、图片、`pageerror`、console error，并验证 Hash 深链接与键盘导航。如需对 `?deck=blueprint` 离线产物做同样检查：

```bash
npx slidecraft-qa offline --html app/dist/index.html --query "?deck=blueprint"
```

最终课件交付文件为 `app/dist/index.html`（`app/dist/` 已 gitignore）。`build:pages` 也写入 `app/dist/index.html`（展示站根组件），**交付课件离线版前最后必须执行一次 `npm run build`**。仓库当前已跟踪 HTML 只有 `app/index.html` 与 `examples/external-minimal/index.html` 入口模板；不要将构建产物复制到根目录覆盖任何用户交付 HTML。

## 独立外部课件构建与 QA（`file:` 依赖）

独立课件放在自己的目录或独立仓库，无需复制整个 `app/`。可直接运行的完整参考有两个（均刻意不加入根 `workspaces`，自身目录独立 `npm install` 并有独立 `package-lock.json`）：

- [`examples/external-minimal/`](../examples/external-minimal/)：最小两页课件（含本地 SVG 与 `?attachment` 附件下载）；自动化测试还会在仓库外干净临时目录复制它、不带 `node_modules` 和 lockfile 重新 `npm install` 验证全套脚本，以及 `sheets` 与 `snapshot`/`verify-snapshot` 外部可运行性。
- [`examples/external-blueprint/`](../examples/external-blueprint/)：将 9 页三语言工程蓝图示例完整复制外置的真实业务形态课件（页面 `content`/`messages`/`theme`/页序与原 `decks/blueprint` 自动化核对一致），默认在 `slidecraft.qa.config.ts` 开启蓝图 `typography` profile、`probes` 测量基线与 `snapshot` 配置；阶段 5 已在本目录真实 `npm install`（`file:../../packages/core` + `file:../../packages/qa`）并实测 `check`、`check:visual`、`check:smoke`、`check:offline`、`build` 全部退出码 0（`dist/index.html` 277,243 B / gzip 90,154 B，模块图守卫与 HTML 特征检查通过），并完成 `0.1.0 → 0.1.1 → 0.1.0` 升级与回退演练（详见其 README 与 `packages/core/MIGRATION.md`）。

### QA 基线文件与走查产物的版本管理建议

- `.slidecraft-qa/` 是 gitignored 工作产物目录：截图、visual 报告、`report.json`、`sheets/` 缩略拼图和 `sheets.json` 都放在这里，**不要提交，也不会进入 `dist/index.html`**（`moduleGraphGuard` 在构建期拦截 QA 模块与 QA 特征字符串）。
- 若课件启用了 `probes` 测量基线，把 `baselineFile` 指向项目内**可提交**路径（默认 `qa-baseline.json`），不要放进 `.slidecraft-qa/`。基线随仓库版本管理后，普通 `visual`/`probes` 只读比较（绝不改写基线）；只有确认布局变化符合预期、看过截图后，才显式 `--update-baseline` 并审查基线 diff。
- 若使用 `snapshot`/`verify-snapshot` 做长期样式保真基线，`snapshot.file`（如 `qa-snapshot.json`）同样放在可提交路径；`verify-snapshot` 绝不写快照文件。
- `@slidecraft/qa` 的图像处理依赖 `sharp` 声明在 QA 包自身 `dependencies`（`playwright-core` 同理）；外部 `file:` 安装 QA 后无需额外安装图像库或 Python/Pillow。`sheets` 默认不被 `check:visual` 调用。

### 1. `package.json` 与统一 scripts

```json
{
  "name": "my-external-course",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "typecheck": "vue-tsc --noEmit",
    "check:content": "slidecraft-qa content",
    "check": "npm run typecheck && npm run check:content && npm run build:offline",
    "check:visual": "slidecraft-qa visual",
    "check:offline": "npm run build:offline && slidecraft-qa offline",
    "check:smoke": "slidecraft-qa smoke",
    "build:offline": "npm run build",
    "build": "npm run typecheck && vite build"
  },
  "dependencies": {
    "@slidecraft/core": "file:../../packages/core",
    "vue": "^3.5.13"
  },
  "devDependencies": {
    "@slidecraft/qa": "file:../../packages/qa",
    "@types/node": "^22.20.5",
    "@vitejs/plugin-vue": "^5.2.1",
    "typescript": "~5.7.2",
    "vite": "^6.0.5",
    "vite-plugin-singlefile": "^2.2.0",
    "vue-tsc": "^3.3.14"
  }
}
```

- 按实际路径调整 `file:...`；`scripts` 中 `build:offline` 调用 `build`、`check:offline` 调用 `build:offline` 后跑 `slidecraft-qa offline`，无循环递归。
- `@slidecraft/qa` 在自身 `dependencies` 声明 `playwright-core`（不下载 Chromium，使用本机 Edge），`file:` 安装 `@slidecraft/qa` 后 `npm install` 自动在课件 `node_modules/.bin` 生成 `slidecraft-qa` shim（Windows `.cmd`/`.ps1` 已实测）。QA 不依赖工作区外 `.qa/node_modules`，不使用绝对路径 `createRequire`。

### 2. 消费方 `vite.config.ts`（`file:` 外部目录的关键点）

```ts
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { attachmentLimits } from '@slidecraft/core/vite'
import { moduleGraphGuard } from '@slidecraft/qa/module-graph'

export default defineConfig({
  base: './',
  plugins: [attachmentLimits(), vue(), viteSingleFile(), moduleGraphGuard()],
  resolve: {
    // 只 dedupe 'vue'！不要强 dedupe '@lucide/vue'（见下）
    dedupe: ['vue'],
  },
  build: {
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
```

要点：

- `@vitejs/plugin-vue`、`dedupe: ['vue']`、`base: './'`、`vite-plugin-singlefile` 和 `attachmentLimits()` 缺一不可；`src/env.d.ts` 声明 `*?attachment` 模块。
- **`dedupe` 只写 `['vue']`**：在 npm 对 `file:` 符号链接包的解析模型下，当外部课件位于 SlideCraft 目录树之外时，`@lucide/vue` 可能被 npm 解析/提升在 core 包旁而非课件 `node_modules` 根目录；若写 `dedupe: ['@lucide/vue']`，Vite/Rollup 强制从课件 `root` 查找 `@lucide/vue` 会导致构建报 `Rollup failed to resolve import "@lucide/vue"`。而只 dedupe `vue` 时，`@lucide/vue` 从其真实 importer 位置正常解析，它内部 import 的 `'vue'` 仍被重定向到课件唯一 Vue 实例。本阶段已在仓库外干净临时目录实测验证（`npm ls` 单 Vue 实例、全套脚本通过）。
- `moduleGraphGuard()` 只存在于 `vite.config.ts`（Node 构建配置），用于构建期拒绝 QA/Playwright 混入模块图和 HTML；它不会进入 `dist/index.html`。
- 独立课件 `package.json` 不需要把 `@slidecraft/core` 的 `src` 编译一次——core 是源码导出，消费方 Vite 直接编译。`slidecraft-qa` 同样无需预编译步骤（Node 22.18+ 原生类型擦除执行 `.ts` 源码）。

### 3. 独立课件的构建与验收命令

```bash
npm install
npm run check            # typecheck + check:content + build:offline
npm run check:visual     # 内置临时 server（无需 npm run dev）+ Edge 截图与 reduced-motion
npm run check:smoke      # 框架交互冒烟
npm run check:offline    # build:offline 后 file:// + offline:true 检查
```

报告与截图输出在课件目录 `.slidecraft-qa/`（`report.json` 等，已被根 `.gitignore` 忽略），硬失败退出码非零。

> 体积与安装基线（阶段 4 在 Windows + Node v26.15.0 实测）：`examples/external-minimal` 加入稳定属性与 `moduleGraphGuard()` 后 `dist/index.html` 原始 **216,452 B**（216.45 kB）/ gzip **70,189 B**（70.19 kB），对比阶段 3 基线 **215,975 B** / **70,030 B** 仅增加 477 B / 159 B。`app/dist/index.html` 阶段 3 基线原始 **339,691 B** / gzip **106,228 B**，加稳定 DOM 契约属性后原始 **340,175 B** / gzip **106,466 B**（+484 B raw / +238 B gzip），确认无体积跃升。仓库外干净临时目录全新 `npm install`（热缓存、54 包）约 3.6 秒（冷缓存约 40 秒）。

## 本地预览与 GitHub Pages

- `npm run dev` / `npm run preview` 仅用于人工预览，QA 默认不依赖它们。开发服务器默认 7100 端口（占用时顺延），QA 内置临时 server 使用系统分配端口（不会与 7100 冲突）。
- 在线组件库：https://daemonwalker.github.io/SlideCraft/ 。源码在 `app/src/showcase/`，`npm run build:pages` 使用 Vite `showcase` 模式动态挂载 `ShowcaseApp`；普通 `npm run build` 模块图不含展示站代码。展示站侧栏顶部可切换「组件库 / Blueprint 主题」，蓝图视图通过 `SlideViewport` + `DeckSlide` 内嵌 `decks/blueprint` 的 9 页骨架，支持 `#/blueprint/<slideId>` 深链接与中、日、英切换。
- CI 工作流 `.github/workflows/pages.yml` 在根目录 `npm ci` 后运行 `npm run build:pages --workspace slidecraft-vue`（Node 24），上传 `app/dist` 到 Pages。首次部署需在 Settings → Pages 将 Source 设为 GitHub Actions。

## 离线验收清单

自动执行（必须通过）：

- [ ] `npm run check`（typecheck + check:content）与 `npm test` 通过。
- [ ] `npm run build:offline`（或 `build`）成功，`dist/index.html` 为普通课件产物（非展示站）。
- [ ] `npm run check:offline` 通过（`file://` + `offline: true` 遍历全部页面 × 课件 `locales`：0 `data-overflow`、图片 `naturalWidth > 0`、0 `pageerror`、0 console error、0 外部 HTTP/HTTPS 请求、Hash 深链接与键盘导航正常；有附件组件时下载验证通过）。
- [ ] `npm run check:visual` 与 `npm run check:smoke` 通过，生产构建模块图与 HTML 特征检查通过。

人工／实机补充（自动测试不夸大覆盖）：

- [ ] 按实际浏览器策略检查 `localStorage` 语言持久化（受限 `file://` 策略下刷新后可能恢复初始语言，当次切换不受影响）。
- [ ] 双屏演讲者模式、Window Management 权限、指定屏幕全屏、真实副屏同步与实机有头全屏效果按人工实机清单验收（无头测试已验证原生全屏可用时的进出与框架 class 同步，以及权限拒绝时的不误报处理）。
- [ ] 图片放大、附件下载文件名与内容人工抽查，控制台无异常。

## 离线资源规则与附件限制

- 图片和 SVG 从课件目录内部静态 ES import；禁止 CDN、远程字体、远程脚本、运行时外部 `https://` 图片（离线 QA 的 `offline-external-request` 规则会捕获并判非零）和运行时 `fetch()` 本地文件。
- `?attachment` 由 `attachmentLimits`（`@slidecraft/core/vite`，源码 `packages/core/src/attachment-limits.ts`）在构建时校验大小并生成 Base64 Data URL。默认单文件 ≤10MiB、同一构建总量 ≤30MiB、达到 80% 警告，可通过 `attachmentLimits({ maxFileSize, maxTotalSize, warningThreshold })` 调整。Base64 增大约三分之一体积，调大预算后需复查 HTML 打开速度。
