# 重新设计 Web 文案键与翻译接口

## 从一次改文案看现有问题

假设要把主菜单上的「继续对局」改成「继续上次对局」。现在 [主菜单](../../apps/web/src/pages/MainMenu/index.tsx)、[暂停面板](../../apps/web/src/pages/Match/PausePanel.tsx) 和 [应用内对话框](../../apps/web/src/app/App.tsx) 都引用 `match.continue`。直接修改译文会让正在进行的对局也显示「上次」。即使把 JSON 全部搬到一起，开发者仍得读三个调用点才能判断能否改动。

建议以**可以独立修改和翻译的一条完整表达**为单位，重新为所有固定文案分配键。先按调用意图拆分和合并，再由键决定资源位置。旧键只用于迁移核对，不要求保留拼写或层级。第一批重构保持玩家看到的文字和操作行为不变。

## 一套键如何命名

先确定玩家正在操作的对象，再确定这句话在表达什么。键由点分隔，各段用英文小驼峰。首段选稳定的概念，末段标明表达用途，中间按需细分。例如联机总标题用 `multiplayer.title`，恢复对局用 `match.resume.action`，取消换座邀请用 `multiplayer.seatSwap.invitation.cancel.action`。页面目录、组件层级和词数都不决定深度。

| 概念                         | 归属与边界                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| `app`                        | 应用本身，包括产品信息、安装、更新、偏好设置与输入控制                             |
| `navigation`                 | 前往目标位置的操作。目标页面自身的标题归对应概念                                   |
| `mode`                       | 各玩法独有的表达。训练、故事、身份等模式在这一层地位相同                           |
| `setup`                      | 开局前配置座位、控制者、出战角色和初始资源                                         |
| `multiplayer`                | 连接、房间、邀请与换座等多人协作行为。只有依赖局域网的连接步骤才进一步区分连接方式 |
| `match`                      | 正在进行的对局，包括行动、决策提示、结算事件与暂停恢复                             |
| `history`                    | 已保存的对局数据，包括存档恢复、记录管理和回放控制                                 |
| `character`、`card`、`rules` | 角色和卡牌的检索、展示及规则术语。实体名称与描述从内容数据读取                     |
| `reference`                  | 阅读规则、浏览图鉴、检索目录等查阅操作                                             |
| `shared`                     | 不带具体业务对象的通用操作，例如关闭对话框                                         |

新增路径时先做两项判断。

1. 换个入口或玩法后，这句话的含义是否保持不变？例如筛选角色始终按势力过滤，归 `character.filter.faction`。选择谁作为人机的出战角色涉及开局配置，归 `setup.character`。即使目前只有训练模式用到，也按含义归类。
2. 中间层是否区分了真实对象或约束？例如 `history.replay.play.action` 与 `history.save.resume.action` 操作不同的数据。若去掉某段仍能准确定位含义，就省去该段。避免用页面名、设备、组件类型或 `text` 填充路径。

| 末段                                 | 使用条件                                     |
| ------------------------------------ | -------------------------------------------- |
| `name`、`title`、`label`             | 概念名称、页面或对话框标题、字段或数值的标注 |
| `action`、`option`                   | 执行操作的文案、供玩家选择的候选项           |
| `description`、`hint`、`placeholder` | 说明、操作提示、输入示例                     |
| `prompt`、`event`                    | 等待玩家响应的完整提示、已经发生的事件记录   |
| `status`、`error`                    | 当前状态、失败原因或恢复指引                 |
| `accessibleName`                     | 可见文字不足以独立说明控件用途时的无障碍名称 |

当前按组件分组的方式很容易找到同一页面的所有文字，但组件拆分会改变归属。按中文原句作键又会让润色牵动调用代码。建议采用语义键，另由引用检查输出每个键的调用位置，供按页面审阅。

## 如何决定拆分与复用

审阅每组调用时，尝试只改其中一处的措辞。若另一处也应该跟着改，且参数、语气和表达用途相同，就共用一个键。否则分配独立键。以下映射按调用位置区分，同一个旧键可以出现多次。

