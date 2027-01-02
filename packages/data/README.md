# 游戏数据

`@gec/data` 保存具体游戏内容。新增条目请按 [内容编写指南](../../docs/DSL/README.md) 选择模板和定义函数。对局规则的转换由 [`@gec/content`](../content/README.md) 负责。

## 模板与索引

- [`@gec/data/order`](src/order.ts) 定义图鉴中的手牌和角色顺序。对局自动排序共用其中的手牌顺序。
- [`@gec/data/templates`](src/templates.ts) 通过 Vite 扫描 [手牌](src/templates/cards/)、[角色](src/templates/characters/) 和 [技能](src/templates/skills/)，按名称建立索引。重复名称会导致加载失败。
- [状态](src/templates/statuses.ts)、[积分](src/templates/points.ts) 和 [元素反应](src/templates/reactions.ts) 使用具名模板。反应模板将状态和积分索引传给 [DSL 校验工厂](../dsl/src/schemas/reactions.ts)。定义时检查名称是否存在，[反应编译](../content/src/elements.ts) 再检查能否直接施加该状态等语义限制。
- [`@gec/data/modes`](src/modes.ts) 加载 [模式](src/modes/)，按 [大厅顺序](../../docs/DSL/模式.md#大厅顺序) 排列。[`@gec/data/stories`](src/stories.ts) 按编号排列 [关卡](src/stories/)，同时检查重复编号和通关条件引用的元素反应。

[规则注册](../engine/src/rules/skills.ts) 会检查条件、响应和各分支引用的技能、手牌、状态与积分。单独测试模板时，规则表也要包含它引用的条目。例如，「斗岳」需要查询「鬼王」的发动记录，测试时应注册两个技能，角色只需持有待测技能。

## 更新图鉴

按 [内容检查步骤](../../docs/DSL/README.md#检查改动) 更新图鉴和 [模板类型索引](src/registry.generated.d.ts)。类型索引按 [手牌和角色文件路径](src/registry.ts) 引用默认导出。新增、移动或删除文件后若索引未同步，先核对扫描目录，再查 [出版命令的写入范围](../../apps/publication/docs/publication.md#主要生成命令)。

从仓库根目录运行 `pnpm --filter @gec/data test` 检查模板与图鉴。模板已加载但实际对局效果不符时，按 [定位内容问题](../content/README.md#定位内容问题) 检查规则转换和引擎执行。
