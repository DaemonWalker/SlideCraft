# 构建与离线交付

## 仓库内课件构建产物

先在**仓库根目录**安装一次依赖：

```bash
npm install        # workspaces 统一生成根 package-lock.json，链接 @slidecraft/core
```

随后在 `app/` 目录（或根目录用 `npm run build`）执行：

```bash
cd app
npm run build:offline
```

`build:offline` 调用 `npm run build`（即 `npm run typecheck && vite build`），流程为：

1. `npm run typecheck`（`vue-tsc --noEmit`）执行 TypeScript 类型检查（同时检查 `../templates/slides`）。
2. Vite 编译 `@slidecraft/core` 源码导出的 `.ts`／`.vue` 与组装入口 `app/src/main.ts` 所选课件（默认 `demoDeck`），内嵌 `global.css` 和 `engineering-blueprint.css`。
3. `vite-plugin-singlefile` 将 CSS、JavaScript 和构建资源（含 SVG 与 Base64 附件）内嵌到单个 HTML。
4. `moduleGraphGuard` 插件在 `generateBundle` 中读取 `this.getModuleIds()` 与 chunk `modules` 做模块图断言，拒绝 QA、Playwright、QA 配置以及任何 `src/showcase/`／`ShowcaseApp.vue` 模块混入普通课件产物。

正式交付前建议先执行内容与类型检查：

```bash
cd app
npm run check
# 或单独检查自定义课件入口（相对路径以 app/ 为基准，也可传绝对路径）：
npm run check:content -- --entry ../decks/my-course/index.ts
```

`check:content` 不启动常驻服务器（内部使用 Vite `createServer` 与 `port: 0`，结束后在 `finally` 中关闭），只检查 `defaultLocale` 必填项、已提供字段的类型、ID／语言／主题／密度配置和模块资源解析，不强制课件三语言齐全。它是 Node 侧脚本，不会进入 `dist/index.html`。

最终交付文件：

```text
app/dist/index.html
```

`app/dist/` 被 `.gitignore` 忽略，应在发布时重新构建，不要手工编辑，也不要复制到根目录覆盖已有的单文件交付物。`build:pages` 也会写入 `app/dist/index.html`（展示站根组件），**交付课件离线版前请最后执行 `npm run build` 或 `npm run build:offline`**。

## 独立外部课件构建（`file:` 依赖）

在 SlideCraft 仓库之外的课件目录同样可用，无需把整个 `app/` 复制过去。完整可运行示例在 `examples/external-minimal/`（它刻意不加入根 `workspaces`，每次都在自身目录真实 `npm install`）：

1. `package.json`：

   ```json
   {
     "name": "my-external-course",
     "private": true,
     "type": "module",
     "dependencies": {
       "@slidecraft/core": "file:../../packages/core",
       "vue": "^3.5.13"
     },
     "devDependencies": {
       "@types/node": "^22.20.5",
       "@vitejs/plugin-vue": "^5.2.1",
       "typescript": "~5.7.2",
       "vite": "^6.0.5",
       "vite-plugin-singlefile": "^2.2.0",
       "vue-tsc": "^3.3.14"
     }
   }
   ```

2. 执行 `npm install`。npm 会把 `node_modules/@slidecraft/core` 链接到本地 `packages/core`；`vue` 作为 peer dependency 在消费方解析。
3. 消费方 `vite.config.ts` 关键配置（缺一不可的是 `plugin-vue`、`dedupe` 和 `base: './'`）：

   ```ts
   import { defineConfig } from 'vite'
   import vue from '@vitejs/plugin-vue'
   import { viteSingleFile } from 'vite-plugin-singlefile'
   import { attachmentLimits } from '@slidecraft/core/vite'

   export default defineConfig({
     base: './',
     plugins: [attachmentLimits(), vue(), viteSingleFile()],
     resolve: { dedupe: ['vue', '@lucide/vue'] },
     build: {
       assetsInlineLimit: 100_000_000,
       cssCodeSplit: false,
       rollupOptions: { output: { inlineDynamicImports: true } },
     },
   })
   ```

