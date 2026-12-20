# 贡献指南

## 报告问题或讨论方案

- 报告缺陷时，写明版本、模式、复现步骤、预期与实际结果。结算问题请标出回合、座位和操作顺序，能稳定复现时附上脱敏后的回放。界面问题请提供浏览器、屏幕尺寸和输入方式。
- 改动玩法时，先对照 [游戏规则](docs/user/rules.md) 区分规则变更和实现偏差。需要讨论多种方案或分批实施时，在 [提案目录](docs/proposals/) 按 [文档规范](docs/standards/documentation.md#维护与审阅) 记录选择和依赖。

## 开始开发

从最新的 `main` 创建工作分支，按 [本地运行](README.md#本地运行) 安装依赖并启动游戏。修改代码前先看 [编程规范](docs/standards/coding.md)，再按任务选择入口。

- **修改规则或引擎**时，从 [引擎入口](packages/engine/README.md#公开入口) 追踪指令，核对 [结算与恢复](packages/engine/docs/resolution.md)。
- **新增角色、卡牌或技能**时，按 [DSL 指南](docs/DSL/README.md#添加游戏内容) 修改模板，再 [生成出版物](apps/publication/docs/publication.md#构建与产物)。
- [**添加人机**](docs/guides/add-bot.md) 时，先实现策略，再注册房间选项并验证。
- **修改界面**时，查看 [界面职责](apps/web/docs/ui.md) 和 [键盘与手柄回归检查](apps/web/docs/controls.md#回归检查)。
- **修改文档**时，遵循 [文档规范](docs/standards/documentation.md)，从 [文档索引](docs/README.md) 检查入口和交叉引用。

## 验证改动

1. 按 [测试原则](docs/standards/quality.md#测试原则) 选择能发现本次风险的验证方式，修复缺陷时确认原复现步骤已通过。
2. 按 [静态检查和格式化](docs/standards/quality.md#静态检查和格式化) 检查改动。仅修改文档时可运行 `pnpm check:markdown`，并实际打开改动过的链接，核对章节和示例。
3. 修改代码时运行 `pnpm check` 和相关测试。需要复现完整检查时，按 [持续集成](docs/standards/ci.md) 中的工作流执行。

## 提交与评审

按 [提交规范](docs/standards/commits.md) 核对暂存区并提交。向 `main` 发起 Pull Request，说明要解决的问题、主要变化、验证结果和未验证的风险。有关联问题或提案时附上链接，界面变化可附前后截图。

若改动影响旧存档、回放或联机兼容性，写明受影响的版本和处理办法。根据检查结果和评审意见更新同一分支，重新验证受影响的流程。
