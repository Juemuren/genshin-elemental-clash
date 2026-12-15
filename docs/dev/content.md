# 游戏内容

采用数据驱动与程序化扩展相结合的方式管理游戏内容。

游戏内容包含：

- [卡牌](#卡牌)
- [角色](#角色)
- [技能](#技能)
- [模式](#模式)
- [元素和元素反应](#元素和元素反应)
- [状态](#状态)
- [积分](#积分)

## 设计要求

### 与游戏引擎解耦

- 游戏内容和游戏引擎完全解耦，二者通过 DSL 作为中间层。游戏引擎不需要知道存在什么游戏内容，游戏内容也不需要知道游戏引擎如何工作
- 游戏内容要求易于扩展，可以通过编写新的 DSL 文件直接增加内容
- 游戏引擎也要求易于扩展，可以方便地增加新的接口供 DSL 使用

### 数据分层原则

类型定义里区分两类数据：

- `*Template`：静态模板定义，存放于 `data/templates`，并提供 `data/schemas`。基础属性来自图鉴，复杂逻辑通过回调函数表达。静态模板使用 Zod Schema 作为唯一事实来源，提供运行时校验和静态类型约束
- `*Instance`：动态实例数据，由程序运行时加载模板派生得到。实例须提供 `id` 作为唯一标识，可以被修改，且包含图鉴中没有的信息

## 卡牌

规则为了便于线下游玩，把角色牌、点数牌、标记牌、手牌都称为卡牌。但在程序的类型系统中，卡牌专指手牌，定义于 `data/types/cards.ts` 中。

卡牌系统由卡牌模板、卡牌加载器和卡牌实例组成：

```mermaid
graph
  CardTemplate -- CardLoader --> CardInstance
```

### 卡牌模板

`CardTemplate` 对应卡牌的静态模板。

每个卡牌的静态模板用一个 TypeScript 文件声明，存放在 `data/templates/cards/**/*.ts` 中，默认导出 `定义手牌(...)` 的结果。

请直接以图鉴中的卡牌名称命名文件，并按类型和子类型存放于子目录中，以便查找。例如【普通攻击】存放于 `data/templates/cards/基本牌/攻击牌/普通攻击.ts` 中。游戏内卡牌的名称、类型、子类型以模板中显式声明的字段为准。

手牌模板的具体内容见 [DSL.md](DSL.md#手牌)。

### 卡牌实例

`CardInstance` 由 `CardLoader` 根据 `CardTemplate` 生成，包含以下字段：

- `id`：唯一标识，格式为 `CardTemplate.名称-index`，其中 `index` 是同一名称不同卡牌的实例化顺序
- `template`：引用原模板
- `suit`/`rank`：花色和点数，来自 `CardTemplate.变体`
- `zone`：所在区域，可以为 `手牌区`/`装备区`/`判定区`/`牌堆`/`弃牌堆`/`角色上方`
- `face`：朝向，可以为 `正面`/`背面`
- `ownerId`: 持有角色实例的唯一标识

一些重要决策的说明：

- 同时保留 `CardInstance.ownerId`/`CharacterInstance.handIds`/`CharacterInstance.judgeIds`/`CharacterInstance.equipmentIds`，便于双向查找。只记录 Id 以防循环引用，同时也便于序列化。
- `CardInstance.template` 为原模版的引用，减少初始化时拷贝的开销
- 卡牌置于角色牌上方时的名称不存储在 `CardInstance` 中，而存储在 `CharacterInstance` 中

### 卡牌加载器

`CardLoader` 只做静态模板到运行时实例的转换

1. 读取 `CardTemplate[]`
2. 遍历每个模板的 `变体`
3. 为 `变体` 中的每一项创建一个 `CardInstance`
4. 设置运行时初始字段，例如 `id`/`zone`/`face`

## 角色

角色类型定义于 `data/types/characters.ts` 中。

角色系统由角色模板、角色加载器和角色实例组成：

```mermaid
graph
  CharacterTemplate -- CharacterLoader --> CharacterInstance
```

### 角色模板

`CharacterTemplate` 对应角色的静态模板。

每个角色的静态模板用一个 TypeScript 文件声明，存放在 `data/templates/characters/**/*.ts` 中，默认导出 `定义角色(...)` 的结果。

请直接以图鉴中的角色名称命名文件，并按势力和子势力存放于子目录中，以便查找。例如【刻晴】存放于 `data/templates/characters/原神/璃月/刻晴.ts` 中。游戏内角色的名称、势力、子势力以模板中显式声明的字段为准。

角色模板的具体内容见 [DSL.md](DSL.md#角色)。

### 角色实例

`CharacterInstance` 由 `CharacterLoader` 根据 `CharacterTemplate` 生成，包含以下字段：

- `id`：唯一标识，格式为 `CharacterTemplate.名称-index`，其中 `index` 是同一名称不同角色的实例化顺序
- `template`：引用原模板
- `hp`: 当前生命点数
- `ap`: 当前行动点数
- `sp`: 当前护盾点数
- `element`：当前神之眼属性
- `attachedElement`: 附着的元素
- `status`: 处于的状态
- `points`: 拥有的积分

一些重要决策的说明：

- `CharacterInstance.template` 为原模版的引用，减少初始化时拷贝的开销
- `element` 为当前神之眼属性，因为存在可修改神之眼属性的角色

## 技能

每个技能用一个 TypeScript 文件声明，存放在 `data/templates/skills/**/*.ts` 中，默认导出 `定义技能(...)` 的结果。

请直接以图鉴中的技能名称命名文件，并按名称拼音的首字母存放于子目录中。例如【黎明】存放于 `data/templates/skills/l/黎明.ts` 中。加载器递归发现技能模板，并以模板声明的名称建立索引。

技能 TypeScript 的具体内容见 [DSL.md](DSL.md#技能)。

## 模式

每个模式用一个 TypeScript 文件声明，存放在 `data/modes/` 默认导出 `定义模式({...})` 的结果。

请直接以规则中的模式名称命名文件。比如【训练模式】存放于 `data/modes/训练模式.ts` 中。游戏内模式的名称以显式声明的 `名称` 字段为准，不允许模式重名。加载器会自动注册所有模式。

每个模式都可以用下列可选字段扩展规则：

- `阵营`：填人数上下限和阵营划分。多人共用或一人控制多个座位时，按人数填写座位控制分配
- `开始`：填选角规则、一号位和初始手牌数。初始手牌数可统一填写或逐座位填写
- `进行`：按需填写轮替、阵亡补牌和击杀奖惩。击杀奖惩按顺序应用第一条匹配规则
- `结束`：填胜利、投降和平局条件。关键角色落败会改变胜方时，用 `关键角色落败` 指定
- `特殊玩法`：有额外机制时填写相应规则

## 元素和元素反应

七种元素的中文名称见 `data/domain.ts`，运行时 ID、元素组合和反应结算见 `src/content/elements.ts`。多个组合可以触发同一种反应，例如风与火、风与水都引用 `swirl`。

在 `data/templates/reactions.ts` 中用 `定义元素反应` 声明每种反应。名称使用图鉴全称，例如【蒸发反应】。描述写明触发元素和结果，蒸发、融化还需区分伤害触发和直接附着。

元素反应、状态和积分各自以运行时 ID 为键，由 `data/schemas/` 下的同名文件校验模板。日志通过 `GameMessage` 传递类别和 ID，界面直接展示【名称】，悬浮显示描述。例如，`freeze` 在反应日志中显示为【冻结反应】，在状态日志中显示为【冻结状态】。

## 状态

在 `data/templates/statuses.ts` 中用 `定义状态` 声明每种状态。名称使用图鉴全称，例如【连环状态】。描述写明生效期间的限制、触发时机和解除条件。除 `src/content/statuses.ts` 中的状态外，还包括由战斗流程处理的连环和濒死。

## 积分

在 `data/templates/points.ts` 中用 `定义积分` 声明每种积分。名称使用图鉴全称，例如【生命积分】。描述写明获取条件和用途。限定、磨损、生命和行动积分的数量仍由角色或双将模式保存。对局中获得或失去积分时，日志记录角色、积分 ID 和实际变动数量。
