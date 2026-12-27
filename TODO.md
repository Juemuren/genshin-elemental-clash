# 待办清单

本文档记录临时 [想法](#想法)，同时也是所有正式 [提案](#提案) 的索引。

临时想法可以是游玩过程中发现的问题，或者突然产生的灵感。临时想法可能在记录后被直接完成，也可能发展成正式提案。

正式提案写入 [docs/proposals](docs/proposals/) 后，将原想法移到提案索引，只保留链接。提案完成后，按 [文档规范](docs/standards/documentation.md#维护与审阅) 整理结论，移除提案及其索引条目。

## 想法

### 社区

- [ ] 添加 `ACCESSIBILITY.md` 说明无障碍情况
- [ ] 配置 `dependabot.yml`

### 界面和交互

- [ ] 局域网联机里的 confirmLeaveDraft / confirmLeave 也太神秘了，这是要干嘛；而且为什么是一个原生 confirm 框而不是一个符合项目设计风格的面板？
- [ ] 关于页里现在 源码仓库 / 问题反馈 / 使用许可 之间没有任何视觉分界，这一点都不好看！而且这似乎是一个回归问题；`pnpm capture:ui` 可以获取所有面板的截图，建议全部检查一遍

### 测试

- [ ] 我认为 CI 环境里，playwright 的 `reporter` 可以改回那种更详细的模式
- [ ] `pnpm capture:ui` 目前只有包含手柄键位提示和键盘键位提示的 UI，建议把不含键位提示的 UI 也包含进去
- [ ] `.gitignore` 里排除了两个目录 `playwright-report/` 和 `test-results/`，但实际只用了后者；`pnpm capture:ui` 产物目录也怪怪的，被放到了 artifacts 里而不是测试产物目录里，这显然有问题

### 重构

- [ ] packages\data\modes\大厅顺序.ts 感觉移动到 packages\data\modes.ts 里更合适，因为显然 大厅顺序.ts 不是 modes，这样也就不需要特殊排除了

## 提案

### 玩法与内容

- [ ] [完善故事模式](docs/proposals/完善故事模式.md)
- [ ] [完善角色与手牌](docs/proposals/完善角色与手牌.md)
- [ ] [目标与伤害的结算顺序](docs/proposals/目标与伤害的结算顺序.md)
- [ ] [高级人工智能](docs/proposals/高级人工智能.md)

### 工程与维护

- [ ] [模式插件注册机制](docs/proposals/模式插件注册机制.md)
- [ ] [美术资源管理与发布](docs/proposals/美术资源管理与发布.md)
