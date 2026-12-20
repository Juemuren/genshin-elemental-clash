# 玩家控制器

## 架构要求

采用可插拔的玩家控制器架构，统一处理玩家操作与决策请求。

| 控制器            | 职责             |
| ----------------- | ---------------- |
| Human Controller  | 本地真人玩家操作 |
| AI Controller     | 电脑玩家自动决策 |
| Remote Controller | 远程真人玩家操作 |

设计要求包含：

- 游戏引擎统一提供合法操作集合及玩家可见状态。
- 控制器仅根据所属玩家的可见信息进行决策，不直接访问其它玩家的隐藏信息。
- 系统不得通过交互过程泄露隐藏信息。
- 引擎负责校验操作和结算规则，应用层负责按座位调度控制器。
- 控制器只返回操作，不修改对局状态，也不依赖界面组件。
- 新增人机不得要求引擎或游戏模式按人机类型分支处理。

单机对局中，在最后一名本地角色阵亡后，按座次将首名存活的同阵营人机交给玩家控制。接管只改变操作归属，胜负仍按玩家原阵营判定。

控制器可以监听可选的取消信号并释放资源。即使控制器忽略信号，退出仍会中断应用等待，丢弃晚到结果。控制器抛错和返回非法操作都归入 ControllerFailure。玩家指令被拒绝则由引擎正常返回失败结果。

## 目录结构

```txt
controllers/
├── index.ts       # 统一导出
├── types.ts       # 控制器接口
├── human.ts       # 本地玩家
├── remote/        # 远程玩家（暂无）
└── ai/            # 电脑玩家
```

其中：

- 人工智能的具体算法见 [ai.md](ai.md)
- 局域网联机的架构见 [multiplayer.md](multiplayer.md)

## 添加人机

在 `src/controllers/ai/` 中新建一个 TypeScript 文件，导出一个回调函数。

示例为：

