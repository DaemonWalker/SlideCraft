# 文档索引

## 按主题查阅

- [core 包说明（@slidecraft/core）](../packages/core/README.md)：`@slidecraft/core` 包边界、源码导出模式、exports 映射（含 `./vite` 的 `attachmentLimits`）与公共导出清单。
- [core 迁移说明（MIGRATION.md）](../packages/core/MIGRATION.md)：SemVer 兼容性约定、破坏性变更迁移记录位置、标准升级流程与 `0.1.0 → 0.1.1` 升级演练实测记录。
- [QA 包说明（@slidecraft/qa）](../packages/qa/README.md)：`slidecraft-qa` CLI（`content`/`visual`/`smoke`/`offline`/`sheets`/`probes`/`snapshot`/`verify-snapshot`）、`typography`/蓝图 profile、`probes`/`baselineFile`/`snapshot` 配置与报告契约、Edge 启动、进程/端口/信号生命周期与模块图守卫。

- [快速开始](getting-started.md)：安装依赖、启动预览、使用演示功能和演讲者模式。
- [课件制作](authoring.md)：创建页面、复制 `templates/slides/` 公共模板、选择视觉主题、注册课件、管理资源和 `file:` 独立外部课件。
- [工程蓝图主题](engineering-blueprint.md)：可选主题 `engineering-blueprint` 的启用、`density` 密度控制、组件映射与页面骨架。
- [组件参考](components.md)：查询页面、布局与内容组件的接口。
- [多语言](internationalization.md)：`useSlideI18n` 的 `t()`/`tm()`、`defaultLocale` 回退、`locales` 可选语言与框架界面语言的区别。
- [项目架构](architecture.md)：理解 `packages/core` 与 `app`、`decks/*`、`templates` 的依赖边界、组装层、缩放、导航和构建流程。
- [构建与交付](deployment.md)：生成、验收和分发单文件离线版本，以及 GitHub Pages CI、外部 `file:` 构建和模块图隔离。
- [开发规范](development.md)：代码风格、修改流程、验证和文档同步要求。
- [框架与课件分离改造方案](courseware-separation-plan.md)：早期分离方案，仅作历史背景保留（已被上一篇方案整合替代）。
- [SlideCraft AI Coding 开发友好改造方案](ai-coding-friendly-plan.md)：分阶段实施方案（阶段 1～5 已完成：core 抽取、外置课件、独立 `@slidecraft/qa` 与进程模型、阶段 5 的 P1 增强和 `examples/external-blueprint` 外置试用均已落地；多屏演讲者实机项保留人工验收）。

## 推荐阅读路径

### 第一次使用

[快速开始](getting-started.md) → [课件制作](authoring.md) → [构建与交付](deployment.md)

### 修改框架或组件

[项目架构](architecture.md) → [组件参考](components.md) → [开发规范](development.md)

### 修改文案或增加语言

[多语言](internationalization.md) → [课件制作](authoring.md) → [开发规范](development.md)
