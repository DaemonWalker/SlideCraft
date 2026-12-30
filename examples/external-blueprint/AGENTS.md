# 协作约定（external-blueprint 独立工程蓝图课件）

本目录是一份独立于根 npm workspaces 的真实业务形态工程蓝图课件（9 页，`zh-CN` / `ja` / `en` 三语言，`theme: 'engineering-blueprint'`），拥有自己的 `package-lock.json` 与 `node_modules`。上游 SlideCraft 框架代码通过 `file:../../packages/core` 引入，QA 工具通过 `file:../../packages/qa` 引入。

1. **修改边界**：默认只修改本课件目录内的源码、内容与文档；**不修改 `node_modules/`**，也不修改 `@slidecraft/core`（SlideCraft core）包源码。若发现框架缺陷，在本目录记录问题并反馈给上游，不在本仓库打补丁。
2. **公共入口导入**：页面组件、类型、`defineSlide` / `defineDeck` / `createSlideCraftApp` / `useSlideI18n` 等一律只从 `@slidecraft/core` 公共入口导入；构建辅助 `attachmentLimits` 只从 `@slidecraft/core/vite` 导入；构建期守卫从 `@slidecraft/qa/module-graph` 导入且只用于 `vite.config.ts`。禁止深层导入 `packages/core/src/...` 或相对路径越界到 SlideCraft 内部源码。
3. **目录与页序**：页面按 `src/deck/slides/<id>/Slide.vue` + 同目录 `index.ts`（`defineSlide({ id, component, content })`）组织；`slide.id` 与 `deck.id` 非空、不含 `.` 且页内唯一；页面顺序只由 `src/deck/index.ts` 的 `slides` 数组决定，不维护第二份重复的 `title/section` 平铺元数据。
4. **多语言策略**：本课件 `defaultLocale: 'zh-CN'`、`locales: ['zh-CN', 'ja', 'en']`。按 `defaultLocale`、`locales` 维护内容；一般原则不要求补齐三种语言，允许固定中英文案在不同语言下保持不变，非基础语言缺字段回退到 `defaultLocale`。本课件作为 blueprint 外置副本时，三语言 `content` 与 `messages` 应与 `decks/blueprint` 保持一致。
5. **结构化文案取词**：字符串用 `t('field')`；数组／对象必须用 `computed(() => tm<T>('field'))` 在 `<script setup>` 中读取，确保切换语言后响应式更新。
6. **固定画布**：按 **1920 × 1080** 逻辑画布排版（适配缩放由框架处理）；内容溢出时优先减内容、调布局、拆页或合理使用 `density`，**禁止通过缩小全局字号硬塞内容**。本课件 `slidecraft.qa.config.ts` 已启用 `typography.preset: 'engineering-blueprint'`（允许字重 400/600/700/800，正文不小于 20px，18px 仅限规范标签/页脚/编号例外）。
7. **主题与密度**：主题变量、`theme: 'engineering-blueprint'` 和 `density: 'auto' | 'low' | 'regular' | 'full'` 的用法参考 SlideCraft 文档 `docs/engineering-blueprint.md` 与 `docs/components.md`；工程蓝图样式仅对声明该主题的课件生效，不全局污染其他主题。
8. **静态资源**：图片和附件放在课件目录内部并**静态 import**；附件使用 `?attachment` 后缀导入（配合 Vite 的 `attachmentLimits()` 与 `vite-plugin-singlefile`），**禁止 CDN、远程字体、远程脚本或运行时 `fetch` 本地文件**。
9. **视觉走查**：视觉任务必须实际打开 `check:visual` 生成的 `report.json` 中失败页和代表性页面的截图（PNG 文件）或 `.slidecraft-qa/sheets/` 缩略拼图进行查看与判断，不能只凭源码想象效果。
10. **QA 命令与进程纪律**：自动测试直接运行项目 QA scripts（`npm run check`、`npm run check:content`、`npm run check:visual`、`npm run check:offline`、`npm run check:smoke`），支持局部复验参数（如 `npm run check:visual -- --slides 1,3 --locales zh-CN`）；**不要手动预启长期 `npm run dev` 去跑 QA**，不要自行寻找或猜测端口，**不要结束外部无关的 Node／Edge 进程**（QA 自动使用系统分配端口并在结束/异常/信号中断时自行清理）。只有显式传入 `--base-url` 时才复用外部已启动服务。
11. **变更与 Git 纪律**：只修改当前任务相关的文档、语言内容与页面代码，不机械改动无关课件文案或框架字典；**未经用户明确要求，不执行 `git commit` / `git push`**，不 reset 或清理不属于本任务的改动。

## 本课件专用的基线与保真命令

- 测量基线：`npm run check:visual` 会自动对 `slidecraft.qa.config.ts` 中 `probes` 与提交的 `qa-baseline.json` 做容差（默认 2px）比较；也可单独运行 `npx slidecraft-qa probes`。**只有**确认布局变更是预期改动时才执行 `npx slidecraft-qa probes --update-baseline` 更新基线并审查基线 diff。
- 内容与页序保真：只改样式的任务开工前先确认 `qa-snapshot.json` 与开工前一致，收尾运行 `npx slidecraft-qa verify-snapshot`；它绝不改写快照文件。确需按新结构重建快照时才运行 `npx slidecraft-qa snapshot`。文案微调白名单通过 `snapshot.allowChanges` 配置。
- 缩略拼图走查：`npx slidecraft-qa sheets` 读取 `.slidecraft-qa/screenshots/visual/` 已有截图在 `.slidecraft-qa/sheets/` 生成按语言分组的六宫格与 `sheets.json`；不要把它放进 `src` 或交付 HTML。