| 现有引用与场景                            | 建议新键                                                               | 设计依据                                               |
| ----------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| 主菜单 `match.continue`                   | `history.save.resume.action`                                           | 从存档继续，按钮文字和同义的无障碍名称共用             |
| 暂停面板 `match.continue`                 | `match.resume.action`                                                  | 返回正在进行的对局，应用对话框中相同的恢复操作也用此键 |
| 主菜单 `lan.title`                        | `navigation.openMultiplayer.action`                                    | 入口可独立改为「进入联机大厅」                         |
| 联机页与页眉 `lan.title`                  | `multiplayer.title`                                                    | 同一页面标题在两个位置保持一致                         |
| `records.confirm`、`records.confirmClear` | `history.record.delete.confirm.action`、`history.clear.confirm.action` | 区分删除一条和清空全部                                 |
| `records.confirmName`                     | `history.record.rename.action`                                         | 当前显示「确定」，含义由重命名表单决定                 |
| `training:handCount`                      | `setup.initialHand.seat.label`                                         | 座位编号是参数，标题与无障碍名称共用                   |
| `ui.match.deck`                           | `match.drawPile.label`                                                 | 牌堆数量和强调标记属于整条表达                         |
| `messages.events.attached`                | `match.element.attached.event`                                         | 角色和元素的位置由译文决定                             |
| `messages.prompts.chooseSkillTarget`      | `match.skill.chooseTarget.prompt`                                      | 玩家响应提示与结算记录分开                             |

没有业务含义的通用「取消」可用 `shared.cancel.action`。取消换座邀请会改变联机状态，使用 `multiplayer.seatSwap.invitation.cancel.action`。不为桌面、移动端或无障碍属性机械复制一套键。只有表达确实不同才拆分，例如仅显示图标的按钮需要带座位号的完整名称。

## 拆解训练设置的全部文案

训练设置已取消独立命名空间，资源归入 [各领域 JSON](../../apps/web/src/locales/zh-CN/)。按 [实际调用](../../apps/web/src/pages/Lobby/TrainingSetup.tsx) 逐条归类，表中旧键省略命名空间。同一行的旧键与新键按顺序对应。

| 旧键                           | 新键                                                                                     | 归属依据                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `faction`、`allFactions`       | `character.filter.faction.label`、`character.filter.faction.all.option`                  | 势力筛选及不限势力选项                           |
| `vision`、`allVisions`         | `character.filter.vision.label`、`character.filter.vision.all.option`                    | 神之眼属性筛选及不限属性选项                     |
| `search`、`empty`              | `character.search.label`、`character.search.noResults.status`                            | 搜索角色和无匹配结果                             |
| `seatCharacter`                | `setup.seat.character.label`                                                             | 用占位者和角色名描述座位                         |
| `choosePlayer`、`chooseBot`    | `setup.character.chooseForPlayer.action`、`setup.character.chooseForBot.action`          | 区分为谁选角                                     |
| `handLabel`、`handCount`       | `setup.initialHand.label`、`setup.initialHand.seat.label`                                | 紧凑标签与包含座位号的完整标签                   |
| `increaseHand`、`decreaseHand` | `setup.initialHand.increase.accessibleName`、`setup.initialHand.decrease.accessibleName` | 加减按钮的无障碍名称                             |
| `invalidHands`                 | `mode.training.initialHand.error`                                                        | 明确提到「双方合计」和牌堆上限，多人设置未必适用 |
| `start`                        | `mode.training.start.action`                                                             | 「开始训练」直接指明玩法                         |

`training` 仅在具体玩法的语义需要时作为模式标识出现。其它模式如有专属开局动作，沿用 `mode.<模式标识>.start.action`。若多个模式都显示「开始对局」且行为一致，直接共用 `setup.start.action`。[训练模式名称](../../packages/data/src/modes/训练模式.ts) 继续取自模式数据，避免在译文中重复维护。

## 资源与类型契约

建议将 Web 维护的固定译文集中在 `apps/web/src/locales/<语言>/<领域>.json`。文件内按实际概念层级嵌套。例如 `zh-CN/setup.json` 中的 `initialHand.seat.label` 对应完整键 `setup.initialHand.seat.label`。领域名由文件名提供一次。去掉现有 `ui.` 隐式前缀、训练专属命名空间和消息专属调用路径。i18next 的命名空间由适配层管理。

