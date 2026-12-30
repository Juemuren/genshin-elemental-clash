# 玩家控制器

从 [`@gec/controllers`](src/index.ts) 导入 `human`，从 [`@gec/ai`](../ai/README.md) 导入人机策略。人机策略接收 `DecisionRequest` 并返回操作，策略本身不负责模拟思考时间。

## 架构要求

引擎提供合法操作和当前座位的可见状态，应用层按座位调度控制器。控制器只返回操作，不修改局面、不依赖界面组件，也不能通过交互泄露隐藏信息。新增人机无需让引擎或游戏模式按策略分支。

- [本地玩家](src/human.ts) 通过界面操作。单机最后一名本地角色阵亡后，玩家按座次接管首名存活的同阵营人机。接管只改变操作归属，胜负仍按原阵营判定。
- [人机策略](../ai/docs/ai.md) 根据 [决策请求](src/types.ts) 返回操作。实现示例和房间注册步骤见 [添加人机](../../docs/guides/add-bot.md)。
- [LLM 人机](../ai/src/llm.ts) 根据候选生成输出约束并校验模型回复。见 [调整决策模板](../ai/docs/ai.md#调整决策模板) 和 [排查降档与回退](../ai/docs/ai.md#排查降档与回退)。
- [远程玩家](../../apps/web/docs/multiplayer.md#决策与可见信息) 接收房主投影的局面，提交的操作由房主校验。

## 验证

运行 `pnpm typecheck` 检查契约和调用方，运行 `pnpm exec vitest run apps/web/tests/integration/modes/controllers.test.ts apps/web/tests/integration/modes/responses.test.ts` 验证对局接入、失败恢复和取消。
