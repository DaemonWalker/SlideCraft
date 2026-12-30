# 构建与离线交付

## 构建产物

在 `app/` 目录执行：

```bash
npm install
npm run build:offline
```

当前 `build:offline` 调用 `npm run build`（`npm run typecheck && vite build`），流程为：

1. `npm run typecheck`（`vue-tsc --noEmit`）执行 TypeScript 类型检查。
2. Vite 构建应用（课件 `defineDeck` 的 `messages` 和各页 `content` 随页面模块一起打包）。
3. `vite-plugin-singlefile` 将 CSS、JavaScript 和构建资源内嵌到 HTML。

正式交付前建议先执行内容与基础类型检查：

```bash
npm run check
# 或单独检查自定义课件入口：
npm run check:content -- --entry src/decks/my-course/index.ts
```

`check:content` 不启动常驻服务器（内部使用 Vite `createServer` 与 `port: 0`，结束后自动关闭），只检查 `defaultLocale` 必填项、已提供字段的类型、ID／语言／主题／密度配置和模块资源解析，不强制课件三语言齐全。`check:content` 属于 Node 侧构建前脚本，不会被打进 `dist/index.html`。注意：`build:pages` 也会写入 `app/dist/index.html`（展示站根组件），交付课件离线版前请最后执行 `npm run build` 或 `npm run build:offline`。

最终交付文件：

```text
app/dist/index.html
```

`app/dist/` 被 `.gitignore` 忽略，应在发布时重新构建，不要手工编辑其中的文件。

## 本地预览

开发预览：

```bash
npm run dev
```

开发服务器默认使用 7100 端口，占用时自动尝试下一个可用端口；应打开终端实际输出的地址。

构建目录预览：

```bash
npm run preview -- --port 7100
```

`preview` 用于检查构建结果，但最终离线验收仍应直接双击 `dist/index.html`，以 `file://` 方式打开。

## GitHub Pages 组件库

