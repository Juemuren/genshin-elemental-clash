# 待办清单

本文档记录临时 [想法](#想法)，同时也是所有正式 [提案](#提案) 的索引。

临时想法可以是游玩过程中发现的问题，或者突然产生的灵感。临时想法可能在记录后被直接完成，也可能发展成正式提案。

正式提案写入 [docs/proposals](docs/proposals/) 后，将原想法移到提案索引，只保留链接。提案完成后，按 [文档规范](docs/standards/documentation.md#维护与审阅) 整理结论，移除提案及其索引条目。

## 想法

### 人机

- [ ] 允许房间内所有座位都由人机控制，方便玩家观战、比较不同人机的表现。考虑观战视角、播放速度、暂停和接管座位的交互。

### 脚本

- [ ] 改进 scripts\evaluation-options.ts 相关的参数解析和参数帮助信息，可以考虑是否引入 [Commander.js](https://github.com/tj/commander.js) 或者 [Citty](https://github.com/unjs/citty)

### 重构

- [ ] 当前大文件有点多，需要拆分；然后整个项目的目录结构也非常混乱，是时候重构一下了；如有必要可以再拆几个 packages

## 提案

### 玩法与内容

- [ ] [完善故事模式](docs/proposals/完善故事模式.md)
- [ ] [完善角色与手牌](docs/proposals/完善角色与手牌.md)
- [ ] [目标与伤害的结算顺序](docs/proposals/目标与伤害的结算顺序.md)

### 界面和交互

- [ ] [区域跳转与自定义键位](docs/proposals/区域跳转与自定义键位.md)

### 工程与维护

- [ ] [无障碍评估与改进](docs/proposals/无障碍评估与改进.md)
- [ ] [模式插件注册机制](docs/proposals/模式插件注册机制.md)
- [ ] [美术资源管理与发布](docs/proposals/美术资源管理与发布.md)
- [ ] [测试治理](docs/proposals/测试治理.md)
