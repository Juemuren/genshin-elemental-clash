# 添加人机

在 [AI 策略目录](../../packages/ai/src/) 新建 `example.ts`。先写能立即返回操作的纯函数，便于单独测试，再把它注册为房间选项。现有的 [无为人机和基础人机](../../packages/ai/docs/ai.md) 分别展示了按顺序选择和按收益评分的做法。

## 实现决策函数

[BotController](../../packages/controllers/src/types.ts) 接收当前座位的决策请求，可同步返回操作或返回 Promise。只用 `state` 中的可见信息评估收益，从 `offers` 选择合法操作，按 `prompt` 处理必须完成的选择。

下面的策略尽量摸一张牌，手牌区只剩一张或更少时结束出牌。询问时直接选第一项，即使没有放弃选项也能回答。

```ts
import type { Action, Selection } from "@gec/engine/types";
import type { DecisionRequest } from "@gec/controllers";

export function example({ prompt, offers, state }: DecisionRequest): Action {
  switch (prompt.kind) {
    case "draw":
      return (
        offers.find(
          ({ action }) => action.kind === "draw" && action.count === 1,
        )?.action ?? prompt.skip
      );

    case "play":
      if (state.player.handCount <= 1) return prompt.end;
      return offers.find(({ action }) => action.kind === "play")?.action ?? prompt.end;

    case "discard":
      return { kind: "discard", cards: select(prompt.selection) };

    case "answer": {
      const option = prompt.options[0];
      return {
        kind: "answer",
        option: option.id,
        cards: option.selection ? select(option.selection) : [],
      };
    }
  }
}

function select({ cards, count }: Selection) {
  return cards.slice(0, count);
}
```

## 核对选牌和可见信息

- **回合外响应**。二号位在一号位的回合响应时，`state.seat` 是 1，`state.turn` 是 0。自己的手牌从 `state.player.hand` 读取，手牌区数量用 `handCount`，两者可能不同。`fighters` 按座位排列，不含手牌。
- **评估角色**。当前生命和行动点数读 `player.fighter.hp` 和 `player.fighter.ap`，上限读 `player.hp` 和 `player.ap`。隐藏牌的空牌名和零点数不能用作真实牌面。
- **强制选择**。保留 [操作模板](../../packages/dsl/src/runtime/game.ts) 中的其它字段，只向 `cards` 填入恰好 `count` 个互不重复的候选牌编号。没有 `pass` 时必须选一个现有选项。
- **分配顺序**。`distribution.lanes` 依次接收指定张数。例如两个去向分别接收两张和一张时，`[7, 3, 9]` 把 7、3 交给第一个去向，9 交给第二个。有 `groupBy` 时只能在各组内排序。示例保留候选顺序。

## 接入房间

1. 在 [策略入口](../../packages/ai/src/index.ts) 导出 `example`。如需模拟思考时间，可在 [Web 决策服务](../../apps/web/src/game/execution/thinking-time.ts) 中用 `withThinkingTime(example, 1000, 1500)` 包装它，分别设置询问和回合行动的最短等待毫秒数。
2. 在 [房间配置](../../apps/web/src/game/room.ts) 导入策略，向 `botTypes` 添加 `"exampleBot"`，向 `controllers` 添加 `exampleBot: example`。该标识也用于 [存档校验](../../apps/web/src/features/saves/index.ts)，更名会影响旧存档。
3. 在 [botLabels](../../apps/web/src/game/messages/text.ts) 添加 `exampleBot: "setup.bot.example.name"`，在 [中文文案](../../apps/web/src/locales/zh-CN/setup.json) 中添加显示名称并运行 `pnpm generate:i18n`。[房间选择器](../../apps/web/src/features/room/BotPicker.tsx) 会遍历注册列表。

## 验证

为纯函数构造没有可用手牌、必须响应和分组选牌的请求，核对返回值匹配候选。参考 [控制器集成测试](../../apps/web/tests/integration/modes/controllers.test.ts) 补充对局场景，再运行以下命令。

```sh
pnpm --filter @gec/ai test
pnpm exec vitest run apps/web/tests/integration/modes/controllers.test.ts
pnpm build
```

在本地房间选择新人机，确认它能完成回合和回合外响应。若策略异步运行，在等待时退出并新开一局，确认旧结果不会进入新对局。

比较新策略和已有策略时，按 [人机评测](../../apps/web/README.md#人机评测) 固定开局和种子、轮换座位，分别检查胜率和决策耗时。若只需调整已有 LLM 人机的决策指引，见 [调整决策模板](../../packages/ai/docs/ai.md#调整决策模板)。
