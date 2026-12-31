# 消息

[消息类型](../../dsl/src/runtime/game-message.ts) 通过 `kind` 区分用途。`GameMessage` 包括操作提示、选项和事件消息。只有 `EventMessage` 可以写入对局记录。

## 生成记录

在结算事件时调用一次 `Resolution.log`，传入完整的事件消息。用 `characterRef` 保存当时的座位、角色和亮将状态。`GameEvent.seats` 用于筛选，可以包含未出现在文案中的关联座位。

一次操作可能产生多个独立事件。例如攻击可以造成伤害并触发元素反应。拼点时两张手牌移入弃牌堆属于同一次拼点结算，使用只移动牌的操作，避免额外发布弃牌记录。类型系统约束单条消息的内容，集成测试检查发布次数和顺序。

## 技能发动与结果

每次发动都发布独立的 `skillActivated`，用它的事件编号标识本次发动。[技能执行入口](../src/rules/dsl-skills.ts) 在 `Resolution.withActivation` 中运行效果。作用域内新发布的事件用可选的 `activationId` 指向发动事件。嵌套发动的标题指向外层，嵌套效果指向自己的标题。技能名、座位和事件相邻关系都不能代替这个引用。

通过 [结算栈与询问](../src/resolution/core.ts) 安排后续操作，保留各自入栈或等待时的归属。[执行入口](../src/index.ts) 在取帧和回答时恢复对应作用域。推进阶段的 `advance` 帧独立于技能，避免把下一阶段归入跳过阶段的技能。每条消息仍需独立可读，发布次数、顺序和关联座位不随展示分组改变。

## 新增消息

1. 在 [消息类型](../../dsl/src/runtime/game-message.ts) 中声明消息及必要字段。对局记录加入 `EventMessage`，其它提示加入 `GameMessage`。
2. 按 [文案用途](../../../apps/web/docs/ui.md#文案) 在 [消息资源](../../../apps/web/src/game/messages/locales/zh-CN/messages.json) 的 `events`、`prompts` 或 `options` 分组中添加与消息类型同名的模板。普通插值写作 `{{character}}`，数量写作 `{{count, number}}`。运行 `pnpm generate:i18n` 更新类型。
3. 在 [记录格式](../../../apps/web/src/game/messages/event-formats.ts) 中用 `message` 构造事件记录，展示变体同步加入 `EventTemplate`。提示、选项和非事件结算原因在 [消息映射](../../../apps/web/src/game/messages/message-keys.ts) 中登记，并在 [格式化入口](../../../apps/web/src/game/messages/format-message.ts) 提供参数。详见 [消息展示](../../../apps/web/docs/ui.md#消息展示)。
4. 联机需要公开的事件还要检查 [可见性过滤](../../../apps/web/src/features/session/multiplayer/duel.ts)，确保消息只包含可公开的数据。
5. 从仓库根目录运行 `pnpm exec vitest run apps/web/tests/unit/messages.test.ts`，按 [消息测试](../../../apps/web/tests/unit/messages.test.ts) 核对语句、插值和回放进度下的展示。文案正确后，仍要单独检查 [联机可见性](../../../apps/web/docs/multiplayer.md#决策与可见信息)。
