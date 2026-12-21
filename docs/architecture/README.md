# 架构概览

游戏在浏览器内运行，构建后可 [部署到静态站点](../standards/ci.md#部署)。引擎独立于界面和浏览器服务，便于用相同的规则、初始状态、种子和操作序列复现对局。工具选型见 [技术栈](techstack.md)。

## 工作区边界

在仓库根目录运行 pnpm 命令。两个应用和五个内部包直接使用 TypeScript 源码，跨包导入使用 `@gec/包名` 及其公开子路径。新增入口时在提供方的 `exports` 中列出路径，使用方用 `workspace:*` 声明依赖。

`pnpm check` 检查 [依赖方向和导入路径](../../scripts/check-workspaces.ts)。`pnpm typecheck` 分别检查各工作区生产代码，再统一检查 [测试和编译期契约](../standards/quality.md#测试归属)。数据加载使用 Vite 的 `import.meta.glob`，在浏览器外运行时也需要相应转换。

## 模块与入口

| 工作区                                                     | 职责与入口                                                           |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| [`@gec/web`](../../apps/web/README.md)                     | 展示座位可见信息，收集输入，管理对局、存档、回放与联机。             |
| [`@gec/publication`](../../apps/publication/README.md)     | 从游戏模板生成图鉴、规则插图和印刷文件。                             |
| [`@gec/dsl`](../../packages/dsl/README.md)                 | 定义内容语言、模板校验和运行时类型。                                 |
| [`@gec/data`](../../packages/data/README.md)               | 收录角色、卡牌、技能、模式和关卡，供游戏与出版应用共用。             |
| [`@gec/engine`](../../packages/engine/README.md)           | 校验指令、推进回合并结算效果。与数据包分别依赖 DSL，不加载具体模板。 |
| [`@gec/content`](../../packages/content/README.md)         | 将数据包中的模板和模式定义转换为引擎规则。                           |
| [`@gec/controllers`](../../packages/controllers/README.md) | 根据决策请求收集本地操作或运行人机策略。                             |

## 对局边界

应用层通过 [统一的异步入口](../../packages/engine/README.md#公开入口) 等待引擎返回本步状态和有序事件，再决定是否请求控制器。回放直接执行记录中的指令。联机由房主校验操作，按座位投影可见信息。控制器和视图不能直接修改权威状态。

引擎从对局状态派生当前控制状态，使用 [类型化迁移](../../packages/engine/README.md#回合流程) 约束可接受的动作。规则执行仍在本步独占的可变结算上下文中进行。内容模板通过现有 DSL 描述行为，结算帧、调度与恢复由引擎负责。

[Web 会话](../../apps/web/README.md#会话与任务) 负责取消和任务排队。[控制器](../../packages/controllers/README.md#架构要求) 只接收当前座位可见的信息。
