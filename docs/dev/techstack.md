# 技术栈

## 核心逻辑

- 编程语言 TypeScript
- 结算使用 TypeScript、显式结算栈和 Promise。项目已声明 Effect 依赖，应用层试验范围见[类型化对局状态机与结算架构](../proposals/类型化对局状态机与结算架构.md)。
- 状态管理 Zustand
- 数据与存档校验 Zod
- 国际化 i18next

相关编程要求见 [guides.md](guides.md)。

## 用户界面

- 组件 React
- 样式 Emotion
- 动画 Motion

用户界面的设计要求见 [ui.md](ui.md)。

## 代码质量

- 静态检查和格式化 Biome
- 单元测试 Vitest
- 端到端测试 Playwright

代码质量详细文档见 [quality.md](quality.md)。

## 持续集成

- 包管理 pnpm
- 构建 Vite
- 部署 GitHub

持续集成详细文档见 [ci.md](ci.md)。

## JavaScript / Web API

- 存档格式 JSON
- 本地存储 LocalStorage
- 人工智能异步计算 WebWorker
- 多人联机 WebRTC
