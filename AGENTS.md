# AGENTS

本文件仅提供协作导航。开始修改前，按任务阅读对应文档：

- [项目概览与目录](README.md)
- [core 包说明与源码导出契约](packages/core/README.md)
- [QA 包说明与 CLI/进程契约](packages/qa/README.md)
- [开发规范与验证要求](docs/development.md)
- [项目架构与关键机制](docs/architecture.md)
- [新增或修改课件](docs/authoring.md)
- [组件 Props 与 Slots](docs/components.md)
- [可选主题：工程蓝图](docs/engineering-blueprint.md)（选用 `theme: 'engineering-blueprint'` 或制作技术类课件时阅读）
- [多语言维护](docs/internationalization.md)
- [构建与离线交付](docs/deployment.md)

## 包边界速记

- 运行时与公共组件在 `packages/core`（`@slidecraft/core`），官方 Node 侧 QA CLI 在 `packages/qa`（`@slidecraft/qa`，bin `slidecraft-qa`），示例课件在 `decks/demo`、`decks/blueprint`，展示站在 `app/src/showcase`。
- 课件、模板和展示站代码只从 `@slidecraft/core` 公共入口导入，禁止深引 `packages/core/src/...`。
- `packages/core` 不得反向 import 课件、`app/`、`ShowcaseApp`、`@slidecraft/qa` 或 Playwright；`@slidecraft/qa` 只在 Node 运行，通过浏览器 URL 操作课件，不进入生产 HTML（构建由 `moduleGraphGuard` 拦截）。
- 课件/仓库 QA 直接运行 `check:content`、`check:visual`、`check:smoke`、`check:offline`（`slidecraft-qa` 子命令），以及按需使用的 `slidecraft-qa sheets`（缩略拼图，默认不随 visual 生成）、`probes`（测量基线，仅 `--update-baseline` 写基线）与 `snapshot`/`verify-snapshot`（样式任务内容/页序保真，`verify-snapshot` 绝不写快照）。不手动预启长期 `npm run dev`、不按端口杀进程。蓝图字阶 profile 只有显式配置 `typography.preset: 'engineering-blueprint'` 才启用，不全局强制。

修改后请完成文档中的验证步骤，并同步更新受影响的文档和必要的语言字典。不要执行 git commit/push（除非用户明确要求），不要覆盖根目录已跟踪的单文件 HTML 交付物。
