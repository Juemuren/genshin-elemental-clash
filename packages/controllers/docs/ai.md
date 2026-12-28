# 人工智能

实现与注册步骤见 [添加人机](../../../docs/guides/add-bot.md)。尚在评估的策略见 [高级人工智能提案](../../../docs/proposals/高级人工智能.md)。

## 无为人机

[无为人机](../ai/idle.ts) 跳过摸牌、立即结束出牌，有放弃选项时总是放弃。必须响应时选第一项，必须选牌时按原顺序取足要求的数量。策略不使用随机数，适合构造可复现的对局。

## 基础人机

代码实现见 [basic.ts](../ai/basic.ts)。

### 基础人机的策略

- 根据可见信息估算每项合法操作的收益，优先选择能避免阵亡、击败敌人或保护同伴的操作，并扣除手牌和 AP 的消耗
- 身份模式下，忠臣保护主公，反贼优先攻击主公，内奸在进入单挑前保护主公。国战模式下，根据已公开的势力判断敌我，野心家各自为战
- 需要选牌时，优先选择保留价值较低的牌。生命值越低，越倾向于保留救援牌和防御牌。必须全选时保留原有排列
- 同分时优先放弃可选行动，其余按候选顺序选择。整个过程不使用随机数

### 基础人机的回合行动

- 摸牌阶段比较各个摸牌数量和跳过摸牌的收益，为后续出牌预留 AP，并根据当前 HP 和摸牌后的剩余 AP 估算弃牌损失
- 出牌阶段比较使用卡牌、发动技能和结束出牌的收益，考虑目标的护盾、可能受到的伤害和实际可回复的 HP。没有正收益的操作时结束出牌，不主动发起议和或投降
- 弃牌阶段按保留价值从低到高取足必须弃置的数量

### 基础人机的响应询问

1. 如果回答要求选牌，先为该回答选足牌，并计入选牌成本
2. 估算各个回答的收益。受到攻击时考虑闪避，受到伤害时比较减伤效果，有角色濒死时优先救援自己或同伴。国战模式下有机会时主动亮将
3. 如果可以放弃，只有收益为正时才响应。尚未支持的可选技能和无法判断原锦囊效果的无懈可击询问默认放弃
4. 如果必须回答，选择得分最高的回答，同分时选择其中的第一个

## 高级人机

高级人机接收与基础人机相同的 [DecisionRequest](../types.ts)。模型直接返回引擎的 `Action`。例如，摸两张牌的输出是 `{"kind":"draw","count":2}`，候选顺序不影响含义。

### 决策流程

```mermaid
flowchart TD
    request[DecisionRequest] --> state["state · 座位可见局面"]
    request --> prompt["prompt · 当前决策"]
    request --> offers["offers · 合法候选"]
    offers --> candidates["排除投降和主动议和"]
    candidates --> forced{"仅一个候选且无需选牌？"}
    forced -->|是| direct["直接返回候选 Action"]
    forced -->|否| choices["待选操作"]
    state --> serialize["序列化为 JSON"]
    prompt --> serialize
    choices --> serialize
    choices --> schema["自动生成合法操作 JSON Schema"]
    serialize --> instructions["附加通用操作说明"]
    style["预设或自定义对局风格"] --> instructions
    instructions --> model[LLM]
    schema --> model
    model --> action["Action JSON"]
    action --> parse["actionSchema 校验结构"]
    parse --> legal["isLegal 校验操作合法性"]
    choices -.->|校验依据| legal
    legal -->|通过| result["返回 Action"]
    legal -->|未通过| basic["本次由基础人机决策"]
    parse -->|未通过| basic
    model -->|超时或调用失败| basic
```