```ts
import type { Action, Selection } from "../../engine/types";
import type { DecisionRequest } from "../types";

export function example({ prompt, offers }: DecisionRequest): Action {
  switch (prompt.kind) {
    case "draw":
      return (
        offers.find(
          ({ action }) => action.kind === "draw" && action.count === 1,
        )?.action ?? prompt.skip
      );

    case "play":
      return (
        offers.find(({ action }) => action.kind === "play")?.action ??
        prompt.end
      );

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

一个人机就是一个回调函数。每当需要人机做出决策时，这个回调函数都会被调用。

回调函数的类型为：

```ts
type BotController = (request: DecisionRequest, signal?: AbortSignal) => Action | Promise<Action>;
```

其中：

- 参数 `request` 的类型为 `DecisionRequest`，包含 [决策类型](#prompt)、[可选操作](#offers) 和 [可见状态](#state)。详见 [#DecisionRequest](#decisionrequest)
- 返回值的类型为 `Action` 或 `Promise<Action>`，表示选定的一个操作。详见 [#Action](#action)

人机自行决定何时返回操作。可以使用辅助函数 [`withThinkingTime(example, 1000, 1500)`](../../src/controllers/ai/thinking-time.ts) 来设置响应询问的最小延迟为 1000 毫秒、回合行动的最小延时为 1500 毫秒。建议保留一个能够立即返回决策的纯函数用于测试。

### DecisionRequest

类型是对象 `{ prompt, offers, state }`，表示本次决策请求。每次调用提供独立的副本。

#### prompt

类型是对象 `ActionPrompt`，表示本次需要做出的决策。详见 [#ActionPrompt](#actionprompt)。

#### offers

类型是 `Offer` 的非空只读数组，表示本次决策的全部合法操作模板。详见 [#Offer](#offer)。

例如，`prompt.kind` 为 `play` 时，必定可以结束出牌阶段，但 `offers` 中不一定有使用手牌的操作。

#### state

类型是对象 `PlayerState`，表示当前座位可见的对局状态。详见 [#PlayerState](#playerstate)。

### ActionPrompt

类型是对象。字段 `kind` 是字符串，决定其余字段。

- `draw` 表示摸牌。`skip` 是操作 `{ kind: "draw", count: 0 }`，表示跳过摸牌
- `play` 表示出牌。`end` 是操作 `{ kind: "end" }`，表示结束出牌阶段
- `discard` 表示弃牌。`selection` 是对象，表示候选牌和必须弃置的张数。详见 [#Selection](#selection)
- `answer` 表示回答询问，包含以下字段：
  - `title` 是 `GameMessage` 对象，表示询问的提示消息
  - `activationSkill` 是可选字符串，表示询问关联的技能名称
  - `preview` 是 `Card` 数组，表示询问中展示的牌。没有展示牌时为空数组。详见 [#Card](#card)
  - `options` 是 `AnswerOption` 的非空只读数组，表示本次询问的所有回答选项。详见 [#AnswerOption](#answeroption)

`skip` 和 `end` 可以直接作为回调返回值。弃牌时需要指定所弃的牌，回答询问时需要指定所选的回答。详见 [#Action](#action)。

### PlayerState

类型是对象，表示本座位可见的对局状态。通过 `request.state` 访问。

#### player

类型是对象 `Player`，表示本座位的角色信息。除 [#VisibleSeat](#visibleseat) 的字段外，还包含以下字段：

- `hand` 是 `Card` 数组，包含本座位的手牌。详见 [#Card](#card)

手牌区的牌数取 `player.handCount`，可能小于 `player.hand.length`。

#### fighters

类型是 `VisibleSeat` 数组，按座位编号排列，包含本座位。详见 [#VisibleSeat](#visibleseat)。

`state.fighters[state.seat]` 表示本次决策的角色，`state.fighters[state.turn]` 表示当前回合所属的角色。数组中的各项均不包含手牌，自己的手牌见 [#player](#player)。

#### seat

类型是非负整数，表示本次做出决策的座位编号，从 `0` 开始。

#### turn

类型是非负整数，表示当前回合所属的座位编号，从 `0` 开始。

例如，二号位在一号位的回合内响应攻击时，`seat` 为 `1`，`turn` 为 `0`。

#### round

类型是正整数，表示当前轮数，从 `1` 开始。

#### phase

类型是字符串，表示当前阶段，取 `prepare`、`start`、`judgment`、`draw`、`play`、`discard` 或 `end`。

同一阶段可以发出不同的决策请求。例如，在出牌阶段响应攻击时，`phase` 为 `play`，`prompt.kind` 为 `answer`。

#### mode

类型是字符串，表示当前游戏模式的名称。

#### objective

类型是字符串，表示本座位的胜利目标。

#### deckCount

类型是非负整数，表示牌堆中的牌数。

#### discardCount

类型是非负整数，表示弃牌堆中的牌数。

### Action

类型是对象，表示本次选定的一个操作。字段 `kind` 是字符串，决定其余字段。

- `draw` 是对象 `{ kind, count }`，表示摸牌。`count` 是摸牌张数
- `play` 是对象 `{ kind, card, target, targets?, cost? }`，表示使用手牌
- `skill` 是对象 `{ kind, skill, cards, count?, targets?, 当作? }`，表示发动技能
- `discard` 是对象 `{ kind, cards }`，表示弃牌
- `answer` 是对象 `{ kind, option, cards }`，表示回答询问。`option` 取所选回答的 `id`，详见 [#AnswerOption](#answeroption)
- `end` 是对象 `{ kind }`，表示结束出牌阶段
- `mode` 是对象 `{ kind, option }`，表示执行模式提供的操作
- `surrender` 是对象 `{ kind }`，表示投降

返回值必须符合 [#offers](#offers) 中的一个操作模板。无需选牌时，直接返回 `offer.action`。需要选牌时，只填写 `cards`，其余字段与模板保持一致。详见 [#Selection](#selection)。

### Offer

类型是对象，表示一个合法操作模板。

- `key` 是字符串，表示模板的标识
- `action` 是对象，表示操作及其参数。详见 [#Action](#action)
- `selection` 是可选对象，表示该操作的选牌要求。详见 [#Selection](#selection)
- `label` 是 `GameMessage` 对象，表示操作名称
- `prompt` 是可选的 `GameMessage` 对象，表示该操作的提示消息
- `activationSkill` 是可选字符串，表示关联的技能名称
- `responseCard` 是可选整数，表示响应牌的编号
- `targets` 是可选的座位编号数组，表示该操作关联的目标
- `preview` 是可选的 `Card` 数组，表示该操作展示的牌。详见 [#Card](#card)
- `previewZones` 是可选的对象数组 `[{ zone, owner?, name?, cards }]`，按来源区域列出展示牌的编号

### AnswerOption

类型是对象，表示 [#prompt](#prompt) 中的一个回答选项。

- `id` 是字符串，表示回答的标识。允许放弃时，放弃选项的标识为 `pass`
- `label` 是 `GameMessage` 对象，表示选项名称
- `selection` 是可选对象，表示选择该项时的选牌要求。详见 [#Selection](#selection)
- `activationSkill`、`responseCard` 和 `targets` 的含义与 [#Offer](#offer) 的同名字段相同

`prompt.options` 至少包含一个回答，但不一定包含 `pass`。在示例的 `case "answer"` 中，优先放弃、不能放弃时选取第一个回答的写法为：

```ts
const option =
  prompt.options.find(({ id }) => id === "pass") ?? prompt.options[0];