4. 因为 `@slidecraft/core` 采用**源码导出**（入口是 `./src/index.ts` 及 `.vue` 源文件），消费方**不需要**在构建 core 包之前先编译它，改 core 源码后重新运行消费方 `vite` 即可；但也因此消费方必须配好 `@vitejs/plugin-vue` 与 Vue `dedupe`。
5. `?attachment` 附件在消费方生效的条件是：Vite 配置了 `attachmentLimits()`（来自 `@slidecraft/core/vite`），且 `src/env.d.ts` 声明了 `*?attachment` 模块。
6. 运行 `npm run typecheck && npm run build`（或示例的 `npm run build`），输出 `dist/index.html` 用 `file://` 直接打开。

> 经验记录（阶段 3 在 Windows + Node 24.21 / npm 11 实测）：外部目录 `npm install` 约 24 秒（53 个包），链接包 `@slidecraft/core` 为符号链接；`npm ls` 中 `vue@3.5.48` 全局去重为单一实例，`vite build`（含 `vue-tsc`）约 10 秒，`dist/index.html` 约 216 kB。无头 Edge 以 `file://` 打开实测挂载、翻页、语言回退正常，无外部请求、无多 Vue 实例警告。若外部项目放在 SlideCraft 目录树之外，仍需保留 `resolve.dedupe: ['vue']` 以兜底符号链接 realpath 带来的重复依赖解析。

## 本地预览

```bash
# 在 app/ 或根目录（根目录用 npm run dev / npm run dev:showcase）
npm run dev
npm run preview -- --port 7100
```

开发服务器默认使用 7100 端口，占用时自动尝试下一个可用端口；应打开终端实际输出的地址。`preview` 用于 HTTP 检查构建结果，但最终离线验收仍应直接双击 `dist/index.html`，以 `file://` 方式打开（不需要 `file://` 下额外服务器）。

## GitHub Pages 组件库

