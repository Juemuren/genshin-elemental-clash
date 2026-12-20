# Web 游戏

`@gec/web` 在浏览器中运行游戏。从仓库根目录运行 `pnpm dev` 启动开发服务器，运行 `pnpm build` 检查类型并生成静态站点。

## 模块与入口

- [界面入口](ui/main.tsx) 加载存档并启动应用。修改组件和页面时查阅 [界面设计](docs/ui.md) 与 [键盘和手柄控制](docs/controls.md)。
- [会话](application/session.ts) 向 [`@gec/controllers`](../../packages/controllers/README.md) 请求操作，由 [`@gec/engine`](../../packages/engine/README.md#公开入口) 校验并结算。
- [存储](docs/store.md) 说明快照、回放和导入校验。[多人联机](docs/multiplayer.md) 说明房主如何调度对局并向各座位发送可见信息。

## 会话与任务

[决策服务](application/thinking-time.ts) 并行执行策略和最短等待计时。测试可通过 [createMatch](application/session.ts) 的第四个参数替换决策服务。策略异常和返回非法操作归入 `ControllerFailure`，玩家指令被拒绝则由引擎返回失败结果。

[单机与回放](application/match.ts) 以 Session 区分空闲、本地局面、执行中和回放。执行任务持有取消信号和最近可发布的检查点。暂停在控制器调用前后生效。正常完成后提交状态、事件和指令记录，失败时回到执行前的局面。退出先使会话失效，再取消任务，防止旧结果写入新会话。

[任务边界](infrastructure/tasks.ts) 只运行环境依赖已经满足的 Effect，存储、时间、随机数、计时器和联机连接由 [基础设施服务](infrastructure/services.ts) 的 Layer 提供。控制器决策与最低等待时间并行。每个回放或房间独占一个串行队列，失败处理在释放许可前完成。取消无法撤回已经发出的消息，异步返回后还需核对会话身份和版本。

异步服务在 `runTask` 前注入，同步存储通过 `runSync` 使用同组服务，测试可以替换为内存或故障实现。联机协商失败由 `SignalFailure` 表示，关闭房间时需中断等待并关闭底层连接。中断沿用 `AbortSignal` 的原因，程序缺陷不走预期服务错误的恢复分支。

## 验证

在仓库根目录运行 `pnpm --filter @gec/web test` 检查应用逻辑，运行 `pnpm test:e2e` 验证浏览器交互。跨设备联机另见 [验证步骤](docs/multiplayer.md#验证)。
