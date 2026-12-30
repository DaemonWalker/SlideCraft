# 外部最小课件（external-minimal）

独立于 npm workspaces 的最小消费方示例，演示在 SlideCraft 仓库之外（或独立目录）通过本地 `file:` 依赖安装并构建 `@slidecraft/core`：

```bash
npm install
npm run typecheck
npm run build
```

产物为 `dist/index.html`，可直接用 Chrome／Edge 通过 `file://` 离线打开。

## 关键约束

- 所有框架组件、`defineDeck`、`defineSlide`、`useSlideI18n` 和 `createSlideCraftApp` 一律从 `@slidecraft/core` 导入。
- `@slidecraft/core` 采用**源码导出**（入口为 `.ts` 与 `.vue` 源码），因此消费方 Vite 必须使用 `@vitejs/plugin-vue` 编译，并配置 `resolve.dedupe: ['vue']`（本示例同时 dedupe `@lucide/vue`），保证整个构建只有一个 Vue 运行时实例。
- 构建辅助函数 `attachmentLimits` 通过子路径 `@slidecraft/core/vite` 导入，不要引用 `app/` 内部文件。Node 直接加载 `./vite`（如 `check:content` 脚本）时需 Node.js 22.18+。
- 图片放在课件 `src/deck/assets/` 内用 ES Module 静态导入；下载附件使用 `?attachment` 查询后缀导入并传给 `AttachmentDownload`。
- 本目录故意**不加入根 `package.json` 的 `workspaces`**，以便真实验证独立 `npm install` 的 `file:` 安装方式。
