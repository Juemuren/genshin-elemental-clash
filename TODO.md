# 待办清单

本文档记录临时 [想法](#想法)，同时也是所有正式 [提案](#提案) 的索引。

临时想法可以是游玩过程中发现的问题，或者突然产生的灵感。临时想法可能在记录后被直接完成，也可能发展成正式提案。

正式提案写入 [docs/proposals](docs/proposals/) 后，将原想法移到提案索引，只保留链接。提案完成后，按 [文档规范](docs/standards/documentation.md#维护与审阅) 整理结论，移除提案及其索引条目。

## 想法

### 重构

- [ ] DSL 接口名称不得混写中文和 ASCII。比如 `距离为1的所有角色` 至少也得改为 `距离为一的所有角色`。建议加个静态检查约束一下。

### 社区

- [ ] 添加 `ACCESSIBILITY.md` 说明无障碍情况
- [ ] 配置 `dependabot.yml`

## 提案

### 玩法与内容

- [ ] [完善故事模式](docs/proposals/完善故事模式.md)
- [ ] [完善角色与手牌](docs/proposals/完善角色与手牌.md)
- [ ] [目标与伤害的结算顺序](docs/proposals/目标与伤害的结算顺序.md)
- [ ] [高级人工智能](docs/proposals/高级人工智能.md)

### 用户体验

- [ ] [对局记录设计](docs/proposals/对局记录设计.md)
- [ ] [纯键盘和纯手柄操作](docs/proposals/纯键盘和纯手柄操作.md)
- [ ] [舞台缩放补偿](docs/proposals/舞台缩放补偿.md)

### 工程与维护

- [ ] [手牌打出与响应机制](docs/proposals/手牌打出与响应机制.md)
- [ ] [DSL 架构与形式化验证](docs/proposals/DSL架构与形式化验证.md)
- [ ] [引擎核心职责拆分](docs/proposals/引擎核心职责拆分.md)
- [ ] [美术资源管理与发布](docs/proposals/美术资源管理与发布.md)
