# 架构

本项目采用纯前端 Web 架构，所有游戏逻辑均在浏览器中运行。构建后生成静态资源，通过静态网站托管服务进行部署，访问 URL 即可游玩。

完整技术栈见 [techstack.md](techstack.md)。

## 设计目标

架构设计应遵循以下原则：

- 轻量部署：支持静态网站托管，无需安装客户端或维护服务器。
- 逻辑分离：界面表现、游戏规则和数据内容互相解耦。
- 数据驱动：通过独立的内容定义管理卡牌、角色和技能。
- 确定性：相同初始状态、随机种子和操作序列产生相同的游戏结果。
- 可扩展性：支持新增角色、卡牌、游戏模式及玩家控制方式。
- 可测试性：游戏引擎可脱离浏览器界面独立运行和测试。

## 系统架构

采用模块化分层架构，各层职责如下：

| 层级           | 职责                                   |
| -------------- | -------------------------------------- |
| Presentation   | 界面、文档、交互、动画                 |
| Application    | 对局管理、状态订阅、控制器调度         |
| Engine         | 游戏规则、状态转换及效果结算           |
| Content        | 卡牌、角色、技能、元素、状态、积分     |
| Controller     | 本地玩家、远程玩家和人工智能的操作决策 |
| Infrastructure | 本地存储、网络通信及异步运算           |

具体架构见：

- 游戏引擎 [engine.md](engine.md)
- 游戏内容 [content.md](content.md)
- 游戏消息 [message.md](message.md)
- 游戏存储 [store.md](store.md)
- 玩家控制器 [controller.md](controller.md)
- 多人联机 [multiplayer.md](multiplayer.md)
- 人工智能 [ai.md](ai.md)

## 对局边界

[统一对局结算入口](../proposals/统一对局结算入口.md)已完成。应用层等待引擎返回本步状态和有序事件，再决定是否请求控制器。回放直接执行记录中的指令。联机由房主校验操作，按座位投影可见信息。控制器和视图不能直接修改权威状态。

[类型化对局状态机与结算架构](../proposals/类型化对局状态机与结算架构.md)是待评审的演进方案。现有引擎仍使用可变结算上下文、结算栈和 Promise。具体实现见[游戏引擎](engine.md)。

## 目录结构

采用单仓库模块化目录结构：

```txt
public/         静态资源
docs/           文档
  dev/            开发者文档
  proposals/      设计提案与决策记录
  user/           用户文档
data/           游戏数据
  modes/          游戏模式定义
  runtime/        对局状态、结算帧和消息类型
  templates/      游戏内容模板
src/            源代码
  engine/         游戏引擎
    index.ts        对局入口与回合推进
    core.ts         结算上下文
    dsl.ts          DSL 上下文与原子操作
  content/        游戏内容
  controllers/    玩家控制器
  application/    对局管理
  ui/             用户界面
tests/            测试
  unit/             单元测试
  integration/      集成测试
  e2e/              端到端测试
  fixtures/         测试共用场景与数据
```

更详细的目录结构见：

- 玩家控制器 [controller.md](controller.md)
- 游戏内容 [content.md](content.md)
- 用户界面 [ui.md](ui.md)
- 测试 [quality.md](quality.md)
