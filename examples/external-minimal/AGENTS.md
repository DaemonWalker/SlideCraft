# 协作约定（external-minimal 示例课件）

1. 只修改本目录课件代码，不修改 `node_modules/` 或 `packages/core`。
2. 页面组件、类型、`defineSlide` / `defineDeck` / `useSlideI18n` 只从 `@slidecraft/core` 公共入口导入，禁止深路径引用 core 源码。
3. 页面结构为 `slides/<id>/Slide.vue` + `slides/<id>/index.ts`（`defineSlide` 的 `content`），课件顺序在 `src/deck/index.ts` 的 `slides` 数组维护。
4. 本课件 `defaultLocale` 为 `zh-CN`、`locales: ['zh-CN']`；非基础语言字段可省略并回退到基础语言，允许固定英文文案。
5. 数组／对象文案使用 `computed(() => tm<T>(...))` 读取。
6. 按 1920 × 1080 逻辑画布排版，溢出时减内容、调布局或拆页，不缩小全局字号硬塞。
7. 图片静态导入，附件用 `?attachment`，禁止 CDN、远程字体或运行时 fetch 本地文件。
8. 修改后运行 `npm run typecheck` 与 `npm run build`，并用浏览器实际查看页面。
