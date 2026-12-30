# AGENTS.md

本项目是一个基于 React + TypeScript 的纯前端 Web 卡牌游戏。

## 玩法设计

未经同意，不得自行修改 [游戏规则](docs/user/rules.md) 或 [游戏图鉴](docs/user/archives.md)。

## 开发要求

- [架构设计](docs/architecture/README.md)
- [编程规范](docs/standards/coding.md)
- [用户界面](apps/web/docs/ui.md)
- 编写或审阅文档前，阅读并遵循 [文档规范](docs/standards/documentation.md)。
- 修改代码后，运行 [静态检查和格式化](docs/standards/quality.md#静态检查和格式化)，并按 [测试原则](docs/standards/quality.md#测试原则) 验证改动。优先复用现有验证机制。仅在存在尚未覆盖且值得长期防范的风险时新增验证。
- 拟写提交信息或执行提交前，阅读并遵循 [提交规范](docs/standards/commits.md)。

## 调试与验证

- 先用搜索定位相关实现和测试，按需读取上下文。复用已读且未变化的内容，修改后优先查看差异。
- 跨场景调整交互时，先在一个代表性场景中复现问题并验证改动，再推广到其他场景。
- 调试期间优先运行能验证当前改动的最小测试集。需要全量回归时，等代码稳定后集中运行。测试期间不要修改会触发热更新的文件。用例失败后先单独复现，按修复的影响范围决定复测范围。
- 长任务等待完成通知，避免频繁轮询。日志优先查看结果摘要和失败片段，信息不足时再扩大范围。
- 仅修改 Markdown 时运行 `pnpm check:markdown`，无需运行应用测试。
