# AGENTS

## 硬规则（始终生效）

- 页面、模板和展示站从 `@slidecraft/core` 框架运行时/组件/类型/课件 API 公共入口（及其 `package.json` `exports` 声明的公开样式子路径）导入，禁止 `@slidecraft/core/src/...`、`@slidecraft/core/components/...` 等深路径与浏览器代码导入 `@slidecraft/core/vite`；`vue` 与 `@lucide/vue` 为允许直接裸导入的例外，构建辅助用 `@slidecraft/core/vite`。
- `packages/core` 不反向依赖课件、`app/`、Showcase、QA 或 Playwright；QA 只在 Node 侧运行且不进生产 HTML（由 `moduleGraphGuard` 拦截）。
- QA 直接跑项目 `check:*` 脚本：不预启长期 `npm run dev`，不按端口查杀或结束无关 Node／Edge 进程；视觉问题必须实看报告中的截图。快速纯单测用 `npm run test:unit`（无 Edge／外网）；`npm test` 含本机 Edge 与联网干净安装，QA 测试串行且不并行跑两套。
- 蓝图主题和蓝图字阶 profile 都只在显式配置时启用（`theme: 'engineering-blueprint'`；`typography.preset: 'engineering-blueprint'`）。
- `probes` 基线只在显式 `--update-baseline` 时更新；`verify-snapshot` 绝不写快照；`sheets` 默认不随 `check:visual` 生成。
- 改动公共契约后同步受影响的 README、`docs/` 与必要语言字典，并按 `docs/development.md` 的任务验证矩阵执行检查。未经授权不 `git commit`／`git push`，不覆盖独立交付 HTML，也不把 `app/dist/` 复制到根目录。

## 按任务查文档

只读与当前任务相关的章节，不必一次通读。

| 任务 | 文档 |
| --- | --- |
| 快速启动／演示／演讲者模式 | [README](README.md)、[快速开始](docs/getting-started.md) |
| 制作课件、模板、资源与附件 | [课件制作](docs/authoring.md)、[组件索引](docs/components.md)（再按类别开子页） |
| 改 core、公共 API 或架构 | [core README](packages/core/README.md)、[项目架构](docs/architecture.md)；版本升级看 [MIGRATION](packages/core/MIGRATION.md) |
| 改或配置 QA | [QA README](packages/qa/README.md)、[开发规范](docs/development.md) |
| 蓝图主题／多语言 | [工程蓝图](docs/engineering-blueprint.md)、[多语言](docs/internationalization.md) |
| 离线构建、外部 `file:` 与 Pages | [构建与交付](docs/deployment.md) |

目录职责概览见 [README](README.md#目录结构与包边界)；独立外部课件的 AI 规则模板在 `packages/qa/templates/AGENTS.md`。
