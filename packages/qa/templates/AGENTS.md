# 独立课件 AI 协作规则（复制本文件到课件根目录作为 AGENTS.md）

> 使用前把命令中的相对 `file:` 路径和包名替换为目标课件的实际情况。

1. **修改边界**：默认只修改本课件目录内的源码、内容与文档；**不修改 `node_modules/`**，也不修改 `@slidecraft/core`（SlideCraft core）包源码。若发现框架缺陷，在本目录记录问题并反馈给上游，不在本仓库打补丁。
2. **公共入口导入**：页面组件、类型、`defineSlide` / `defineDeck` / `createSlideCraftApp` / `useSlideI18n` 等一律只从 `@slidecraft/core` 公共入口导入；构建辅助 `attachmentLimits` 只从 `@slidecraft/core/vite` 导入。禁止深层导入 `packages/core/src/...` 或相对路径越界到 SlideCraft 内部源码。
3. **目录与页序**：页面按 `src/deck/slides/<id>/Slide.vue` + 同目录 `index.ts`（`defineSlide({ id, component, content })`）组织；`slide.id` 与 `deck.id` 非空、不含 `.` 且页内唯一；页面顺序只由 `src/deck/index.ts` 的 `slides` 数组决定，不维护第二份重复的 `title/section` 平铺元数据。
4. **多语言策略**：按 `defaultLocale`（默认 `'zh-CN'`，基础回退语言）和 `locales`（本课件启用/巡检语言，必须包含 `defaultLocale`）维护内容；**不要求补齐三种语言**，允许只启用 `zh-CN`，允许不同语言键集合不同、非基础语言缺字段回退到 `defaultLocale`，也允许固定中英文案在不同语言下保持不变。
5. **结构化文案取词**：字符串用 `t('field')`；数组／对象必须用 `computed(() => tm<T>('field'))` 在 `<script setup>` 中读取，确保切换语言后响应式更新。
6. **固定画布**：按 **1920 × 1080** 逻辑画布排版（适配缩放由框架处理）；内容溢出时优先减内容、调布局、拆页或合理使用 `density`，**禁止通过缩小全局字号硬塞内容**。
7. **主题与密度**：主题变量、`theme: 'engineering-blueprint'` 和 `density: 'auto' | 'low' | 'regular' | 'full'` 的用法参考 SlideCraft 文档 `docs/engineering-blueprint.md` 与 `docs/components.md`；工程蓝图样式仅对声明该主题的课件生效，不全局污染其他主题。
8. **静态资源**：图片和附件放在课件目录内部并**静态 import**；附件使用 `?attachment` 后缀导入（配合 Vite 的 `attachmentLimits()` 与 `vite-plugin-singlefile`），**禁止 CDN、远程字体、远程脚本或运行时 `fetch` 本地文件**。
9. **视觉走查**：视觉任务必须实际打开 `check:visual` 生成的 `report.json` 中失败页和代表性页面的截图（PNG 文件）进行查看与判断，不能只凭源码想象效果。
10. **QA 命令与进程纪律**：自动测试直接运行项目 QA scripts（`npm run check`、`npm run check:content`、`npm run check:visual`、`npm run check:offline`、`npm run check:smoke`），支持局部复验参数（如 `-- --slides 1,3 --locales zh-CN`）；**不要手动预启长期 `npm run dev` 去跑 QA**，不要自行寻找或猜测端口，**不要结束外部无关的 Node／Edge 进程**（QA 自动使用 `port: 0` 系统分配端口并在结束/异常/信号中断时自行清理）。只有显式传入 `--base-url` 时才复用外部已启动服务。
11. **变更与 Git 纪律**：只修改当前任务相关的文档、语言内容与页面代码，不机械改动无关课件文案或框架字典；**未经用户明确要求，不执行 `git commit` / `git push`**，不 reset 或清理不属于本任务的改动。

## 推荐自验证顺序

- 纯文案修改：`npm run check`（含 `typecheck`、`check:content`、`build:offline`），并按溢出风险抽查 `check:visual`。
- 布局／样式／组件／动画修改：`npm run check` + `npm run check:visual`。若任务要求“只改样式不改文案和页序”，开工前确认/建立基线快照，收尾跑 `slidecraft-qa verify-snapshot`（`--file` 指定路径）；确属允许的小范围字段改动用 `snapshot.allowChanges` dot-path 精确放行。
- 测量基线：若配置了 `probes` 与 `baselineFile`（建议放在可提交的 `qa-baseline.json` 而非 `.slidecraft-qa/`），`check:visual` 或 `slidecraft-qa probes` 会比较容差；**只有**看过截图确认变化符合预期后才显式 `slidecraft-qa probes --update-baseline`。
- 交付前：`npm run check:offline`（`file://` + `offline: true` 断网检查全部页面与附件下载）。
- 先读终端摘要和 `.slidecraft-qa/report.json`，再看失败页单页截图；整体走查可显式运行 `slidecraft-qa sheets`（默认不随 visual 生成）查看 `.slidecraft-qa/sheets/` 拼图并借助 `sheets.json` 回查单页。局部修复后用 `--slides` / `--locales` 复验，收尾跑完整命令确认退出码为 0。
- 多屏演讲者模式（Window Management 权限、双屏同步、真实副屏弹窗与用户激活限制）仍需有头/实机人工验收，不凭无头 smoke 通过宣称已覆盖。
