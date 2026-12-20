# 技术栈

工具依赖见 [根清单](../../package.json)，运行依赖见 [Web 清单](../../apps/web/package.json) 和 [出版清单](../../apps/publication/package.json)，开发环境见 [本地运行](../../README.md#本地运行)。

- **规则与数据**用 TypeScript 表达，[引擎](../../packages/engine/README.md) 以显式结算栈支持中断和恢复。Zod 校验内容和存档。
- **对局调度**用 Zustand 发布状态，Effect 管理控制器等待、取消及串行任务。异步边界见 [对局管理](README.md#对局边界)。
- **浏览器服务**用 localStorage 保存 [JSON 记录](../../apps/web/docs/store.md)，用 WebRTC 建立 [点对点连接](../../apps/web/docs/multiplayer.md)。
- [**界面**](../../apps/web/docs/ui.md) 用 React 组织组件、Emotion 编写样式、Motion 播放动画、i18next 管理文案。
- [**质量检查**](../standards/quality.md) 用 Biome 和 rumdl 检查源码与文档，Vitest 和 Playwright 分别执行逻辑测试和浏览器测试。Vite 构建的站点通过 [GitHub Actions](../standards/ci.md) 发布。
