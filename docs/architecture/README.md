# 架构概览

游戏在浏览器内运行，构建后可[部署到静态站点](../standards/ci.md#部署)。引擎独立于界面和浏览器服务，便于用相同的规则、初始状态、种子和操作序列复现对局。工具选型见[技术栈](techstack.md)。

## 工作区边界

在仓库根目录运行 pnpm 命令。两个应用和五个内部包直接使用 TypeScript 源码，跨包导入使用 `@gec/包名` 及其公开子路径。新增入口时在提供方的 `exports` 中列出路径，使用方用 `workspace:*` 声明依赖。

- [DSL](../../packages/dsl) 定义规则语言和运行时类型。[数据包](../../packages/data)与[引擎](../../packages/engine)各自依赖 DSL，引擎不加载具体模板。
- [内容包](../../packages/content)把模板转换为引擎规则。[控制器](../../packages/controllers)根据可见信息选择操作，等待时间由 [Web 应用](../../apps/web)控制。
- [出版应用](../../apps/publication)只依赖 DSL 和数据包。模板注册表随数据包维护，运行 `pnpm generate:docs` 更新。

`pnpm check` 检查[依赖方向和导入路径](../../tests/check-workspaces.ts)。`pnpm typecheck` 分别检查各工作区生产代码，再统一检查[测试和编译期契约](../standards/quality.md#测试归属)。数据加载使用 Vite 的 `import.meta.glob`，在浏览器外运行时也需要相应转换。

## 模块与入口

- [界面](ui.md)在 [apps/web/ui](../../apps/web/ui) 展示座位可见信息，收集输入并渲染[结构化消息](message.md)。
- [对局管理](#对局边界)由 [apps/web/application](../../apps/web/application) 负责，调度控制器、发布局面，协调[存档与回放](store.md)和[多人联机](multiplayer.md)。
- [玩家控制器](controller.md)在 [packages/controllers](../../packages/controllers) 将决策请求交给本地玩家或[人机策略](ai.md)。
- [游戏引擎](engine.md)在 [packages/engine](../../packages/engine) 校验指令、推进回合并[解释规则和结算效果](resolution.md)。
- [游戏内容](content.md)由 [packages/content](../../packages/content) 从 [DSL 模板](../DSL/README.md)和[模式定义](../../packages/data/modes)加载为规则数据。
- [基础设施](../../apps/web/infrastructure)提供存储、网络、时间、随机数和任务队列。
- [出版系统](publication.md)与游戏共用内容模板，独立生成图鉴、规则插图和印刷文件。

## 对局边界

应用层通过[统一的异步入口](engine.md#公开入口)等待引擎返回本步状态和有序事件，再决定是否请求控制器。回放直接执行记录中的指令。联机由房主校验操作，按座位投影可见信息。控制器和视图不能直接修改权威状态。

引擎从对局状态派生当前控制状态，使用[类型化迁移](engine.md#回合流程)约束可接受的动作。规则执行仍在本步独占的可变结算上下文中进行。内容模板通过现有 DSL 描述行为，结算帧、调度与恢复由引擎负责。

[单机与回放](../../apps/web/application/match.ts)以 Session 区分空闲、本地局面、执行中和回放。执行任务持有取消信号和最近可发布的检查点。暂停在控制器调用前后生效。正常完成后提交状态、事件和指令记录，失败时回到执行前的局面。退出先使会话失效，再取消任务，防止旧结果写入新会话。

[任务边界](../../apps/web/infrastructure/tasks.ts)只运行环境依赖已经满足的 Effect，存储、时间、随机数、计时器和联机连接由 [基础设施服务](../../apps/web/infrastructure/services.ts) 的 Layer 提供。控制器决策与最低等待时间并行。每个回放或房间独占一个串行队列，失败处理在释放许可前完成。取消无法撤回已经发出的消息，异步返回后还需核对会话身份和版本。

异步服务在 `runTask` 前注入，同步存储通过 `runSync` 使用同组服务，测试可以替换为内存或故障实现。联机协商失败由 `SignalFailure` 表示，关闭房间时需中断等待并关闭底层连接。中断沿用 `AbortSignal` 的原因，程序缺陷不走预期服务错误的恢复分支。