以基准语言 JSON 模板生成键、插值参数类型和富文本插槽。普通插值 `{{name}}` 生成 `string` 参数，`{{count, number}}` 生成 `number` 参数并使用 i18next 原生数字格式化。参数名与类型都由模板提供。

~~~ts
text(t, "history.save.resume.action")
text(t, "setup.initialHand.seat.label", { seat: 2 })
rich(t, "match.drawPile.label", { count: 12 }, { strong: <strong /> })
~~~

- [翻译接口](../../apps/web/src/shared/i18n/translator.tsx) 按键推导参数，拒绝漏传、拼错、传错类型和给无参键传值。纯文本接口拒绝含插槽的键。富文本接口要求提供模板中的全部具名插槽，例如 `<strong>` 和 `<face/>`。
- 保留完整句子的语序和标点。数量变化由语言的复数规则选择形式，调用方只传一个逻辑键和数值。语言间核对逻辑键、插值和插槽，按各语言的复数类别校验变体。
- 闭集动态选择由枚举或联合类型映射到具体键，检查覆盖范围。把现有 [消息映射](../../apps/web/src/game/messages/message-keys.ts) 改为从消息类型映射到语义键和对应参数，解除消息类型名与译文键尾段必须同名的约束。引擎继续发出结构化消息，存档、回放和联机协议保持原有标识。
- 角色、技能和卡牌等开放集合按实体类型、稳定标识和字段查询。沿用 [游戏内容来源](../../apps/web/src/game/messages/locales/zh-CN/index.ts) 生成名称与描述，避免将任意实体标识拼进固定键或手抄游戏数据。规则和图鉴正文沿用原有发布流程。玩家输入直接作为数据传入。
- 页面标题、搜索摘要和安装清单的固定文字也从相同语言资源读取，由构建入口输出静态值。浏览器、检查脚本和 [字体生成器](从玩家可见文本生成字体分片.md) 共用纯数据入口。首屏字符取决于实际显示的文字，不能用领域名推断。

## 落地顺序与验收

界面资源、页面标题、搜索摘要和安装清单已迁移。生成类型与调用示例见 [文案规范](../../apps/web/docs/ui.md#文案)。游戏消息已试点元素附着事件，其余消息、跨语言校验和完整验收仍待处理。

1. **按调用点盘点。** 扩展 [未使用文案检查](../../scripts/check-ui-keys.ts)，收集普通调用、富文本、训练命名空间、消息映射及动态键的有限取值。另查 JSX 字面量、无障碍属性、占位符、错误提示和构建期文案。输出旧键、调用位置、实际译文、参数、拟议新键及拆分理由。先审阅多处共用和同文异义的条目。
2. **用两条流程验证设计。** 主菜单进入联机页，验证入口和标题可以独立改写。主菜单恢复存档再暂停，验证修改恢复存档的文案不会改变暂停面板，按钮的可见文字和无障碍名称仍然一致。用训练座位、牌堆数量和元素附着事件覆盖数值、富文本与结构化消息。
3. **按领域迁移。** 每批同时更新资源、调用方、动态映射和测试。一个旧键跨多个领域时，在同一批处理全部引用。允许尚未迁移的领域暂用原接口，已迁移的键直接删除，不建立长期别名。按调用场景对比迁移前后的渲染结果，包括插值顺序与无障碍名称。
4. **收口。** 删除旧清单、旧前缀和专用翻译入口。检查遗漏、重复定义、废弃键、未覆盖的消息分支及绕过翻译接口的固定文案。为错误参数、缺失插槽和动态键越界补编译期用例。运行 `pnpm typecheck`、`pnpm check`、相关消息测试与端到端测试，确认回放历史记录仍能正确显示。
5. **更新维护指南。** 将最终命名规则、资源归属和新增文案示例写入 [界面文案规范](../../apps/web/docs/ui.md#文案)，同步 [消息说明](../../packages/engine/docs/message.md) 和字体生成说明。确认临时迁移清单不再被引用后移除。

试点验收时，再选一个不同人数的模式和一个从图鉴进入的角色检索场景。检查复用初始手牌控件时能否保留通用标签而替换人数限制，复用筛选条件时是否无需引入开局设置资源。另测量嵌套资源生成类型对编辑器和检查耗时的影响。
