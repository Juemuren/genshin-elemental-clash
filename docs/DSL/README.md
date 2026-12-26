# 游戏内容 DSL

## 添加游戏内容

| 编写指南                            | 定义函数       |
| ----------------------------------- | -------------- |
| [手牌](手牌.md)                     | `定义手牌`     |
| [角色](角色.md)                     | `定义角色`     |
| [技能](技能.md)                     | `定义技能`     |
| [元素和元素反应](元素和元素反应.md) | `定义元素反应` |
| [状态](状态.md)                     | `定义状态`     |
| [积分](积分.md)                     | `定义积分`     |
| [模式](模式.md)                     | `定义模式`     |
| [关卡](关卡.md)                     | `定义关卡`     |

先根据 [事件](事件.md) 选择时机，再按 [技能](技能.md) 声明费用和 [原子效果](原子效果.md)。

## 公共约定

- 常用定义函数从 [`@gec/dsl`](../../packages/dsl/README.md#定义与校验) 导入。模式使用 [`@gec/dsl/types/modes`](../../packages/dsl/types/modes.ts)，关卡使用 [`@gec/dsl/types/stories`](../../packages/dsl/types/stories.ts)。元素反应需要校验具体状态和积分名称，在模板文件中从 [`../schemas/reactions`](../../packages/data/schemas/reactions.ts) 导入。
- DSL 接口名、字段名和枚举值不能混用汉字和 ASCII 字符。中文名称中的数字用汉字，例如 `距离为一的所有角色`。独立的 `AP`、`HP` 和数值参数仍按原格式填写。修改 DSL 或元素反应的校验定义后，运行 `pnpm check` 验证 [命名规则](../../scripts/biome/dsl-names.grit)。
- 模板的 `名称` 使用全称，不含【】。同类模板不能重名。引用元素反应、状态和积分时也写全称，例如 `"冻结反应"`、`"冻结状态"`、`"生命积分"`。
- 手牌、角色、技能和模式各用一个 TypeScript 文件定义并默认导出。加载器递归扫描对应目录，按模板声明的 `名称` 自动注册，无需手动维护清单。状态、积分和元素反应则在各自的模板文件中追加条目。
- 技能程序使用 [`@gec/dsl/language`](../../packages/dsl/README.md#定义与校验) 构造器绑定数值、角色和牌引用，引用只在所属程序与作用域内有效；持续修正、响应和当作手牌使用 `@gec/dsl` 的定义函数。
- 规则以 [游戏规则](../user/rules.md) 为准。手牌、角色、技能、元素反应、状态和积分的图鉴内容从模板生成，发布步骤见 [出版物制作](../../apps/publication/docs/publication.md)。

## 检查改动

1. 修改上述图鉴内容后，运行 `pnpm generate:docs` 更新 [游戏图鉴](../user/archives.md) 和规则插图。
2. 运行 `pnpm exec vitest run packages/data/tests/unit/archives.test.ts` 核对模板和文档。状态、积分和反应的描述须与原文逐字一致。
3. 运行 `pnpm check`、`pnpm test:unit` 和 `pnpm test:integration`。新增机制的测试要求见 [代码质量](../standards/quality.md)。