return {
  kind: "answer",
  option: option.id,
  cards: option.selection ? select(option.selection) : [],
};
```

### Selection

类型是对象 `{ cards, count, distribution? }`，表示选牌要求。

- `cards` 是整数数组，表示候选牌的编号
- `count` 是非负整数，表示必须选取的张数
- `distribution` 是可选对象，表示所选牌的分配要求。详见 [#Distribution](#distribution)

`action.cards` 必须从 `selection.cards` 中选取恰好 `selection.count` 个互不重复的编号。例如，候选牌为 `[7, 3, 9]`，必须选取两张时，`action.cards` 可以填写 `[7, 3]`。

### Distribution

类型是对象 `{ source, lanes, groupBy? }`，表示牌的来源及去向。

- `source` 是字符串 `top`、`shown` 或对象 `{ zones, owner?, name? }`，表示牌的来源
- `lanes` 是对象数组 `[{ zone, owner?, name?, order?, faceDown?, count }]`，按顺序指定各个去向。`count` 是该去向接收的张数
- `groupBy` 是可选字符串，取 `颜色` 或 `花色`。指定时，候选牌已按去向分组，只能在各组内调整顺序

`action.cards` 按 `lanes` 的顺序排列。例如，两个去向分别接收两张和一张牌时，`[7, 3, 9]` 表示第一个去向依次接收牌 7 和牌 3，第二个去向接收牌 9。

### VisibleSeat

类型是对象，表示一个座位的可见信息。

- `fighter` 是不含手牌的角色状态对象。`fighter.hp` 和 `fighter.ap` 分别表示当前生命点数和行动点数
- `hp` 和 `ap` 是非负整数，分别表示生命点数上限和行动点数上限
- `handCount` 是非负整数，表示手牌区的牌数
- `character` 和 `deputy` 是可选字符串，分别表示角色名称和副将名称。双将模式中，`character` 表示主将名称
- `role` 和 `team` 是可选字符串，分别表示身份和阵营
- `hidden` 是布尔值，表示该座位的主副将是否均处于暗置状态且对决策者不可见
- `generals` 是可选对象 `{ shown, life, action }`，分别表示亮将状态、生命积分和行动积分
- `skills` 是技能名称数组。仅提供决策者自己的技能，其它座位为空数组

### Card

类型是对象 `{ id, kind, suit, rank, instanceId?, placedBy?, faceDown? }`，表示一张牌。

- `id` 是整数，表示牌的编号。选牌时使用该编号
- `kind` 和 `suit` 是字符串，分别表示牌名和花色
- `rank` 是整数，表示点数
- `instanceId` 是可选字符串，表示牌的实例标识
- `placedBy` 是可选的座位编号，表示放置该牌的角色
- `faceDown` 是可选布尔值，表示牌是否背面朝上

牌面不可见时，`kind` 和 `suit` 为空字符串，`rank` 为 `0`。

## 应用服务与取消

异步任务和同步存储操作依赖基础设施服务，定义见 [services.ts](../../src/infrastructure/services.ts)。`Storage` 统一读写浏览器存储并区分读取、写入、删除失败；`Clock` 提供当前时间；`Random` 提供安全随机整数；`Timers` 提供定时器；`Network` 创建联机连接。真实实现由 Layer 提供，测试可替换为内存或失败实现。

决策程序需要 DecisionServices。真实 Layer 将控制器异常映射到 ControllerFailure，并发执行控制器和最短思考计时。测试可以在 createMatch 的第四个参数替换两者。非法操作由应用层在决策返回后检查。控制器只能看到当前座位的请求，暂停、取消和会话身份检查仍由会话负责。

异步服务在 runTask 之前用 Layer 提供；同步存储操作经 runSync 使用同一组 Layer，避免绕过环境依赖。联机协商依赖 Signaling，预期错误为 SignalFailure，房间关闭会中断等待，底层连接由房间关闭。存档扫描与故事进度依赖 Storage，读取失败和隔离失败分别报告；持久化、删除和设置写入同样经过 Storage，失败映射到对应错误提示。联机连接通过 Network 创建，计时与时间戳由 Timers 和 Clock 提供。Effect 的中断沿用 AbortSignal 原因，缺陷不经服务错误分支恢复。
