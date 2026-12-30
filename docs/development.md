# 开发规范

## 工作目录与命令

应用命令统一在 `app/` 下执行：

```bash
npm install
npm run dev
npm run dev:showcase -- --port 7101
npm run typecheck
npm run check:content
npm test
npm run check
npm run build
npm run build:pages
```

现有 npm scripts：

| script | 实际命令与作用 |
| --- | --- |
| `dev` / `dev:showcase` | 启动课件开发服务器（默认 7100，占用时顺延）或 `--mode showcase` 展示站 |
| `typecheck` | `vue-tsc --noEmit` |
| `check:content` | `node scripts/check-content.mjs`；默认检查 `src/decks/demo/index.ts`，可用 `--entry <path>`（可重复传入多个）指定课件入口 |
| `test` | `node --test tests/content-check.test.mjs`；运行内容检查与运行时回退自动化测试（基于 Node 内置测试运行器，无需额外框架） |
| `check` | `npm run typecheck`＋对 `src/decks/demo/index.ts` 和 `src/decks/blueprint/index.ts` 执行 `check:content` |
| `build` / `build:offline` | `npm run typecheck && vite build`（`build:offline` 调用 `build`），输出单文件 `dist/index.html` |
| `build:pages` | `npm run typecheck && vite build --mode showcase`，输出展示站 `dist/index.html`（会覆盖同目录构建产物，交付前注意最后执行 `build`） |
| `preview` | `vite preview --host 0.0.0.0` 预览构建目录 |

开发服务器默认使用 7100 端口。`check:content` 和 `npm test` 依赖 Node 原生类型擦除以直接导入 `attachment-limits.ts`，需 Node.js 22.18 及以上（推荐 Node 24）。`check:content` 不依赖长期运行的 dev server：它通过 Vite Node API 在进程内创建临时 server（`127.0.0.1`、系统分配 `port: 0`、关闭 `hmr` 与依赖预扫描发现），用 `server.ssrLoadModule()` 加载 `.vue`、SVG 和 `?attachment` 模块图，并在 `finally` 中 `await server.close()`。当前有基于 `node:test` 的内容检查自动化测试，没有配置 ESLint 或格式化脚本；类型检查、内容检查、自动化测试和浏览器人工/无头演示检查都是必要步骤。修改公共组件时，还需在展示站检查对应示例及三语言排版。

## 代码风格

遵循现有代码风格，不引入另一套约定：

- Vue 单文件组件使用 `<script setup lang="ts">` 和 Composition API。
- TypeScript 开启严格模式；为 Props、课件结构和字典数组提供明确类型。
- 使用 2 空格缩进、单引号，不添加行尾分号。
- 布局和内容组件优先从 `components/index.ts` 导入。
- 页面独有样式放在对应 SFC 的 `<style scoped>` 中。
- `defineDeck` / `defineSlide` 从 `src/core/define.ts`（公共汇总入口 `src/index.ts` 亦已导出）导入，`useSlideI18n` 从 `src/runtime/useSlideI18n.ts` 导入；后续抽取 `@slidecraft/core` 后改为包公共入口导入。
- 跨组件颜色、字体、圆角和阴影复用 `styles/global.css` 中的主题变量。
- 图标使用现有 `@lucide/vue`，不要新增远程图标或字体依赖。

## 课件与固定画布

- 所有页面按 1920 × 1080 逻辑尺寸设计。
- 不要让窗口尺寸改变页面内部排版；适配由 `SlideViewport` 统一处理。
- 优先组合现有 `Slide`、布局和内容组件；特殊设计可使用页面局部 HTML、CSS 或 SVG。
- 内容过多时优先删减或拆页，不要通过破坏固定画布规则解决溢出。
- `deck.id` 与每个 `slide.id` 必须非空、不含 `.`，且 `slide.id` 在课件内唯一；页面定义通过 `defineSlide({ id, component, content })` 与页面组件放在同一目录 `slides/<id>/`。
- 页面元数据只存于各语言 `content`（`title`、`section` 基础语言必填，`duration`、`notes` 可选），不要在 `index.ts` 的 `slides` 中重复维护一份硬编码标题。`App.vue`、`PresenterView.vue` 已移除临时参数 `messageRoot`，统一从当前 `deck` 注册后的 `decks.<deck.id>` 读取。
- 普通演示、演讲者当前页／下一页、观众视图渲染页面都必须经过 `DeckSlide`（核心视图已内置），页面内部用 `useSlideI18n()` 取词，不要绕过包装器直接用 `useI18n().t` 拼接课件路径。

## 多语言与可访问性

