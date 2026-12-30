# `@slidecraft/core` 版本升级与迁移说明

本文件记录 `@slidecraft/core` 公共 API 的升级策略与破坏性变更迁移说明，供通过 `file:`、Git 标签或私有 registry 消费框架的独立课件升级时查阅。

## 版本与兼容性约定

- 遵循语义化版本（SemVer）意识管理公共 API：
  - **PATCH（如 0.1.0 → 0.1.1）**：向后兼容的缺陷修复、样式微调、文档与类型内部修正；不应删除或改名已有公共导出、Props、Slots 或 `theme` / `density` 取值。
  - **MINOR（如 0.1.0 → 0.2.0）**：向后兼容的新增组件、可选 Props/Slots 或新导出；新增可选字段默认值不得改变已有课件默认渲染语义。`0.x` 阶段的小版本如确需调整行为，必须在本文件提前列出影响面。
  - **MAJOR（如 1.0.0 → 2.0.0，或 0.x 期间的显著破坏性调整）**：删除/改名公共导出、收紧 Props 类型、改变 `DeckDefinition`/`SlideDefinition` 结构、调整默认主题视觉契约等。
- **不承诺“升级后课件代码完全不用改”**。破坏性变更会优先保留兼容层或给出迁移路径；不能兼容时，在本文件“按版本迁移记录”一节按版本号倒序列出：变更点、受影响 API/组件、报错表现、最小迁移示例与验证要求。
- 框架通过 `@slidecraft/core` 公共入口导出类型，使用 TypeScript 源码导出；升级后 `npm run typecheck` 是发现 Props/类型不兼容的第一道关口，随后必须运行 `check:content`、`build`、`check:visual`、`check:offline` 与 `check:smoke`。

## 标准升级流程（`file:` 本地依赖）

1. 阅读本文件的迁移记录与 `packages/core/README.md` 的 exports/公共导出契约。
2. 若升级来自本地源码路径或版本号变更，在外部课件目录执行 `npm install`（刷新 `package-lock.json` 与 `file:` 链接），确认 `package.json` 中 `"@slidecraft/core"` / `"@slidecraft/qa"` 指向预期位置。
3. 依次运行：
   ```bash
   npm run typecheck
   npm run check:content
   npm run build
   npm run check:visual
   npm run check:smoke
   npm run check:offline
   ```
4. 若视觉或测量基线（`probes`）因上游样式修复发生预期变化，**先打开截图确认新视觉正确**，再显式运行 `npx slidecraft-qa probes --update-baseline` 更新基线；不要在不看图的情况下机械刷新基线。
5. 检查 `git diff`，确认变更只落在 `package.json`、锁文件、按迁移说明调整的课件代码以及确认过的基线/快照文件。

## 按版本迁移记录

### 0.1.0（当前基线）

- 首个按包边界源码导出的 `@slidecraft/core` 版本：提供 `./`（`./src/index.ts`）、`./vite`（`attachmentLimits`）与两个样式子路径导出；不包含破坏性迁移项。
- 多屏演讲者模式、Window Management 权限、跨屏全屏和用户激活顺序相关能力，升级后仍需按人工实机清单在有副屏的环境验收，不能仅靠无头自动化结论放行。

## 升级流程实测演练记录（0.1.0 → 临时 0.1.1 patch）

在阶段 5 对独立工程 `examples/external-blueprint`（不加入根 `workspaces`，`@slidecraft/core: file:../../packages/core`）执行了真实升级与回退闭环：

1. 升级前 `package-lock.json` 中 `../../packages/core` 条目版本与 `node_modules/@slidecraft/core` 解析版本均为 `0.1.0`。
2. 临时把上游 `packages/core/package.json` 版本改为 `0.1.1`（源码无破坏性变更），在外部工程执行 `npm install`（0.69s）：锁文件中 `../../packages/core.version` 与 `node_modules/@slidecraft/core/package.json` 版本均刷新为 `0.1.1`。
3. 在 `0.1.1` 状态下依次实测退出码全部为 0：`npm run typecheck`（4.39s）、`npm run check:content`（3.22s）、`npm run build`（11.43s）、`npm run check:visual`（22.28s，含蓝图 typography profile、probes 基线比较与 reduced-motion pass）、`npm run check:smoke`（8.94s）、`npm run check:offline`（26.22s）与 `npm ls @slidecraft/core`（0.63s）。构建产物 `dist/index.html` 为 277,243 B。
4. 恢复上游 `packages/core/package.json` 与外部 `package.json` 原始字节、再运行一次 `npm install` 同步安装树并核对锁文件恢复为原始字节（根 `package-lock.json` 全程未变）；恢复后锁文件与 `node_modules` 中 core 版本均回到 `0.1.0`，外部工程 `npm ls` 与根 `npm ls --depth=0` 退出码均为 0。

该演练验证了 `file:` 符号链接模式下上游 patch 版本变更 → 锁文件刷新 → 类型/内容/构建/视觉/冒烟/离线回归 → 回退的完整闭环。若未来升级为预构建 `dist` 或 tarball/Git 依赖，流程相同，但上游需先产出对应发布产物。
