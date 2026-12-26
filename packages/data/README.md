# 游戏数据

`@gec/data` 保存具体游戏内容。新增条目请按 [内容编写指南](../../docs/DSL/README.md) 选择模板和定义函数。对局规则的转换由 [`@gec/content`](../content/README.md) 负责。

## 模板与索引

- [`@gec/data/templates`](templates.ts) 通过 Vite 扫描 [手牌](templates/cards/)、[角色](templates/characters/) 和 [技能](templates/skills/)，按名称建立索引。重复名称会导致加载失败。
- [状态](templates/statuses.ts)、[积分](templates/points.ts) 和 [元素反应](templates/reactions.ts) 使用具名模板。反应模板将状态和积分索引传给 [DSL 校验工厂](../dsl/schemas/reactions.ts)。定义时检查名称是否存在，[反应编译](../content/elements.ts) 再检查能否直接施加该状态等语义限制。
- [`@gec/data/modes`](modes.ts) 加载 [模式](modes/)，按 [大厅顺序](modes/大厅顺序.ts) 排列。[`@gec/data/stories`](stories.ts) 按编号排列 [关卡](stories/)，同时检查重复编号和通关条件引用的元素反应。

## 更新图鉴

调整卡牌或角色后，在仓库根目录运行 `pnpm generate:docs`，由 [出版应用](../../apps/publication/README.md) 更新图鉴、规则插图和 [模板类型索引](registry.generated.d.ts)。运行 `pnpm --filter @gec/data test` 核对模板和图鉴，运行 `pnpm generate:check` 检查生成物。