- 框架界面文案（`app.*`）维护中、日、英三种语言并回退到 `zh-CN`；具体课件不强制三语言齐全，由 `defaultLocale`（默认 `zh-CN`）和可选 `locales` 声明。
- 课件页面字符串使用 `useSlideI18n()` 的 `t()`，数组和对象使用 `computed(() => tm<T>(...))`（路径相对本页 `content`）；回退顺序为当前语言 → 课件 `defaultLocale`。
- 允许课件只提供 `zh-CN`、部分字段英文或固定英文文案；内容检查只校验 `defaultLocale` 必填项和已提供字段的结构类型，不强制各语言键集合一致。
- 新增交互控件时提供可访问名称、键盘操作和可见焦点样式。
- 新增弹层时优先复用原生 `dialog` 行为，避免与页面翻页快捷键冲突。
- 动效应尊重现有 `prefers-reduced-motion` 设置。

## 资源与离线约束

- 图片放入 `src/assets/` 并通过 ES Module 导入。
- 可下载附件放入 `src/assets/attachments/`，使用 `?attachment` 导入；不要绕过构建校验手工拼接附件 Data URL。
- 不使用 CDN、远程脚本、远程字体或运行时 `fetch()` 本地文件。
- 优先使用 SVG、WebP 或压缩后的 PNG，避免无必要地增大单文件 HTML。
- 不直接手工编辑 `dist/index.html`；交付文件必须由源码重新构建。
- `node_modules/`、`dist/`、日志和验证临时目录已被忽略，不应作为源码交付。

## 常见修改入口

| 任务 | 主要文件 | 还需检查 |
| --- | --- | --- |
| 修改页面结构 | `src/decks/<deck>/slides/<id>/Slide.vue` | 各启用语言排版、溢出、`useSlideI18n` 字段名 |
| 修改页面文案／备注 | `src/decks/<deck>/slides/<id>/index.ts`（`content`） | 基础语言 `title`/`section` 必填、`defaultLocale` 回退、备注与总览 |
| 新增或排序页面 | 新建 `slides/<id>/` ＋ `src/decks/<deck>/index.ts` 的 `slides` 数组 | `id` 唯一且不含点、`check:content`、Hash、总览 |
| 修改课件标题等元信息 | `src/decks/<deck>/messages.ts` | `defaultLocale` 的 `title` 必填、浏览器标题与弹层 kicker |
| 更换当前课件 | `src/main.ts`（组装层） | 传给 `createSlideCraftApp({ deck })` 的课件对象；`App.vue` 不导入课件、无 `messageRoot` |
| 修改框架界面文案 | `src/i18n/index.ts`（`app` 字典） | 中、日、英三份框架字典同步 |
| 为框架新增界面语言 | `src/i18n/index.ts`、`src/core/types.ts`、`src/i18n/showcase.ts` | `LanguagePicker.vue` 的 `labels`、语言排版、文档 |
| 修改内容检查规则 | `scripts/content-check.mjs`、`scripts/check-content.mjs` | `tests/content-check.test.mjs` 正反用例与非零退出码 |
| 修改公共组件 | `src/components/` | 全部调用方、组件导出、组件参考 |
| 修改默认主题 | `src/styles/global.css` | 深浅色页面、三语言、所有组件与可选主题隔离 |
| 修改可选主题 | `src/styles/themes/`、`src/core/Slide.vue` | 仅作用于对应 `data-theme` 画布，未启用主题外观不变；密度测量保持幂等 |
| 修改构建方式 | `vite.config.ts`、`package.json` | 离线打开、资源内嵌、交付文档 |

## 修改后的最低验证

1. 在 `app/` 执行 `npm run check`（`typecheck`＋demo/blueprint 的 `check:content`）和 `npm run build`；涉及检查逻辑或回退逻辑时同时执行 `npm test`。
2. 检查浏览器控制台，无新增错误和 `[SlideCraft]` 溢出警告。
3. 逐一查看受影响页面，并切换中文、日文、英文。
4. 验证上一页、下一页、首页、末页、总览跳转和 `#/页码`。
5. 验证讲师备注、帮助、图片预览和语言菜单的键盘交互。
6. 验证进入和退出全屏，以及小窗口下的等比缩放。
7. 涉及交付改动时，直接以 `file://` 打开 `dist/index.html`，断网复验。
8. 更新受影响的 README、`docs/` 和 `AGENTS.md` 导航。

根目录现有的 `MuleSoft业务开发培训-单文件离线版.html` 是独立交付文件；除非任务明确要求，不要用新构建结果覆盖它。
