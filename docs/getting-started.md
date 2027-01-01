# 快速开始

## 1. 准备环境

需要 **Node.js 22.18+**（推荐 Node.js 24）与 npm。仓库使用根目录 npm workspaces（`app`、`packages/*`、`decks/*`）和唯一的根 `package-lock.json`。

## 2. 安装并启动

从仓库根目录执行：

```bash
npm install
npm run dev
```

开发服务器默认端口为 `7100`（占用时顺延）。默认加载 `decks/demo`，访问 `http://localhost:7100/?deck=blueprint` 可预览内置工程蓝图示例。

常用根目录命令（完整脚本表见[开发规范](development.md#根目录脚本)）：

| 命令 | 用途 |
| --- | --- |
| `npm run dev` / `npm run dev:showcase` | 预览默认课件／组件展示站 |
| `npm run typecheck` | 检查 core、`app`（含 `templates/slides`）和 `@slidecraft/qa` 类型 |
| `npm run check` | 类型检查 + demo 与 blueprint 内容检查 |
| `npm run test:unit` | 快速纯单测（无 Edge、无外网，约 10 秒） |
| `npm test` | 全部测试（含本机 Edge、进程生命周期和联网干净安装测试） |
| `npm run build` | 类型检查并生成普通课件单文件 `app/dist/index.html` |
| `npm run check:offline` | 普通构建后做 `file://` 断网检查 |

如需 `preview` 或 `build:offline`，在 `app/` 目录运行对应脚本（或 `npm run <script> --workspace slidecraft-vue`）。安装依赖仍在根目录执行，不要在 `app/` 单独生成 lockfile。不要同时并行运行两套完整 `npm test`（QA 部分含全局 Edge 进程计数与固定端口测试，内部已串行执行）。

## 3. 使用演示功能

常用操作：方向键 / `PageDown` / `Space` 翻页，`O` 总览，`N` 备注，`F` 全屏，`?` 帮助，`Esc` 关闭弹层，地址栏 `#/1`、`#/2` 直接定位。完整按键表见[根 README](../README.md#演示操作)。

快捷键在 `document` 冒泡阶段监听，忽略带 `Ctrl`／`Meta`／`Alt` 的组合键（不拦截 `Ctrl+F`、`Ctrl+O`、`Alt+方向键`；`Shift+/` 的 `?` 仍可打开帮助），语言下拉菜单展开期间快捷键不穿透。触屏单指水平滑动满足 `|deltaX| > 60` 且 `|deltaX| > |deltaY| * 1.3` 时翻页；多指或 `touchcancel` 会取消本次手势。

点击 `ImageFigure` 图片可放大查看；右上角语言菜单切换界面与课件语言。语言选择保存在 `localStorage['slidecraft-locale']`，受限 `file://` 策略下刷新后可能恢复初始语言，当次切换不受影响。

## 4. 使用演讲者模式

### 准备显示器与浏览器

1. 连接副显示器，并在操作系统中将显示模式设为“扩展”，不要设为“复制”或“镜像”。Windows 可按 `Win + P` 切换。
2. 自动双屏需要使用支持 Window Management API 的 Chrome／Edge，并授予“管理所有显示器上的窗口”权限。浏览器完全不支持该 API 时，不显示“演讲者”入口。
3. 允许当前站点打开弹窗。自动模式和兼容模式都需要打开独立的演讲者窗口，并使用 `BroadcastChannel` 同步。

### 自动双屏模式

1. 在主屏打开课件，点击工具栏“演讲者”。
2. 按浏览器提示授予多屏窗口管理权限，授权成功后框架会直接继续连接，无需再次点击“演讲者”。
3. 当前窗口切换为观众视图并在副屏全屏；主屏打开演讲者窗口，显示当前页、下一页、讲师备注、本地当前时间、总用时和当前页讲述时间。

权限已授予时，后续启动通常不会再次询问。如果浏览器或嵌入式预览容器拒绝权限，框架会自动尝试兼容模式。

### 兼容双窗口模式

权限请求或自动跨屏全屏失败时，不需要再次点击按钮，框架会尝试打开不带跨屏定位的演讲者窗口：

1. 保留新打开的演讲者窗口在主屏。
2. 将显示幻灯片、底部带有“兼容模式”操作条的观众窗口拖到副屏。
3. 点击操作条中的“全屏”。进入全屏后，操作条自动隐藏。

兼容模式只省去 Window Management 权限和自动跨屏布置，仍需要弹窗权限与 `BroadcastChannel`。如果演讲者窗口被拦截，本次初始化会失败并回退到普通演示。

### 控制、同步、刷新与退出

- 会话期间演讲者弹窗 URL 带有 `presenter=1&session=<id>`（同时保留 `?deck=...` 等参数和 `#/页码` Hash）。在演讲者窗口翻页或切换语言，观众窗口以收到的 `state` 消息（页码与语言）为准，同时同步 `steps`（`StepReveal` 步进，按 `slideId` 隔离）、`activeTabs`（`TabPanel` 激活项，键为 `<slideId>:<tabGroupKey>`）和 `preview`（图片预览 `{ slideId, src } | null` 与 `previewSeq`）；观众窗口里的本地翻页快捷键和地址栏 Hash 改动不会改页（`hashchange` 会用 `replaceState` 拉回当前页 Hash），也不反向驱动演讲者。`state` 新字段均为可选、向后兼容旧发送方，hash 格式 `#/n` 不变。
- **步进、页签与预览同步细则**：观众本地点击页签在演讲者未改该项时不会被周期状态覆盖（`steps`/`activeTabs` 按值比较去重下发）；观众本地按 Esc 关闭图片预览只关本端，直到演讲者下一次改变预览（`previewSeq` 递增，含 `preview: null` 关闭）才再次应用。`TabPanel` 也可传受控 `activeId`（支持 `v-model:active-id`）和显式 `tabGroupKey` 便于同页多实例区分；`StepReveal` 支持受控 `activeStep`（`v-model:active-step`），在减少动态效果（`prefers-reduced-motion`）下仍默认全展开。
- 当前页讲述时间按幻灯片 `id` 累计：离开后暂停，返回时从上次时长继续（系统时钟回拨的负差值按 0 计；不足 1 小时显示 `MM:SS`，满 1 小时显示 `HH:MM:SS`）。
- **心跳与指示灯**：演讲者每 1.5s 向观众发心跳，观众每 2s 向演讲者发心跳，双方每 1s 轮询一次存活状态；心跳只刷新对端最近可见时间，不回发消息。初始握手超时仍为 8s（超时走启动失败回滚并提示）。演讲者超过 8s 未收到观众消息只把连接指示灯置灰（`audienceConnected = false`），不关闭自身窗口，可继续单机演讲。
- **刷新演讲者弹窗**：URL 中的 `presenter`/`session` 参数仍在，刷新后自动恢复 presenter 角色，用同一 `sessionId` 重新建 channel、发送 `presenter-ready` 并重新握手同步状态；观众保持观众视图和全屏，不会退回普通演示，也不弹启动失败提示。
- **刷新或关闭观众主窗口**：观众主窗口 URL 本身没有 `presenter` 参数，刷新后回到 `normal` 普通演示。若只是直接刷新或强杀主窗口而未走主动退出，演讲者弹窗可能暂时残留，但会在超过 8s 收不到观众心跳后熄灭连接指示灯并继续单机运行，不会一直无限重连或强关窗口。
- **主动退出**（点演讲者窗口“退出”按钮、收到对端 `exit`、观众主动结束会话）：
  - 点演讲者窗口“退出”会先 `post({ type: 'exit' })`，再用 `history.replaceState` 删除 URL 里的 `presenter`/`session`（保留 `deck` 等其他查询参数与 `#/n` Hash），随后关闭 channel 并调用 `window.close()`。即使浏览器拦截 `window.close()`，因为 URL 参数已清除，刷新也不会再恢复成演讲者窗口。
  - 观众点击兼容模式操作条退出按钮，或在观众窗口全屏时按 `Esc` 退出全屏（由全屏退出回调触发），会结束观众会话：发送 `exit`、关闭演讲者弹窗、退出全屏并把本端恢复为普通演示。演讲者收到 `exit` 后不再回发 `exit`，清除 URL 会话参数并调用 `window.close()`。
- **手动直接关闭窗口或异常失联**：
  - 框架不监听 `beforeunload` 广播 `exit`。直接用窗口 X 关闭演讲者弹窗不会先发 `exit`，观众在 1s 存活轮询中检测到 `presenterWindow.closed === true` 后，在本端清理会话、关闭 channel 并退出全屏回到普通演示。
  - 观众已连接后超过 9s 未收到演讲者消息、且弹窗未被确认关闭（例如窗口卡死或网络／进程异常）时，只在观众本端恢复普通演示、退出全屏并关闭 channel，不发送 `exit`，也不强行关闭可能仍存在的弹窗。
  - 观众角色下页面快捷键整体让位（按 `F` 不会触发框架全屏切换）；在观众端通过浏览器原生方式（如 `Esc`）或界面退出全屏按钮退出全屏都会触发观众退出回调并结束会话。

### 故障排查

| 现象 | 处理方式 |
| --- | --- |
| 提示未检测到副屏 | 确认线缆和系统显示设置正常，将“复制／镜像”改为“扩展”后重试 |
| 自动模式不可用，进入兼容模式 | 可继续手动布置双窗口；如需自动模式，请使用最新版 Chrome／Edge，并检查站点的多屏窗口管理权限 |
| 提示演讲者窗口未能打开 | 允许当前站点的“弹窗和重定向”，然后重新点击“演讲者” |
| 提示双屏同步初始化失败 | 初始化握手有 8s 超时；检查是否在同源、同一浏览器配置文件中打开窗口且未禁用 `BroadcastChannel`，清理残留弹窗后重试。若只是演讲者弹窗中途刷新，通常会自动重连而无需手动关闭 |
| 找不到“演讲者”入口 | 当前浏览器不支持 Window Management API 或 `BroadcastChannel`，请换用支持的 Chrome／Edge；普通演示不受影响 |

## 5. 尝试第一次修改

1. 在 `decks/demo/slides/<id>/` 中选择一个页面目录，结构编辑 `Slide.vue`，文案编辑同目录 `index.ts` 中对应语言的 `content`；不要改 `packages/core/src/i18n/index.ts`。
2. 在仓库根目录运行 `npm run check`（类型检查 + 内容检查），长文本或结构调整再按[任务验证矩阵](development.md#按任务类型选择验证)追加检查。
3. 浏览器中切换已启用语言，确认无缺漏或溢出；非基础语言省略字段会回退到课件 `defaultLocale`。

新建课件、复制公共模板或搭建独立外部工程见[课件制作](authoring.md)。
