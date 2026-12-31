# 架构概览

游戏在浏览器内运行，构建后可 [部署到静态站点](../standards/ci.md#部署)。引擎独立于界面和浏览器服务，便于用相同的规则、初始状态、种子和操作序列复现对局。工具选型见 [技术栈](techstack.md)。

## 工作区边界

在仓库根目录运行 pnpm 命令。两个应用和七个内部包的生产源码放在各自的 `src/` 下，测试、文档和配置与 `src/` 同级。跨包导入使用 `@gec/包名` 及其公开子路径。新增入口时在提供方的 `exports` 中列出路径，使用方用 `workspace:*` 声明依赖。

`pnpm check` 检查 [依赖方向和导入路径](../../scripts/check-workspaces.ts)。`pnpm typecheck` 分别检查各工作区生产代码，再统一检查 [测试和编译期契约](../standards/quality.md#测试归属)。数据加载使用 Vite 的 `import.meta.glob`，在浏览器外运行时也需要相应转换。

## 模块与入口

| 工作区                                                     | 职责与入口                                                           |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| [`@gec/web`](../../apps/web/README.md)                     | 展示座位可见信息，收集输入，管理对局、存档、回放与联机。             |
| [`@gec/publication`](../../apps/publication/README.md)     | 从游戏模板生成图鉴、规则插图和印刷文件。                             |
| [`@gec/markdown`](../../packages/markdown/README.md)       | 解析文档元数据、章节原文和引用，供 Web 与出版应用使用。              |
| [`@gec/dsl`](../../packages/dsl/README.md)                 | 定义内容语言、模板校验和运行时类型。                                 |
| [`@gec/data`](../../packages/data/README.md)               | 收录角色、卡牌、技能、模式和关卡，供游戏与出版应用共用。             |
| [`@gec/engine`](../../packages/engine/README.md)           | 校验指令、推进回合并结算效果。与数据包分别依赖 DSL，不加载具体模板。 |
| [`@gec/content`](../../packages/content/README.md)         | 将数据包中的模板和模式定义转换为引擎规则。                           |
| [`@gec/ai`](../../packages/ai/README.md)                   | 基础策略、搜索、规划与模型决策校验。                                 |
| [`@gec/controllers`](../../packages/controllers/README.md) | 定义控制器契约，校验本地操作。                                       |

[控制器](../../packages/controllers/README.md) 定义决策契约。[策略包](../../packages/ai/README.md) 依赖该契约，控制器不导入策略包。由 [Web 组装策略](../../apps/web/src/application/match/bots.ts)，调度 [搜索线程](../../apps/web/src/infrastructure/workers/search-worker.ts) 并释放对局资源。

## 从模板到对局

[数据包](../../packages/data/README.md#模板与索引) 按名称加载模板。游戏和出版共用这些定义，输出分别供结算和阅读使用。

- **对局**。[内容层](../../packages/content/README.md#规则转换) 把模板和模式组合成规则。[引擎](../../packages/engine/README.md#注册与测试准备) 注册规则并为每局准备独立实例。若模板能加载但效果不符，先 [区分转换与执行问题](../../packages/content/README.md#定位内容问题)。
- **出版**。[出版应用](../../apps/publication/README.md#数据流) 提取描述并展开牌面副本。若对局正确而印刷份数不符，查 [印刷清单与拼版](../../apps/publication/README.md#按产物排查)。
- **LLM 人机**。[模板渲染器](../../packages/ai/docs/ai.md#各档位的占位符替换内容) 还会读取规则和图鉴。模板已更新而提示词仍缺资料时，先核对 [生成物](../../apps/publication/docs/publication.md#主要生成命令)，再查 [实际使用的档位](../../packages/ai/docs/ai.md#排查降档与回退)。

## 对局边界

1. [Web 会话](../../apps/web/README.md#会话与任务) 从已发布的状态构造当前座位的可见请求。[控制器](../../packages/controllers/README.md#架构要求) 只能根据这份请求选择操作。联机时由 [房主](../../apps/web/docs/multiplayer.md#决策与可见信息) 投影可见信息并校验提交。
2. [引擎入口](../../packages/engine/README.md#公开入口) 按 [当前控制状态](../../packages/engine/README.md#回合流程) 校验动作，在本步独占的草稿上推进结算。遇到需要玩家决定的分支时，保留后续帧，等待下一条指令。
3. 应用等待引擎返回状态和有序事件，再发布结果并决定是否请求下一位控制器。异步操作期间若已退出会话，旧结果不能写入新局面。

[回放](../../apps/web/docs/store.md#对局记录) 直接执行记录中的指令，不再请求控制器。若回放和原局出现差异，从 [首次分歧的操作](../../packages/engine/docs/resolution.md#核对中断前后的结算) 开始核对。
