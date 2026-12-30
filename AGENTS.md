# AGENTS

本文件仅提供协作导航。开始修改前，按任务阅读对应文档：

- [项目概览与目录](README.md)
- [core 包说明与源码导出契约](packages/core/README.md)
- [开发规范与验证要求](docs/development.md)
- [项目架构与关键机制](docs/architecture.md)
- [新增或修改课件](docs/authoring.md)
- [组件 Props 与 Slots](docs/components.md)
- [可选主题：工程蓝图](docs/engineering-blueprint.md)（选用 `theme: 'engineering-blueprint'` 或制作技术类课件时阅读）
- [多语言维护](docs/internationalization.md)
- [构建与离线交付](docs/deployment.md)

## 包边界速记

- 运行时与公共组件在 `packages/core`（`@slidecraft/core`），示例课件在 `decks/demo`、`decks/blueprint`，展示站在 `app/src/showcase`。
- 课件、模板和展示站代码只从 `@slidecraft/core` 公共入口导入，禁止深引 `packages/core/src/...`。
- `packages/core` 不得反向 import 课件、`app/`、`ShowcaseApp` 或 QA/Playwright。

修改后请完成文档中的验证步骤，并同步更新受影响的文档和必要的语言字典。不要执行 git commit/push（除非用户明确要求），不要覆盖根目录已跟踪的单文件 HTML 交付物。
