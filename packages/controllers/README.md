# 玩家控制器

从 [`@gec/controllers`](index.ts) 导入 `human`、`decideBasic` 或 `decideIdle`。人机策略接收 `DecisionRequest` 并返回操作，策略本身不负责模拟思考时间。

## 架构要求

引擎提供合法操作和当前座位的可见状态，应用层按座位调度控制器。控制器只返回操作，不修改局面、不依赖界面组件，也不能通过交互泄露隐藏信息。新增人机无需让引擎或游戏模式按策略分支。

- [本地玩家](human.ts) 通过界面操作。单机最后一名本地角色阵亡后，玩家按座次接管首名存活的同阵营人机。接管只改变操作归属，胜负仍按原阵营判定。
- [人机策略](docs/ai.md) 根据 [决策请求](types.ts) 返回操作。实现示例和房间注册步骤见 [添加人机](../../docs/guides/add-bot.md)。
- [远程玩家](../../apps/web/docs/multiplayer.md#决策与可见信息) 接收房主投影的局面，提交的操作由房主校验。

## 应用服务与取消

异步控制器可监听 `AbortSignal` 释放资源。[Web 会话](../../apps/web/README.md#会话与任务) 负责暂停、取消和身份检查。即使控制器忽略信号，退出仍会中断等待，晚到的结果会被丢弃。

运行 `pnpm --filter @gec/controllers test` 检查策略，按 [添加人机](../../docs/guides/add-bot.md) 中的步骤验证完整对局。
