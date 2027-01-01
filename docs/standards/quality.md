# 代码质量

## 测试归属

- 在所属工作区的 `tests/unit/` 和 `tests/integration/` 中验证包内行为。测试可以相对导入本包实现，跨包只用公开入口，开发依赖也遵守 [工作区边界](../architecture/README.md#工作区边界)。
- 需要 Web 会话、存档或联机服务的场景放在 [Web 集成测试](../../apps/web/tests/integration/)，复用 [训练对局夹具](../../apps/web/tests/fixtures/)。浏览器流程放在 [Web 端到端测试](../../apps/web/tests/e2e/)。
- 需要真实模板且跨越多个包的引擎场景放在 [根目录集成测试](../../tests/integration/)，通过 [模板查询](../../tests/fixtures/templates.ts) 按名称取牌和技能。仅供测试的引擎和内容接口通过 `@gec/engine/testing` 和 `@gec/content/testing` 导出，生产代码禁止使用。
- 根目录的 `tests/unit/` 验证仓库工具。`pnpm typecheck` 分开检查各包生产代码，再统一检查测试、编译期契约和配置。

在仓库根目录运行 `pnpm --filter @gec/engine test` 可单独运行引擎包的 Vitest 测试。替换包名即可检查其它工作区。修改引擎后还应运行 `pnpm test:integration`，覆盖根目录和 Web 应用中的对局场景。

## 测试原则

1. **类型系统**。优先通过类型系统对约束进行形式化验证。
2. **静态检查**。对类型系统无法保证的约束，优先使用 Biome、rumdl 等现成工具及其已有规则。已有规则无法覆盖时，再用 Grit 等声明式 DSL 自定义规则。只有声明式规则仍无法覆盖时，才手写 TypeScript 检查脚本。
3. **测试**。仅对前两种方式仍无法覆盖的风险补充测试。优先使用单元测试，单元测试无法覆盖时才使用集成测试，集成测试仍无法覆盖时才使用端到端测试。

新增测试前，从游戏规则、用户需求、公开契约或实际缺陷中找出独立于当前实现的依据。说明出错会影响谁，并举出已有验证发现不了、值得长期防范的错误。新增判断、正则表达式、配置项或错误分支本身不构成测试依据。

只需确认本次重命名、迁移或清理是否完成时，通过搜索、差异检查或查看生成结果一次性核对。不得仅为证明旧名称已消失或旧格式已替换而保留测试。若调用方依赖特定格式，或存在明确的兼容要求，应验证其依赖的行为。

审查断言时核对实际影响。例如，检查请求中没有密钥和检查旧标签消失可能使用同一断言，前者防止泄露，后者通常只需在迁移时核对。调整提示词排版时可以直接查看生成结果，长期测试则应验证自定义风格中的占位符原样保留、决策仍可读，换用更长的合法围栏也应通过。

编写测试时遵循以下原则。

- 新增游戏内容本身不构成新增测试的理由。通用数据校验已覆盖的约束，无需逐项编写行为测试。
- 单元测试验证独立接口，集成测试验证模块协作，端到端测试验证关键用户流程和浏览器交互。跨层使用同一场景时，各层只验证各自负责的行为。
- 每种机制用最小的代表性样例覆盖正常流程和必要的边界条件，避免逐一枚举同类非法输入。回归测试针对缺陷成因设计，仅在具体名称或历史数据会触发缺陷时保留这些细节。
- 验证公开接口和可观察结果。避免固定内部数据结构、未约定的人机策略、静态文案或非关键布局。

### 结算契约与状态迁移

- [编译期契约](../../apps/web/tests/unit/settlement-contract.ts) 由 TypeScript 检查，无需启动对局。修改公开类型时运行 `pnpm build`，同时验证类型和生产构建。现有 Biome 配置不能保证发现所有被丢弃的 Promise 或异步回调误用。
- 修改结算时，使用同一配置、种子和指令序列比较状态、合法候选和有序事件。对中断场景，从内存和 JSON 快照分别恢复，核对费用、随机数、牌的归属及下一次决策。
- 修改异步调度时，覆盖退出后晚到的结果、重复提交和失败后的可操作性。联机分别检查各座位可见信息。相关测试见 [存档与回放](../../apps/web/tests/integration/modes/record.test.ts) 和 [联机单挑](../../apps/web/tests/integration/modes/lan.test.ts)。

[有限模型](../../tests/integration/engine/registration.test.ts) 遍历双角色、单牌、单轮规则下每个可达局面的双方候选，检查无环、无死锁和终局封闭。它只覆盖该固定规则与初始条件。

[生成对局](../../tests/integration/modes/determinism.test.ts) 从固定种子生成指令，比较连续执行与每步 JSON 往返的状态、候选和有序事件。失败时按角色、种子和首个失败前缀复现。检查牌实例守恒时，预览只引用原位置，等待替换的新装备和判定帧持有的牌则要单独计入。

### 游戏内容

- 测试 DSL 接口、原子效果及其组合，重点覆盖代价校验、触发顺序和中断后的结算恢复。
- 可以用真实角色、技能或卡牌作为代表场景。仅在引入新机制、特殊实现或未覆盖的回归风险时，为具体内容编写专门测试。
- 模板引用、图鉴一致性等批量检查采用通用数据校验。

## 静态检查和格式化

使用 Biome 检查和格式化源码，使用 rumdl 检查和格式化 Markdown。

```sh
pnpm check  # 检查规则、格式、工作区边界、界面文案引用和联合分支，不写入文件
pnpm lint   # 仅检查规则
pnpm format # 写入格式化结果
```

代码和文档统一使用「其它」。运行 `pnpm check:terminology` 检查用词，运行 `pnpm format:terminology` 修复工作区文件。[用词脚本](../../scripts/terminology.ts) 跳过自身。提交时只检查暂存版本，修复后需重新暂存相应改动。

检查 [完整分派](coding.md#条件分支) 时同时运行 `pnpm typecheck` 和 `pnpm check`。TypeScript 验证 `satisfies never` 和 `Record` 映射。Biome 的 `useExhaustiveSwitchCases` 开启了 `requireExplicitCase`，即使有 `default` 也会检查缺失的 `case`。Biome 可能无法推断跨包类型，审阅时仍要确认完整分派有穷尽断言、映射键集独立于待检查的表。

如果 Biome 报告有意保留的部分匹配，先确认新增成员可以安全沿用未命中时的行为，再在对应 `switch` 上方用 `// biome-ignore lint/nursery/useExhaustiveSwitchCases: 原因` 说明理由。参见 [专用交互识别](../../apps/web/src/pages/Match/interaction/intent.ts)。没有诊断时无需抑制。

运行 `pnpm check:ui-keys` 可单独检查 [界面文案](../../apps/web/docs/ui.md#文案) 的生成类型、未使用键和 JSX 中的固定文案。[引用检查](../../scripts/check-ui-keys.ts) 收集 `text`、`rich`、`message` 的键和构建期资源引用。动态键需要保留 TypeScript 能推导出的具体键名。

[固定文案检查](../../scripts/jsx-text.ts) 检查 JSX 子内容和展示属性中的字面量，包括条件分支、模板字符串及直接展示的 `join` 分隔符。它不追踪变量来源和普通函数返回值，审阅时仍需核对间接传入的文字。

仅修改 Markdown 时运行 `pnpm check:markdown`。rumdl 一次读取仓库和工作区文档，使用 MD057 检查相对文件、目录和图片链接，使用 MD051 检查本页和跨页标题锚点。检查和格式化都包含规则与图鉴。如果格式化改变了 [生成区域](../../apps/publication/docs/publication.md#文档生成区域) 内的内容，请修正源数据或生成逻辑，再运行 `pnpm generate:docs` 重新生成。[markdown-it 脚本](../../scripts/check-markdown.ts) 另行查找正文中未解析的 `**`，以及段内未闭合、多余或错配的 `（）`、`【】`、`《》`、`「」`、`『』` 和 `“”`。代码、链接目标和 HTML 中的括号不参与检查。

加粗链接后紧跟汉字时，把加粗标记放进链接文字中，例如 `[**界面**](ui.md)用 React 组织组件`。要展示字面星号，请转义或使用行内代码。

界面布局使用 Grit 检查。[emotion-selectors](../../scripts/biome/emotion-selectors.grit) 禁止用 `:first-child`、`:nth-child` 等位置选择器，[viewport-media](../../scripts/biome/viewport-media.grit) 禁止按物理视口宽高断点排版，[viewport-sizing](../../scripts/biome/viewport-sizing.grit) 禁止在公共样式外手写弹窗或物理视口尺寸计算。

[component-boundaries](../../scripts/biome/component-boundaries.grit) 按组件名检查直接传入的 `css`、`className`、`style` 和 `styled(组件)`，并检查直接覆盖图标按钮或快捷键提示行的常见样式。新增或重命名公共组件时，同步更新规则中的名称和 [编译期契约](../../apps/web/tests/unit/component-contract.tsx)。别名和动态写法按 [组件接口与验收](../../apps/web/docs/ui.md#组件接口与验收) 审阅。

[choice-field](../../scripts/biome/choice-field.grit) 要求通过 [choiceField](../../apps/web/src/shared/styles/choiceField.ts) 设置下拉框样式，检查样式键和直接 DOM 查询中的下拉框角色选择器及通用的 `button svg` 选择器。参数和选项约束见 [Choice 编译期契约](../../apps/web/tests/unit/choice-contract.tsx)。

[help-tip](../../scripts/biome/help-tip.grit) 检查直接覆盖或查询帮助按钮和提示框的常见选择器。普通详情框与帮助浮层共用 `tooltip` 角色，样式只针对普通详情框时用 `:not([popover])` 限定范围。帮助提示的参数限制见 [编译期契约](../../apps/web/tests/unit/help-tip-contract.tsx)。

[observe-layout](../../scripts/biome/observe-layout.grit) 要求通过 [observeLayout](../../apps/web/src/shared/layout/observeLayout.ts) 监听尺寸变化，首帧与后续更新共用一个测量函数。尺寸监听和下拉字段样式的 [编译期契约](../../apps/web/tests/unit/ui-contract.ts) 由 `pnpm typecheck` 验证。

端到端测试通过 [geometry](../../apps/web/tests/e2e/geometry.ts) 中的类型化辅助函数读取几何信息：屏幕边界框与抵消舞台旋转后的逻辑尺寸是不同类型，原始 `boundingBox()` 或 `getBoundingClientRect()` 不能直接传入逻辑尺寸计算。精确布局契约和受平台字体排版影响的内容宽度使用其中不同的 `tolerance`，避免把字体宽度舍入误差当作尺寸偏差。[test-geometry.grit](../../scripts/biome/test-geometry.grit) 禁止在 `*.spec.ts` 中直接调用这两个原始测量接口，[编译期契约](../../apps/web/tests/unit/geometry-contract.ts) 由 `pnpm typecheck` 验证。

用 `pnpm exec rumdl fmt .` 格式化 Markdown，可将 `.` 换成文件或目录路径。格式化后仍有错误时，按提示手动修正并复查。rumdl 的规则和排除范围见 [配置](../../.rumdl.toml)。

Lefthook 在提交 Markdown 时运行完整文档检查，避免仅检查改动文件时漏掉跨页锚点。CI 运行 `pnpm check` 检查整个项目。

## 单元测试

使用 Vitest 进行单元测试：

```sh
pnpm test:unit
```

- [引擎查询](../../packages/engine/tests/unit/query.test.ts) 验证规则条件，[自动响应](../../packages/dsl/tests/unit/responses.test.ts) 验证 DSL 对取消效果的限制。
- 内容测试核对 [图鉴与模板](../../packages/data/tests/unit/archives.test.ts)，验证 [不同附着顺序下的元素反应](../../packages/content/tests/unit/reactions.test.ts)。

## 集成测试

使用 Vitest 进行集成测试：

```sh
pnpm test:integration
```

- 引擎测试覆盖 [规则注册与响应恢复](../../tests/integration/engine/registration.test.ts)、原子效果和 [技能交互](../../tests/integration/engine/dsl/)。
- [引擎结算](../../apps/web/tests/integration/engine/settlement.test.ts) 验证回合推进和关键效果的结算顺序。
- [训练对局](../../apps/web/tests/integration/modes/training.test.ts) 验证角色能击败木桩。[模式胜负](../../apps/web/tests/integration/modes/outcomes.test.ts) 通过完整对局和构造局面检查单挑、弑神、身份和国战的阵营胜负、投降、议和与平局。
- [房间排座](../../apps/web/tests/integration/modes/room.test.ts) 验证随机排座和一人控制多个座位时的人机分配。
- **国战开局（待复验）**。[规则](../user/rules.md#国战模式开始) 要求四个势力，目前只有蒙德、璃月、稻妻的【原神】角色能组成同势力双将。[开局逻辑](../../packages/content/src/mode-setup.ts) 因此只使用这三个势力。第四个势力可用后，验证开局能选取四个势力、候选只来自入选势力且主副将同属一个势力。

## 端到端测试

使用 Playwright 进行端到端测试：

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

- [主菜单](../../apps/web/tests/e2e/main-menu.spec.ts) 检查返回大厅后是否保留所选模式。
- [训练对局](../../apps/web/tests/e2e/training.spec.ts) 覆盖选角、出牌和结算。界面交互还需验证技能使用和结算后返回。
- [分牌交互](../../apps/web/tests/e2e/training-distribution.spec.ts) 检查不同输入方式能否继续同一份草稿。[对局布局](../../apps/web/tests/e2e/match-layout.spec.ts) 和 [触屏操作](../../apps/web/tests/e2e/match-touch.spec.ts) 分别检查排版和触摸操作。
- [模型服务](../../apps/web/tests/e2e/llm-services.spec.ts)、[浏览器模型](../../apps/web/tests/e2e/llm-bot.spec.ts) 和 [模型工作台](../../apps/web/tests/e2e/llm-workbench.spec.ts) 共用 [模型准备步骤](../../apps/web/tests/e2e/llm-setup.ts)。
- [存档与回放](../../apps/web/tests/e2e/records.spec.ts) 覆盖等待响应时刷新续局、导入导出、暂停人机和回放控制。
- [联机单挑](../../apps/web/tests/e2e/lan.spec.ts) 通过两个页面验证信令交换、回合外响应和双方结算。跨设备连接和相机扫码另按 [联机验证](../../apps/web/docs/multiplayer.md#验证) 实测。

## 首屏性能测试

修改主菜单、启动依赖或资源加载策略后，可在项目根目录单独运行移动端 Lighthouse 测试。首次使用时按 [端到端测试](#端到端测试) 安装 Chromium。

```sh
pnpm test:performance
```

命令构建生产版本并启动本地预览。每轮使用新的浏览器配置访问主菜单，避免存档、偏好设置和离线缓存影响冷启动。测试连续运行三轮，对每项指标分别取中位数。任一指标超出 [性能预算](../../scripts/performance.ts)、采集失败或主菜单未显示，命令都会以非零状态退出。

在 `test-results/performance/` 查看三轮 HTML 和 JSON 报告及汇总文件 `summary.json`。若首屏传输量增长，先对比报告中的网络请求，检查是否提前加载了对局模块。若传输量稳定但耗时波动，可在机器空闲时复测。

在 GitHub Actions 中手动运行 [Performance](../../.github/workflows/performance.yml) 后，可下载 `lighthouse` 产物。该工作流独立于常规构建和端到端测试。
