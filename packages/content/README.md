# 游戏内容与规则转换

## 内容来源

`@gec/content` 将 [游戏数据](../data/README.md#模板与索引) 转换为 [引擎](../engine/README.md) 可执行的规则。修改具体内容时查阅 [DSL 编写指南](../../docs/DSL/README.md)，再按 [出版指南](../../apps/publication/docs/publication.md#构建与产物) 更新图鉴和印刷文件。

## 规则转换

- [`@gec/content/mode-setup`](mode-setup.ts) 提供角色池与座位分配。[`@gec/content/mode-match`](mode-match.ts) 的 `createModeMatch` 根据模式创建对局，内部通过 [模式规则表](mode-engine.ts) 组装引擎所需的规则。
- [手牌](cards.ts) 和 [角色](characters.ts) 加载器处理模板与实例。[故事模式](story.ts) 处理关卡目标。
- [元素反应](elements.ts) 和 [状态表](statuses.ts) 将声明转换为结算所需的规则。元素反应按无序元素对建立索引，拒绝重复组合。结算时保留原附着元素和新附着元素的顺序。

## 设计要求

### 与游戏引擎解耦

游戏内容与引擎必须双向解耦。两者通过 DSL 约定可以查询的数据、发起的操作和响应的事件。

- 内容模板通过 DSL 声明触发条件、代价和效果。模板只能通过 DSL 查询和修改对局状态，不得直接访问引擎内部数据或操作结算栈。
- 引擎负责事件派发、结算顺序和中断恢复。通用结算逻辑不得按具体手牌、角色、技能、元素反应、状态、积分或模式的名称编写分支。
- `@gec/content` 负责将内容声明转换为引擎规则。

扩展时遵循以下原则。

- 新增内容时，优先组合已有的 DSL 接口。已有接口能表达的效果，应当只需修改内容定义。
- 引入新机制时，在引擎中实现可复用的操作，并通过 DSL 暴露给模板。

### 数据分层原则

- 静态模板（`*Template`）保存同名内容共享的属性和行为。基础属性用字段声明，复杂行为由构建器生成指令数据，运行时模板不保存回调。
- [DSL 模板校验](../dsl/README.md#定义与校验) 是模板结构的唯一事实来源。运行时校验和 TypeScript 类型都从同一份 Schema 得到，不再手写一份平行的类型定义。模式字段单独由 `@gec/dsl/types/modes` 约束。
- 名称、类型、子类型、势力和子势力等属性以模板显式声明的字段为准。文件名和目录只用于组织和发现模板，不能用于推断这些属性。
- 动态实例（`*Instance`）有唯一的 `id`，独立保存对局中会变化的数据。实例的 `template` 字段直接引用原模板，避免为每个实例复制模板。修改实例时不得修改共享模板。

## 模板与实例

实例加载函数只负责从模板创建实例、分配标识和设置初始值。发牌、授予积分和触发技能等对局规则由相应的开局或结算流程执行。

- 手牌由 `@gec/dsl/types/cards` 的 `loadCards` 按 `CardTemplate` 的变体逐张创建。每个 `CardInstance` 保存花色、点数、区域、朝向和持有者标识。
- 角色由 `@gec/dsl/types/characters` 的 `loadCharacters` 按出场顺序从 `CharacterTemplate` 创建。每个 `CharacterInstance` 保存当前点数、神之眼属性、附着元素和牌区引用。

实例标识采用 `名称-序号`，同名实例从 1 开始编号。角色的当前神之眼属性可以变化，模板保留可选属性。

### 手牌与角色的关系

- `CardInstance.ownerId` 记录持有者标识，`CharacterInstance` 的 `handIds`、`judgeIds` 和 `equipmentIds` 记录各牌区的卡牌标识。两侧只保存对方的标识，便于双向查找和序列化，避免循环引用。
- 角色牌上方的具名牌区归角色所有。对局中以牌区名称作为 `Fighter.piles` 的键，例如 `piles["尸"]`。牌区名称不写入 `CardInstance`，也不改变卡牌原名。

### 状态与积分

状态和积分直接按完整名称引用。同一角色的同名状态不叠加，同名积分按数量累积。实际对局中的角色数据见 `@gec/dsl/runtime/game` 中的 `Fighter`。

## 验证

运行 `pnpm --filter @gec/content test` 检查牌组与元素反应。修改模式或结算时，运行 `pnpm test:integration` 验证引擎和 Web 会话中的实际对局。
