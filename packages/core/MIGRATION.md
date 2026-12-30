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

1. 阅读本文件的迁移记录与 [`README.md`](README.md) 的 exports/公共导出契约。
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
- 多屏演讲者模式、Window Management 权限、跨屏全屏和用户激活顺序相关能力，升级后仍需在有副屏的环境按[离线验收清单](../../docs/deployment.md#离线验收清单)做实机验收，不能仅靠无头自动化结论放行。

上述流程已在 `examples/external-blueprint` 执行过 `0.1.0 → 临时 0.1.1 → 恢复 0.1.0` 的升级与回退验证，确认锁文件刷新、完整回归和现场恢复可用；逐步骤记录见 [`examples/external-blueprint/README.md`](../../examples/external-blueprint/README.md#标准上游升级流程)。若未来升级为预构建 `dist` 或 tarball/Git 依赖，流程相同，但上游需先产出对应发布产物。
