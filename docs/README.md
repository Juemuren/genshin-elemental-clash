# 文档索引

游玩前阅读 [游戏规则](user/rules.md)，查找角色、技能和卡牌请用 [游戏图鉴](user/archives.md)。操作方式见 [键盘与手柄控制](../apps/web/docs/controls.md) 和 [无障碍说明](../ACCESSIBILITY.md)。首次参与开发请看 [贡献指南](../CONTRIBUTING.md)。

## 开发规范

- [编程规范](standards/coding.md) · [文档规范](standards/documentation.md) · [提交规范](standards/commits.md)
- [代码质量与测试](standards/quality.md) · [持续集成与部署](standards/ci.md)

## 操作指南

- **游戏内容**。[编写模板](DSL/README.md) · [定位内容问题](../packages/content/README.md#定位内容问题) · [生成图鉴和印刷文件](../apps/publication/docs/publication.md#构建与产物)
- **人机策略**。[添加人机](guides/add-bot.md) · [评测策略](../apps/web/README.md#人机评测) · [调整决策模板](../packages/controllers/docs/ai.md#调整决策模板) · [排查降档与回退](../packages/controllers/docs/ai.md#排查降档与回退)
- **对局与联机**。[排查结算问题](../packages/engine/README.md#排查结算问题) · [验证存档与回放](../apps/web/docs/store.md#验证存档与回放) · [验证多人联机](../apps/web/docs/multiplayer.md#验证)
- **界面与消息**。[调整面板布局](../apps/web/docs/panels.md) · [新增消息](../packages/engine/docs/message.md#新增消息) · [检查输入与焦点](../apps/web/docs/controls.md#回归检查)

## 设计与实现

- [架构概览](architecture/README.md) 按模块列出职责、代码入口和详细设计。[技术栈](architecture/techstack.md) 说明各工具的用途。
- [待办与提案索引](../TODO.md#提案) 列出待讨论的方案和未完成的工作。
