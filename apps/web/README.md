# Web 游戏

`@gec/web` 在浏览器中运行游戏。从仓库根目录运行 `pnpm dev` 启动开发服务器，运行 `pnpm build` 检查类型并生成静态站点。

## 模块与入口

- [界面入口](src/app/main.tsx) 加载存档并启动应用。修改组件和页面时查阅 [界面设计](docs/ui.md)、[面板布局](docs/panels.md) 和 [键盘和手柄控制](docs/controls.md)。
- [会话](src/game/execution/session.ts) 向 [`@gec/controllers`](../../packages/controllers/README.md) 请求操作，由 [`@gec/engine`](../../packages/engine/README.md#公开入口) 校验并结算。
- [高级人机](src/game/ai/) 支持单独启用或同时启用 LLM 和 [MCTS](../../packages/ai/docs/ai.md#mcts-人机)，在房间中按座位选择。见 [调整决策模板](../../packages/ai/docs/ai.md#调整决策模板) 和 [排查降档与回退](../../packages/ai/docs/ai.md#排查降档与回退)。
- [存储](docs/store.md) 说明快照、回放和导入校验。读档后出现差异时，按 [验证存档与回放](docs/store.md#验证存档与回放) 复现。
- [多人联机](docs/multiplayer.md) 说明房主如何调度对局并向各座位发送可见信息。新增对局记录或操作提示时，按 [新增消息](../../packages/engine/docs/message.md#新增消息) 核对文案和可见范围。

## 分层与依赖

[应用入口](src/app/main.tsx) 组装浏览器输入、语言资源和存档订阅。[根组件](src/app/App.tsx) 选择场景并安排弹层。销毁时停止订阅，卸载组件并退出会话。开发时重新加载入口也走这条清理路径。

| 目录                      | 修改入口                                           | 允许依赖                   |
| ------------------------- | -------------------------------------------------- | -------------------------- |
| [app](src/app/)           | 启动、场景、全局导航和跨流程回调                   | 页面、功能、游戏和通用能力 |
| [pages](src/pages/)       | 主菜单、大厅、联机协商、对局、记录                 | 功能、游戏和通用能力       |
| [features](src/features/) | 房间与选角、会话、存档、设置、图鉴和关于           | 游戏和通用能力             |
| [game](src/game/)         | 执行、记录格式、座位视角、人机与搜索线程、游戏展示 | 通用能力                   |
| [shared](src/shared/)     | 控件、输入、布局、样式、文案工具和任务运行         | 其它通用能力               |

同级页面通过场景交接，独立功能由应用或页面组合。模块外通过具名操作和只读查询协作。单机、联机和回放共用一个牌桌，只有一个来源可以发布当前画面，因此由同一个 [会话](src/features/session/store.ts) 协调切换。[操作能力](src/features/session/controls.ts) 区分实时操作、观察和回放。界面通过 [会话入口](src/features/session/index.ts) 按场景订阅。牌桌使用 `useTableControls` 获取当前模式的操作，训练牌堆使用 `usePileMove` 获取可用的移牌命令。页面保留选牌和确认草稿，测试可通过 `createSession` 构造独立会话。

### 修改与验证入口

- 调整忙碌或暂停条件时，检查 [操作能力](src/features/session/controls.ts) 和执行入口。用 [记录测试](tests/integration/modes/record.test.ts) 验证切换后旧操作失效，用 [训练牌堆测试](tests/e2e/training-piles.spec.ts) 核对移牌交互。
- 结束出牌的可用条件由 [endPlay](src/pages/Match/interaction/endPlay.ts) 判断，按钮和导航共用交互命令。用 [交互测试](tests/unit/controls.test.ts) 核对过期决策，用 [设备测试](tests/e2e/training-controls.spec.ts) 核对按键和提示。
- [联机房间](src/features/session/multiplayer/room.ts) 校验版本和提交序号，通过 `connectRoom` 发布座位可见帧。退出使旧接收端失效。[联机测试](tests/integration/modes/lan.test.ts) 可直接投递晚到结果，检查新会话与存档。
- [播放器](src/features/session/replay/player.ts) 独占迭代器、事件前缀和跳转队列。调整跳转行为时，用 [记录测试](tests/integration/modes/record.test.ts) 比较相同座位和进度的局面，无需启动联机或人机。

## 会话与任务

[决策服务](src/game/execution/thinking-time.ts) 并行执行策略和最短等待计时。测试可通过 [createMatch](src/game/execution/session.ts) 的第四个参数替换决策服务。策略异常和返回非法操作归入 `ControllerFailure`，玩家指令被拒绝则由引擎返回失败结果。

[会话协调者](src/features/session/store.ts) 独占当前牌桌的发布权。每个 `createSession` 实例分别管理来源、任务和检查点订阅。界面按场景获取操作，执行时还要核对当前局面、决策或回放进度，避免旧回调作用于新对局。

- **开局、续局与提交**。[本地执行](src/features/session/local.ts) 按顺序收集事件和指令。协调者先登记任务，再发布忙碌状态。中途发布画面前先记录可恢复进度，完成时先接收本地局面，再解除忙碌。指令被拒绝时保留原局面，执行异常时释放人机资源并回滚整段推进。
- **暂停与恢复**。暂停时取消正在等待的人机决策，恢复时更换取消信号并唤醒任务，按当前局面重新请求。即使旧控制器忽略取消信号，它的结果也不能提交。用 [响应测试](tests/integration/modes/responses.test.ts) 核对晚到结果、回滚和两个会话的隔离。
- **保存**。[检查点条件](src/features/session/checkpoint.ts) 在忙碌结束或牌桌变化后检查稳定快照。暂停、回放、出错或没有本地快照时不通知 [存档订阅方](src/app/trackMatches.ts)。暂停中的手动保存可以读取任务最近的可恢复进度。
- **退出与切换**。先使旧来源失效，再释放人机资源、取消并唤醒旧任务或关闭播放器。[联机接收端](src/features/session/multiplayer/receiver.ts) 同时核对连接信号和来源身份。回放由 [播放器](src/features/session/replay/player.ts) 串行定位，协调者只接收当前播放器的结果。

LLM 会话和 MCTS 搜索线程按局、按座位隔离。玩家接管队友时释放该座位的资源，其它座位继续使用原有会话或线程。整段推进回滚时释放本局的人机资源，后续决策从恢复的局面重新开始。结算和退出时释放全部资源。

续局时按当前设备的配置 [检查人机是否可用](src/game/room.ts)。缺少模型配置、禁用策略或浏览器不支持搜索时，可以取消续局并重新配置，也可以确认将不可用的座位改为基础人机。远程密钥不随存档迁移，已应用的密钥若被服务拒绝，本次决策回退，下一次仍尝试调用模型。[回放](src/game/record.ts) 只执行已记录的指令，不请求模型或启动搜索。相关验证见 [存档与回放测试](tests/integration/modes/record.test.ts)、[LLM 续局测试](tests/e2e/llm-bot.spec.ts) 和 [MCTS 续局测试](tests/e2e/mcts-bot.spec.ts)。

[任务边界](src/shared/runtime/tasks.ts) 只运行环境依赖已经满足的 Effect，存储、时间、随机数、计时器和联机连接由 [基础设施服务](src/shared/runtime/services.ts) 的 Layer 提供。每个回放或房间独占一个串行队列，失败处理在释放许可前完成。取消无法撤回已经发出的消息，异步返回后还需核对会话身份和版本。

异步服务在 `runTask` 前注入，同步存储通过 `runSync` 使用同组服务，测试可以替换为内存或故障实现。联机协商失败由 `SignalFailure` 表示，关闭房间时需中断等待并关闭底层连接。中断沿用 `AbortSignal` 的原因，程序缺陷不走预期服务错误的恢复分支。

## 验证

在仓库根目录运行 `pnpm --filter @gec/web test` 检查应用逻辑，运行 `pnpm test:e2e` 验证浏览器交互。跨设备联机另见 [验证步骤](docs/multiplayer.md#验证)。

### 人机评测

[评测夹具](tests/fixtures/evaluation.ts) 与正式对局共用 [单步执行](src/game/execution/execution.ts) 的座位可见请求和引擎校验。所有座位都通过决策服务调用控制器，关闭界面最短等待。开局仍需按模式指定本地座位，计分按参测座位的终局阵营与胜方比较。另有通关条件的剧情关卡不适用这种计分。

在 [模式集成测试](tests/integration/modes/) 中调用 `evaluate`，每个种子依次轮换指定座位，每局只有一个座位使用参测策略，其它座位使用对手策略。工厂按局、按座位调用，有记忆的控制器应在工厂内创建独立上下文。更换模式或角色组合时单独运行并保留开局配置。

```ts
import { decideBasic } from "@gec/ai";
import { evaluate } from "../../fixtures/evaluation";

const report = await evaluate({
  mode: "单挑模式",
  setup: {
    座位: [
      { character: "琴", local: true },
      { character: "琴", local: false },
    ],
  },
  candidate: () => decideBasic,
  opponent: () => decideBasic,
  seeds: [1, 17, 42],
  seats: [0, 1],
  maxDecisions: 500,
});
```

报告按全部决策、己方回合和回合外响应统计平均耗时、中位数、P90、P95（毫秒）和严格小于 30 秒的次数。平局计入胜率分母。决策上限按全桌合计，超限、非法操作或取消会中止评测。需要复查单局时调用 `playTrial`，通过 `onSample` 取得参测座位的可见请求、已接受的操作及决策耗时。样本包含手牌，不应跨座位传给控制器。

运行 `pnpm exec vitest run apps/web/tests/integration/modes/evaluation.test.ts` 验证计分、可见信息和取消行为。

两种评测都按命令行选项、环境变量、默认值的顺序取值。运行 `pnpm evaluate:llm --help` 或 `pnpm evaluate:mcts --help` 查看参数表。环境变量分别以 `LLM_` 或 `MCTS_` 开头，选项名转为大写并用下划线替换连字符，例如 `LLM_DECISION_SECONDS`。布尔值支持 `1`、`0`、`true`、`false`。用 `--no-details` 可覆盖环境中启用的明细输出。

两种评测的 `progress.jsonl` 都记录开局和结算。`--progress game` 默认只报告每局进度，`round` 追加每轮首次决策，`decision` 追加双方每次决策。

#### 单挑 LLM 对战

在仓库根目录运行 [评测脚本](../../scripts/evaluate-llm.ts)。指定模型服务后，默认与房间的基础人机进行两局迪卢克单挑，种子为 42。每个角色、每个种子都交换一次座位。总局数必须能被角色数的两倍整除。种子控制起手牌和牌堆，候选顺序与模型回复仍可能变化。

```sh
pnpm evaluate:llm --preset ollama --model qwen2.5:1.5b --context minimal --details
pnpm evaluate:llm --help
```

- **服务预设**。`--preset ollama`、`--preset deepseek` 和 `--preset openai` 直接使用 [模型工作台的预设](src/game/ai/service-presets.ts)。Ollama 需用 `--model` 指定已安装的模型。远程预设可用同一参数覆盖默认模型。密钥从环境变量 `LLM_API_KEY` 读取。远程会发送参测座位可见的局面，长局可能产生大量付费请求。
- **自定义服务**。使用 `--base` 和 `--model` 指定 Chat Completions 基础地址和模型。本机回环地址不发送密钥，远程地址必须使用 HTTPS。默认使用 `json_schema`，可用 `--response-format json_object` 切换。命令行指定地址或预设时会覆盖环境中的另一种配置。
- **生成参数**。`--temperature` 接受 0 到 2，`--token-limit` 接受正整数，`--effort` 仅接受当前预设支持的思考强度。省略时由服务决定。
- **对战风格**。可用 `--style` 指定内置对战风格，或用 `--custom-style "优先保存手牌"` 直接设置自定义对战风格。自定义文本会随配置保存，勿填入密钥。
- **对局**。两种评测共用对手选项。`--opponent basic` 使用房间里的基础人机，`--opponent light` 使用不进行推演的启发式策略。评测时启用 [对局记忆](../../packages/ai/docs/ai.md#对局记忆)，交换先后手时清空记录，可调整 [上下文档位](../../packages/ai/docs/ai.md#上下文管理)。终端仅统计至少采用一次模型操作的对局胜率。服务报告缓存命中量时，终端单独列出输入中命中的 Token 数。
- **时限**。`--decision-seconds` 默认 30 秒，超时只回退当前决策。`--timeout-seconds` 默认 3600 秒，`--max-decisions` 默认每局全桌 20000 次。整轮超时或单局决策超限会中止评测，保留已完成对局，不将未完成对局算作平局。

每次运行在 `test-results/llm/run-*` 下写入 `config.json` 和逐局的 `games.jsonl`。用 `--output` 更换根目录。`--details` 另写 `decisions.jsonl`，记录参测座位的决策阶段、耗时、结果、档位、历史条数和用量，不记录密钥、提示词或回复正文。

整轮完成后查看 `report.json` 的 `total`、`byCharacter` 和 `bySeat`。座位 0 先手，1 后手。总胜率按全部对局计算，`withModel` 只统计至少采用一次模型操作的对局，`fallbackOnly` 记录全部非唯一决策都由基础人机接手的局数。

| 字段                                              | 含义                                                                                          |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `model.requests`、`model.success`、`model.forced` | 模型调用、实际采用模型操作、无需调用的唯一操作次数                                            |
| `model.legalRate`                                 | 采用的回复数除以收到的文本回复数，含非法回复，不含超时和未收到文本的请求。没有回复时为 `null` |
| `model.fallbacks`                                 | 回退总次数，按超时、非法回复、调用失败和不可用拆分                                            |
| `model.latency`                                   | 实际调用模型的决策耗时，含回退，`medianMs` 和 `p95Ms` 分别为中位数和 P95                      |
| `model.usage`                                     | 服务上报的用量，`cachedInput` 是输入中命中缓存的部分。某项有缺失时省略该项总量                |

#### 单挑 MCTS 对战

在仓库根目录运行 `pnpm evaluate:mcts`。[对战评测](../../scripts/evaluate-mcts.ts) 默认使用种子 100 至 124，分别进行琴对琴、迪卢克对迪卢克。每个角色、每个种子进行两局，保持两座位的起手牌和牌堆顺序不变，只交换 MCTS 与基础人机的座位，共 100 局。[常规集成测试](tests/integration/modes/mcts-match.test.ts) 只用一个种子轮换座位，验证流程。

`--games` 是总局数，必须能被角色数乘以 2 整除。`--character` 接受逗号分隔的角色名。每个角色从 `--seed` 指定的种子开始递增，每个种子交换一次座位。

```sh
pnpm evaluate:mcts --character 琴 --seed 100 --games 2 --progress round
pnpm evaluate:mcts --iterations 12 --depth 5 --opponent light --details
```

`--max-decisions` 设置单局决策上限，默认为 20000。`--win-rate` 指定 0 到 1 之间的自定义胜率目标，汇总报告用 `targetMet` 标明是否达到目标。`accepted` 仍按基础人机对手和 75% 胜率判定。

默认对手使用房间的基础人机。将 `MCTS_OPPONENT` 设为 `light` 可单独对照轻量策略，这组结果不参与验收。每次搜索默认迭代 12 次，每次迭代最多搜索 5 层，唯一的强制响应和估值前补完的响应另计。可用环境变量 `MCTS_ITERATIONS` 和 `MCTS_DEPTH` 分别调整这两项正整数预算。比较预算时每次只改一项，保持种子、角色和运行环境一致。

[评测入口](../../scripts/evaluate-mcts.ts) 默认给整轮一小时，可在启动前用 `MCTS_TIMEOUT_SECONDS` 指定总秒数。时限涵盖启动、所有角色和种子，不会随换局重新计算。到时由父进程终止评测，不将部分结果计为通过。

用 `--output` 指定结果根目录。每次运行默认写入独立的 `test-results/mcts/run-*` 目录。默认在每局开始时输出一行，显示局序号、角色、种子和 MCTS 先后手。用 `pnpm evaluate:mcts --progress round` 追加每轮首次决策的提示，或用 `pnpm evaluate:mcts --progress decision` 显示每次决策。显式指定 `--progress game` 可使用默认粒度。进度只在对应事件发生时更新。

`progress.jsonl` 保存开局、结算和所选粒度的进度，`games.jsonl` 逐局保存结果和耗时。终端最后显示胜平负、胜率和验收结果。`reports.jsonl` 按角色分别给出同角色对局的战绩与耗时，以及双方推演的引擎推进次数、完成的搜索迭代数、超时率和回退原因，最后一份汇总总体、先后手和各角色的胜率。查看最后一份报告的 `accepted` 可判断总体战绩是否达到脚本的默认标准。脚本正常退出仅表示评测完成。将环境变量 `MCTS_DETAILS` 设为 `1` 可同时输出逐局数据。达到决策上限会中止整组评测，不将未结束的对局算成平局。

| 统计字段                 | 含义                                           |
| ------------------------ | ---------------------------------------------- |
| `search`、`iterations`   | 实际使用搜索的决策数、完成的迭代总数           |
| `different`              | 搜索结果与相同请求下基础人机所选操作不同的次数 |
| `forced`                 | 只有一个候选且无需选牌，直接执行的次数         |
| `answer`                 | 由基础人机处理的询问次数，包含己方回合内的询问 |
| `unavailable`、`timeout` | 无法还原局面、超时未完成任何迭代而回退的次数   |

解读战绩时请同时检查 [搜索策略的适用范围](../../packages/ai/docs/ai.md#mcts-人机)。同角色对战可以排除双方角色强度和克制关系的差异。各角色的结果仍应分别解读。
