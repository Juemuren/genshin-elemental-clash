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

## 目录结构

采用单仓库模块化目录结构：

```txt
public/         静态资源
docs/           文档
  dev/            开发者文档
  user/           用户文档
data/           游戏数据
  modes/          游戏模式定义
src/            源代码
  engine/         游戏引擎
    core/           核心规则
    systems/        子系统
    effects/        原子效果
  content/        游戏内容定义
    cards/          卡牌定义
    characters/     角色定义
    skills/         技能定义
    elements/       元素反应定义
    statuses/       状态与积分定义
  controllers/    玩家控制器
    human/          本地玩家
    ai/             电脑玩家
    remote/         远程玩家
  application/    对局管理
  ui/             用户界面
  shared/         跨模块复用
tests/            测试
  unit/             单元测试
  integration/      集成测试
  e2e/              端到端测试
  fixtures/         测试共用场景与数据
```

更详细的目录结构见：

- 用户界面 [ui.md](ui.md)
- 测试 [quality.md](quality.md)