在线地址：[https://daemonwalker.github.io/SlideCraft/](https://daemonwalker.github.io/SlideCraft/)。

展示站源码位于 `app/src/showcase/`（通过 `@slidecraft/core` 公共入口消费组件与 `useI18n`），组件说明字典位于 `packages/core/src/i18n/showcase.ts`。本地运行与构建：

```bash
cd app
npm run dev:showcase -- --port 7100
npm run build:pages
npm run preview -- --port 7100
```

`build:pages` 使用 Vite 的 `showcase` 模式：`app/src/main.ts` 中的 `import.meta.env.MODE === 'showcase'` 分支动态加载 `ShowcaseApp.vue` 并传给 `createSlideCraftApp({ rootComponent: ShowcaseApp })`。core 包内部不 import `ShowcaseApp`，所以普通 `npm run build` 的模块图中没有展示站代码；`build:pages` 的产物仍是 `app/dist/index.html`。

自动部署工作流位于 `.github/workflows/pages.yml`（Node 24），在推送到 `main` 或手动触发时：

1. 检出仓库后缓存依赖路径设为根 `package-lock.json`。
2. 在**仓库根目录**运行 `npm ci`（安装全部 workspaces 依赖并链接 `packages/core`）。
3. 运行 `npm run build:pages --workspace slidecraft-vue`。
4. 上传 `app/dist` 到 GitHub Pages 并部署。

首次配置：

1. 将工作流和源码推送至 GitHub 仓库的 `main` 分支。
2. 打开仓库 **Settings → Pages**，在 **Build and deployment** 下将 **Source** 设为 **GitHub Actions**。
3. 在 **Actions** 中运行 **Deploy component library to GitHub Pages**，等待 `build` 和 `deploy` 成功。
4. 打开 Pages 地址，检查组件导航、Hash 深链接、语言切换和图片预览。

展示站使用 `#/components/<组件 id>` 定位组件，不依赖服务端路由回退。部署到仓库子路径时，现有 `base: './'` 和资源内嵌配置无需修改。

## 分发方式与根目录既有交付物

将 `dist/index.html` 重命名为易于识别的课件名称后单独分发即可。接收方无需安装 Node.js、npm 或启动本地服务器，推荐使用现代 Chrome 或 Edge。

根目录已有的已跟踪 HTML（如 `AI-Coding入门培训-单文件版-20261217.html`）是可直接打开的独立交付文件。重新构建 `app/` 不会自动更新或重命名根目录这些文件；不要未经用户明确要求就覆盖它们，也不要把构建产物放进根目录。

## 离线验收清单

- [ ] `npm run typecheck`（含 core 与 app/templates）和 `check:content` 通过。
- [ ] `npm test` 通过（含包边界、模块图单 Vue 实例、模板渲染测试）。
- [ ] `npm run build:offline` 成功，`app/dist/index.html` 为普通课件产物（非展示站）。
- [ ] 按课件 `locales` / `defaultLocale` 巡检启用的语言（非基础语言缺字段正确回退 `defaultLocale`）。
- [ ] 直接通过 `file://` 打开 HTML，首屏和全部页面正常显示，页数与 Hash 导航正确。
- [ ] 断网后刷新，课件、字体回退、SVG 和图标仍可使用，网络面板无外部 HTTP／HTTPS 请求。
- [ ] 语言菜单点击与键盘切换正常，刷新后语言按浏览器存储能力恢复。
- [ ] 总览、讲师备注、帮助正常；按钮、键盘、`#/页码` 导航正常。
- [ ] 图片放大、关闭和焦点返回正常；附件链接可离线解码下载。
- [ ] 全屏进入、退出以及全屏下的缩放正常，无 `data-overflow` 溢出。
- [ ] 演讲者模式按实际浏览器能力验证（多屏 API、兼容双窗口、弹窗拦截回退等，见下）。
- [ ] 浏览器控制台没有未捕获异常、资源加载错误或 `[SlideCraft]` 溢出警告。

`localStorage` 在部分受限浏览器或本地文件策略下可能不可用。这不会影响当次语言切换，但刷新后语言可能恢复为中文；`http://` 与 `file://` 下保存的语言也可能不同。

## 离线资源规则

- 图片和 SVG 通过 ES Module 从课件目录静态导入（如 `src/deck/assets/`、`slides/<id>/` 就近目录）。
- 不引用 CDN、远程字体、远程脚本或必须联网的图片；不在运行时通过 `fetch()` 读取课件相邻的本地文件。
- 新增大型图片前先压缩，因为资源会内嵌并增大 HTML 文件。
- 页码继续使用 `#/1` 形式，不依赖服务端路由回退。

## 附件体积限制

`AttachmentDownload` 的本地附件必须使用 `?attachment` 导入。`attachmentLimits` 插件（源码在 `packages/core/src/attachment-limits.ts`，经子路径 `@slidecraft/core/vite` 导出）在加载模块时读取原始文件，生成 Data URL 并校验大小。

默认预算：

- 单个附件最大 10MiB（10 × 1024 × 1024 字节）。
- 同一构建中的附件总量最大 30MiB，重复导入只计算一次。
- 达到单文件或总量上限的 80% 时输出警告，超过上限时报错并终止构建。
- 开发预览中，超限错误同时显示在终端和 Vite 错误浮层。

在消费方 `vite.config.ts` 中按原始字节数调整：

```ts
import { attachmentLimits } from '@slidecraft/core/vite'

plugins: [
  attachmentLimits({
    maxFileSize: 10 * 1024 * 1024,
    maxTotalSize: 30 * 1024 * 1024,
    warningThreshold: 0.8,
  }),
  vue(),
  viteSingleFile(),
]
```

Base64 编码会使附件在 HTML 中增大约三分之一。即使使用点击时解码，浏览器打开课件时仍需读取全部内嵌数据，因此调整预算后必须重新检查 HTML 打开速度、内存和离线下载。

## QA 隔离与当前限制

- QA 工具与 Playwright 属于独立的 Node 侧包（方案阶段 4 建立 `@slidecraft/qa`，本阶段 `packages/qa` 尚未创建）。`@slidecraft/core` 不依赖 QA；所有生产构建都由 `moduleGraphGuard` 在模块图层面阻止 QA／Playwright／QA 配置进入产物。
- 构建目标是单文件 HTML，不是 PDF 或 PPTX；浏览器打印或另存为 PDF 不属于已验证的导出流程。
- 固定 1920 × 1080 画布以完整呈现为优先，小屏幕上的文字会随画布整体缩小。
- 自动双屏演讲者模式依赖安全上下文中的 Window Management API 和 `BroadcastChannel`；具体 `file://` 环境是否提供这些能力由浏览器决定。兼容模式仍需要弹窗与 `BroadcastChannel` 并手动布置窗口；浏览器完全不支持所需能力时不显示演讲者入口，普通离线播放不受影响。
