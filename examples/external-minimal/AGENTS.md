# 协作约定（external-minimal 独立示例课件）

1. **修改边界**：只修改本目录课件代码与文档，**不修改 `node_modules/`**、不改 SlideCraft core（`@slidecraft/core`）包源码。
2. **公共入口导入**：页面组件、类型、`defineSlide` / `defineDeck` / `createSlideCraftApp` / `useSlideI18n` 只从 `@slidecraft/core` 公共入口导入，构建辅助 `attachmentLimits` 从 `@slidecraft/core/vite` 导入，禁止深路径引用 core 源码。
3. **目录与页序**：页面结构为 `src/deck/slides/<id>/Slide.vue` + `slides/<id>/index.ts`（`defineSlide` 的 `content`），课件顺序只在 `src/deck/index.ts` 的 `slides` 数组维护；`id` 非空、不含 `.`、唯一。
4. **多语言策略**：本课件 `defaultLocale` 为 `'zh-CN'`、`locales: ['zh-CN']`；按 `defaultLocale`、`locales` 维护语言，不要求补齐三种语言，允许固定英文文案，非基础语言缺字段回退到 `defaultLocale`。
5. **取词方式**：字符串用 `t()`；数组／对象文案使用 `computed(() => tm<T>(...))` 读取，保证切换语言响应式更新。
6. **固定画布**：按 1920 × 1080 逻辑画布排版，溢出时减内容、调布局或拆页，**不缩小全局字号硬塞**。
7. **主题与密度**：主题变量、`theme` 和 `density` 用法参考 SlideCraft `docs/engineering-blueprint.md` 与 `docs/components.md`；工程蓝图（`theme: 'engineering-blueprint'`）仅对声明该主题的课件生效。
8. **静态资源**：图片静态导入，附件用 `?attachment` 导入并传给 `AttachmentDownload`；禁止 CDN、远程字体、远程脚本或运行时 `fetch` 本地文件。
9. **视觉走查**：视觉任务必须实际打开 `.slidecraft-qa/` 下报告引用的截图查看效果，不只凭源码想象。
10. **QA 与进程纪律**：自动测试直接运行本目录 QA scripts（`npm run check`、`npm run check:content`、`npm run check:visual`、`npm run check:offline`、`npm run check:smoke`），不手动预启长期 `npm run dev`，不自行找端口或结束外部 Node／Edge 进程；局部复验可用 `npm run check:visual -- --slides 1 --locales zh-CN`。
11. **变更与 Git**：只修改当前任务相关文档和语言内容；未经用户明确要求，不执行 `git commit` / `git push`。