1. [Web 对局](../../../apps/web/application/execution.ts) 用 [playerState](../../../apps/web/application/view.ts) 构造当前座位的私有视图。其他座位的手牌、隐藏身份和暗牌由视图层处理。模型只能读取这份视图，不能读取引擎完整状态或存档。
2. [languageDecision](../ai/llm.ts) 排除投降和主动议和，保留其余候选的原始顺序。只有一个候选且无需选牌时直接执行。
3. 提示词由对局风格、通用操作说明和序列化的请求组成。`state` 提供可见局面和胜利目标，`prompt` 描述待处理的决策，`offers` 包含候选操作及选牌条件。保留原始消息与字段，省略内部标识 `instanceId`。序列化、生成约束和结果校验使用同一组候选。
4. [Web 决策服务](../../../apps/web/application/ai/language.ts) 把提示词和 JSON Schema 交给模型。返回值先经过 `@gec/engine/types` 的 `actionSchema` 校验，拒绝额外字段，再用 `@gec/engine/core` 的 `isLegal` 检查当前候选及分组顺序。

### 从候选生成 JSON Schema

[actionConstraint](../ai/llm.ts) 读取每个候选的 `action` 和 `selection`。新增操作时，固定参数直接随引擎候选进入约束。只有引入新的可变输入时，才需要扩展约束生成器及对应测试。

| 候选差异                   | 生成的约束                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| 固定字段                   | 用 `const` 固定值，要求提供所有已定义的字段，禁止附加字段                                              |
| 同类操作只有一个字段不同   | 字段集合和选牌条件相同时，用 `enum` 列出该字段实际可选值。例如摸牌只枚举合法张数，包括允许跳过时的 0   |
| 多个字段联动或操作类型不同 | 用 `anyOf` 保留独立分支，避免把一张牌与另一张牌的目标组合                                              |
| 需要选牌                   | 用 `selection.cards` 限定牌编号，按 `selection.count` 固定数组长度。编号去重、分组和排列规则由引擎校验 |

### 模型接入与回退

[模型接口](../../../apps/web/application/ai/model.ts) 将可用性检测、会话管理和推理与决策逻辑分开。新增提供方时在 [运行时](../../../apps/web/application/ai/runtime.ts) 注册，沿用相同的提示词和操作约束。提供方负责隔离每次请求，避免不同座位共享手牌信息。[浏览器适配器](../../../apps/web/infrastructure/prompt-api.ts) 每次克隆空白会话，通过 `responseConstraint` 传入 Schema，调用后销毁副本。

### 模型工作台

在「设置 → 人机」启用高级人机，点击 LLM 右侧的「配置」。加载成功即可使用。手动测试与对局共用模型提供方，每次请求独立运行。

- **对手风格**。选择运动型、商务型、防守型或自定义。风格从下一次决策生效，只影响提示词，不改变合法操作、胜负规则或回退策略。商务型通过提示词调整对手表现，不保证玩家获胜。
- **模型测试**。选择 [内置用例](../../../apps/web/application/ai/presets.ts) 或输入自定义 Prompt。提供 JSON Schema 时，[测试器](../../../apps/web/application/ai/probe.ts) 在发送前编译约束，收到回复后检查 JSON 格式和字段。留空时显示原始文本。测试不附加对局风格，不提交操作，也不触发基础人机回退。
- **采样**。提供方按会话上报采样能力。浏览器支持采样模式时可选稳定性偏好，提供数值范围时可成对设置温度和 Top-K。应用采样参数会重新创建会话。

自定义提示词、测试内容和采样设置保存在当前浏览器。接入新的提供方时，凭据由提供方单独管理，不写入工作台配置。

[集成测试](../../../apps/web/tests/integration/modes/llm.test.ts) 用 Ajv 检查候选约束，并让模拟提供方返回基础人机选出的操作，验证整局交互。[浏览器测试](../../../apps/web/tests/e2e/advanced-bot.spec.ts) 覆盖模型准备、实际提交摸牌操作和续局回退。模型的策略表现和浏览器支持的 Schema 关键字仍需实机验证。
