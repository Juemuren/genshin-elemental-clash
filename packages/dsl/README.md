# 游戏内容 DSL

`@gec/dsl` 定义模板、可序列化的规则程序和对局类型。编写具体角色、技能和卡牌请从 [内容编写指南](../../docs/DSL/README.md) 开始。修改语言时先确定要改的是声明方式、运行时校验还是引擎解释过程。

## 定义与校验

- [`@gec/dsl`](src/dsl.ts) 提供模板定义函数和公共类型。[模板校验](src/schemas/) 约束结构。
- [`@gec/dsl/schemas/reactions`](src/schemas/reactions.ts) 的 `createReactionDefinition` 从 [数据包](../data/README.md#模板与索引) 传入的索引键推断合法名称，运行时用同一组索引校验引用。
- [`@gec/dsl/language`](src/language/index.ts) 提供技能程序构造器。内部模块直接导入 [表达式](src/language/expressions.ts)、[引用](src/language/references.ts)、[选择](src/language/selection.ts) 和 [效果](src/language/effects/) 等定义，避免经公共入口回引。[编译器](src/language/compiler.ts) 把 [编写层符号和回调](src/language/ast.ts) 转成可序列化的程序。[选牌条件](src/language/cards.ts) 约束可选牌和分组方式。
- [`@gec/dsl/ir`](src/ir/index.ts) 定义指令、数值表达式、谓词和询问出口。[程序校验](src/ir/validation/index.ts) 按分支检查绑定类型和时机权限。[工作区检查](../../scripts/check-workspaces.ts) 沿导入和再导出路径检查 IR、引擎及执行状态对编写层的依赖。
- [`@gec/dsl/types/modes`](src/types/modes.ts) 和 [`@gec/dsl/types/stories`](src/types/stories.ts) 分别定义模式和关卡。

## 实例与对局类型

[手牌](src/types/cards.ts) 和 [角色](src/types/characters.ts) 加载函数为实例分配标识。[对局状态](src/runtime/game.ts)、[规则程序](src/runtime/program.ts) 和 [结构化消息](src/runtime/game-message.ts) 定义结算与恢复所需的数据。

## 扩展指令

1. 先看 [原子效果](../../docs/DSL/原子效果.md) 能否组合出所需行为。需要新指令时，在 [编写层](src/language/ast.ts) 表达参数和引用，在 [编译器](src/language/compiler.ts) 转成可序列化数据。
2. 在 [效果指令](src/ir/effects.ts) 定义指令结构，并在 [程序校验](src/ir/validation/index.ts) 检查读取的绑定及所需时机权限。对照 [声明式规则构建](../engine/docs/resolution.md#声明式规则构建) 核对反序列化后的约束。
3. 核对 [引擎解释与恢复](../engine/docs/resolution.md)。如果执行会等待玩家选择，补充 [中断恢复用例](../engine/docs/resolution.md#核对中断前后的结算)，确认恢复后只执行剩余步骤。

从仓库根目录运行 `pnpm --filter @gec/dsl test`、`pnpm --filter @gec/engine test` 和 `pnpm typecheck`。完整公开路径见 [包清单](package.json)。