在线地址：[https://daemonwalker.github.io/SlideCraft/](https://daemonwalker.github.io/SlideCraft/)。

展示站源码位于 `app/src/showcase/`，组件说明和示例文案位于 `app/src/i18n/showcase.ts`。本地运行与构建：

```bash
npm run dev:showcase -- --port 7100
npm run build:pages
npm run preview -- --port 7100
```

`build:pages` 使用 Vite 的 `showcase` 模式，将 `app/src/showcase/ShowcaseApp.vue` 作为根组件，产物仍为 `app/dist/index.html`。普通 `build` 和 `build:offline` 继续使用课件根组件，不受展示站影响。

自动部署工作流位于 `.github/workflows/pages.yml`，在推送到 `main` 或手动触发时执行 `npm ci`、`npm run build:pages` 并发布 `app/dist/`。首次配置：

1. 将工作流和源码推送至 GitHub 仓库的 `main` 分支。
2. 打开仓库 **Settings → Pages**，在 **Build and deployment** 下将 **Source** 设为 **GitHub Actions**。
3. 在 **Actions** 中运行 **Deploy component library to GitHub Pages**，等待 `build` 和 `deploy` 成功。
4. 打开 Pages 地址，检查组件导航、Hash 深链接、语言切换和图片预览。

展示站使用 `#/components/<组件 id>` 定位组件，不依赖服务端路由回退。部署到仓库子路径时，现有 `base: './'` 和资源内嵌配置无需修改。

## 分发方式

将 `dist/index.html` 重命名为易于识别的课件名称后单独分发即可。接收方无需安装 Node.js、npm 或启动本地服务器，推荐使用现代 Chrome 或 Edge。

根目录已有 `MuleSoft业务开发培训-单文件离线版.html`，可作为直接打开的独立课件文件。重新构建 `app/` 不会自动更新或重命名根目录这份文件；如需替换它，应明确确认后再复制和命名。

## 离线验收清单

- [ ] `npm run check`（或自定义课件的 `typecheck` + `check:content -- --entry ...`）通过。
- [ ] `npm run build:offline` 成功，没有类型错误。
- [ ] 若课件配置了自己的 `locales` 或 `defaultLocale`，按课件启用的语言巡检（非基础语言缺字段时正确回退 `defaultLocale`，界面不出现原始路径）。
- [ ] 直接通过 `file://` 打开 HTML，首屏和全部页面正常显示。
- [ ] 断网后刷新，课件、字体回退、SVG 和图标仍可使用。
- [ ] 中文、日文、英文切换正常，刷新后语言按浏览器存储能力恢复。
- [ ] 总览、讲师备注、帮助和语言菜单正常。
- [ ] 按钮、键盘、触屏和 `#/页码` 导航正常。
- [ ] 图片放大、关闭和焦点返回正常。
- [ ] 全屏进入、退出以及全屏下的缩放正常。
- [ ] 在支持 Window Management API 的 Chrome／Edge 环境中，演讲者模式授权、自动跨屏全屏、双屏同步和退出正常。
- [ ] 拒绝权限或自动跨屏全屏失败时，兼容双窗口能打开并同步；观众窗口可手动移到副屏、进入全屏，退出后会话清理正常。
- [ ] 演讲者弹窗被拦截、未检测到副屏和同步超时时均有明确提示，并能回退普通演示；其他浏览器普通演示不受影响。
- [ ] 所有页面没有内容裁切或溢出。
- [ ] 浏览器控制台没有资源加载错误或未捕获异常。

`localStorage` 在部分受限浏览器或本地文件策略下可能不可用。这不会影响当次语言切换，但刷新后语言可能恢复为中文；`http://` 与 `file://` 下保存的语言也可能不同。

## 离线资源规则

为确保单文件可用：

- 图片和 SVG 通过 ES Module 从课件目录或 `src/assets/` 静态导入（可在 `slides/<id>/` 就近存放）。
- 不引用 CDN、远程字体、远程脚本或必须联网的图片。
- 不在运行时通过 `fetch()` 读取课件相邻的本地文件。
- 新增大型图片前先压缩，因为资源会内嵌并增大 HTML 文件。
- 页码继续使用 `#/1` 形式，不依赖服务端路由回退。

## 附件体积限制

`AttachmentDownload` 的本地附件必须使用 `?attachment` 导入。`app/attachment-limits.ts` 在加载模块时读取原始文件，生成 Data URL 并校验大小，不依赖额外的交付目录。

默认预算：

- 单个附件最大 10MiB（10 × 1024 × 1024 字节）。
- 同一构建中的附件总量最大 30MiB，重复导入只计算一次。
- 达到单文件或总量上限的 80% 时输出警告，超过上限时报错并终止构建。
- 开发预览中，超限错误同时显示在终端和 Vite 错误浮层。

可在 `app/vite.config.ts` 中按原始字节数显式调整：

```ts
plugins: [
  attachmentLimits({
    maxFileSize: 10 * 1024 * 1024,
    maxTotalSize: 30 * 1024 * 1024,
    warningThreshold: 0.8,
  }),
  vue(),
  viteSingleFile(),
],
```

Base64 编码会使附件在 HTML 中增大约三分之一。即使使用点击时解码，浏览器打开课件时仍需读取全部内嵌数据，因此调整预算后必须重新检查 HTML 打开速度、内存和离线下载。

## 当前限制

- 构建目标是单文件 HTML，不是 PDF 或 PPTX。
- 浏览器打印或另存为 PDF 不属于项目已验证的导出流程。
- 固定 1920 × 1080 画布以完整呈现为优先，小屏幕上的文字会随画布整体缩小。
- 自动双屏演讲者模式依赖安全上下文中的 Window Management API 和 `BroadcastChannel`；具体 `file://` 环境是否提供这些能力由浏览器决定。兼容模式仍需要弹窗与 `BroadcastChannel`，且只能手动布置窗口；浏览器完全不支持所需能力时不显示演讲者入口，普通离线播放不受影响。
- 单文件体积会随内嵌图片增加，交付前应检查文件大小和打开速度。
