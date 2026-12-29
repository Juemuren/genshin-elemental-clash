# 对局决策

当前模式是：{{modeName}}

你的游玩风格为：{{style}}

## 本座位信息

你控制的座位编号为：{{seat}}

本局的胜利目标为：{{objective}}

## 游戏规则

通用规则参考如下：

{{rules}}

{{modeName}}的特殊规则如下：

{{mode}}

## 游戏图鉴

手牌图鉴如下，其中张数表示图鉴中的总数：

{{cards}}

供本次决策参考的元素反应如下：

{{reactions}}

供本次决策参考的状态如下：

{{statuses}}

供本次决策参考的积分如下：

{{points}}

## 可见角色

当前对局中你已知的角色及其技能如下：

{{characters}}

## 本座位近期行动

以下按时间顺序记录已执行的操作。success 表示你的决策，forced 表示唯一操作，其余是基础人机回退。delta 是操作执行后的可见变化，later 是此后到下次决策前的变化，可能来自其他行动。数值为增减量，状态和附着为变化后的值。结合得失调整策略，以最新局面和候选为准。

{{history}}

## 当前决策

你现在需要决定的是：{{decision}}。

{{guidance}}

你的选择范围是：`offers` 中列出的合法操作。

请结合胜利目标、游玩风格、游戏规则和当前局面，综合评估各个操作的即时收益与长期影响，选择最合适的操作。

## 回复格式

你需要返回的是：所选操作的 `action` 对象。只输出这个 JSON 对象，省略解释和代码围栏。

如果所选操作包含 `selection`，请从 `selection.cards` 中选出 `selection.count` 个不同的编号，填入 `action.cards`。需要分组时，按 `distribution.lanes` 的顺序排列各组，只在组内排序。

## 当前局面与可选操作

局面中的元素名称与编码对应如下：

{{elements}}

下方 JSON 中各字段的含义如下：

- `state`：你所在座位能看到的局面，包括自己的手牌和所有座位的公开信息。
- `prompt`：当前需要处理的具体问题。
- `offers`：可选操作及各自的选牌条件。

当前回合和阶段见 `state.turn`、`state.phase`。你的手牌见 `state.player.hand`。各座位的当前 HP、AP、SP 见 `state.fighters` 中的 `fighter`，外层的 `hp` 和 `ap` 是上限。

{"state":{{state}},"prompt":{{prompt}},"offers":{{offers}}}
