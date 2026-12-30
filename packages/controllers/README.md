# 玩家控制器

从 [`@gec/controllers`](src/index.ts) 导入 `human`、`decideBasic` 或 `decideIdle`。人机策略接收 `DecisionRequest` 并返回操作，策略本身不负责模拟思考时间。

## 架构要求

引擎提供合法操作和当前座位的可见状态，应用层按座位调度控制器。控制器只返回操作，不修改局面、不依赖界面组件，也不能通过交互泄露隐藏信息。新增人机无需让引擎或游戏模式按策略分支。

- [本地玩家](src/human.ts) 通过界面操作。单机最后一名本地角色阵亡后，玩家按座次接管首名存活的同阵营人机。接管只改变操作归属，胜负仍按原阵营判定。
- [人机策略](docs/ai.md) 根据 [决策请求](src/types.ts) 返回操作。实现示例和房间注册步骤见 [添加人机](../../docs/guides/add-bot.md)。
- [LLM 人机](src/ai/llm.ts) 根据候选生成输出约束并校验模型回复。见 [调整决策模板](docs/ai.md#调整决策模板) 和 [排查降档与回退](docs/ai.md#排查降档与回退)。
- [远程玩家](../../apps/web/docs/multiplayer.md#决策与可见信息) 接收房主投影的局面，提交的操作由房主校验。

## 人机决策接口

```mermaid
flowchart TD
    mcts[MCTS 人机] --> context[统一人机决策接口]
    basic[基础人机] --> context
    llm[LLM 人机] --> context
    other[其他算法] --> context
    context --> view[决策视图]
    context --> simulation[模拟能力]
    context --> goals[阵营与目标]
    view --> rules[模式模块与引擎]
    simulation --> rules
    goals --> rules
```

使用 [decisionContext](src/ai/decision.ts) 将可见请求绑定到当前座位。通过 `request` 读取原始视图，`candidates` 获取排除投降和主动议和后的操作，`target(seat)` 查询可见关系和胜利目标。需要推演的策略在创建上下文时传入 [sampleMatch](../content/src/mode-simulation.ts)，调用 `sample(seed)` 才会生成独立局面。线程和模型只接收数据，不能传递上下文中的函数。

[模式模块](../content/src/mode-view.ts) 根据座位可见信息解释阵营关系和胜利目标，策略决定如何评分。模拟器只使用可见请求和独立种子重建局面，按模拟中的行动座位生成下一次请求。终局收益由模式模块按座位给出，非终局估值由策略决定。

新增模式时检查 [采样能力](../content/src/mode-setup.ts)。涉及新规则时，在模式模块补充采样、目标和收益逻辑，避免在控制器中按模式名分派。按关卡开局的模式暂不提供采样。验证方法见 [多模式搜索测试](../../apps/web/tests/integration/modes/search-modes.test.ts)。

## 应用服务与取消

异步控制器可监听 `AbortSignal` 释放资源。[Web 会话](../../apps/web/README.md#会话与任务) 负责暂停、取消和身份检查。即使控制器忽略信号，退出仍会中断等待，晚到的结果会被丢弃。

运行 `pnpm --filter @gec/controllers test` 检查策略，按 [添加人机](../../docs/guides/add-bot.md) 中的步骤验证完整对局。

## 蒙特卡洛树搜索

[通用搜索](src/ai/mcts.ts) 的入口为 `searchMcts(domain, budget)`。每次调用独立建树，每次迭代用 `sample` 提供独立局面。由 `observe` 返回行动座位、可见信息标识和候选，终局返回 `undefined`。同一父边下按座位和可见信息分支，标识必须能区分影响候选及决策的观察结果。同一节点的候选标识应稳定且唯一。

搜索按 PUCT 选择操作，用 `advance` 推进。首次访问一条边后，按可选的 `rollout` 策略继续模拟。树内行动与默认模拟合计最多 `depth` 步。用 `evaluate` 提供各座位的收益，建议缩放至 [-1, 1]。回传按每一步的行动座位取值。返回访问次数最多的根操作、各操作的访问次数与平均收益，以及不含默认模拟的最大树深。

`iterations` 限制迭代次数。调用方可用 `expired` 检查时间预算，用 `yieldControl` 在迭代间让出执行权。超时只保留完整迭代，无完整迭代时操作为空。主动取消通过 `signal` 抛出，耗时的异步操作需自行响应信号。

[对局适配器](src/ai/search-match.ts) 的 `searchMatch` 接收当前请求、模式提供的模拟接口与预算。默认保留基础人机操作，并为每个候选尝试一种选牌。需要搜索其他组合时提供 `candidates`。默认模拟使用基础人机，超时未得到操作时也调用基础人机。接入示例与可选基准见 [单挑模拟测试](../../apps/web/tests/integration/modes/duel-simulation.test.ts)，设置环境变量 `DUEL_BENCH=1` 后在根目录运行 `pnpm exec vitest run duel-simulation --silent=false`。
