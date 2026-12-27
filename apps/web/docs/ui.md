# 用户界面

跨设备的命令路由、光标、选择草稿和回归场景见 [键盘与手柄控制](controls.md)。

## 目录结构

```txt
ui/
├── components/       # 通用组件
├── hooks/            # 公共交互逻辑
├── styles/           # 公共样式
├── i18n/             # 文案资源
├── presentation/     # 展示声明
├── pages/            # 游戏场景
├── App.tsx
└── main.tsx
```

## 状态

- 单个组件的局部状态在组件中定义
- 需要跨组件复用的状态通过 Zustand 集中管理

## 组件

- 通用组件定义在 `components/` 下
- 组件的 render 写在 `index.tsx` 中，复杂交互逻辑拆分到 `hooks.ts`，复杂类型拆分到 `types.ts`，复杂样式拆分到 `styles.ts`

### 移动端旋转

舞台内的元素随舞台旋转，包括通过 `open` 显示的普通对话框。只有进入浏览器顶层的 `dialog:modal` 和 `:popover-open` 由 `App.tsx` 统一补偿旋转。组件无需自行判断屏幕方向。

单选列表使用 `Choice`，避免系统原生选择器脱离舞台方向。下拉箭头由组件绘制，宿主通过 [choiceField](../ui/styles/choiceField.ts) 调整字段尺寸、文字和配色。选项为只读的值和显示文本对，当前值与回调参数类型从选项推导。动态生成的数字范围仍由调用方保证有效。触屏测试通过检查实际选项和暂停按钮的边界框验证旋转。

## 交互

- 公共的交互逻辑定义在 `hooks/` 中

### 对局操作

- `application/interaction.ts` 根据当前决策和合法操作确定初始交互。弃牌直接进入选牌，即使同时允许议和或发动技能。
- `pages/Match/interaction.ts` 用可辨识联合类型表示当前操作。`transition` 处理选择变化，`interactionView` 从合法操作推导可选牌、目标和确认状态。取消操作回到当前决策的初始状态。
- 技能和响应共用确认入口。选牌张数必须匹配实际候选，不能假设最小值与最大值之间的所有张数都合法。多个材料池对应相同技能动作时合并，转化结果不同则先让玩家选择。
- `pages/Match/hooks.ts` 负责连接 React 和提交动作。新对局视图取代旧视图时清空草稿。牌堆分配的拖动、分槽和排序由 `Distribution` 组件管理。

## 页面

- 在 `pages/Name/` 下组合游戏场景
- 复杂场景将其子场景拆分到 `pages/Father/Child` 中
- 各面板的入口、滚动区域和最小尺寸验证记录见 [面板布局盘点](panels.md)

### 场景与导航

`App.tsx` 记录基础页面（主菜单、大厅或对局记录）。`presentation/scene.ts` 中的 `currentScene` 按回放、对局或结算、选角、基础页面的优先级判断当前场景。回放到最后一帧仍属于回放，开局后保留的选角草稿也不会让界面退回选角。

`components/AppHeader` 中的 `Navigation` 根据场景选择最右侧的操作。对局中显示暂停，选角、结算和回放显示返回。回放控制栏中的暂停只控制播放进度。

## 样式

使用 Emotion 管理样式。不允许直接编写 CSS 文件，不允许定义 CSS 类名。

公共样式：

- 设计变量 `styles/tokens.ts`，集中定义可复用的排版、间距、圆角和阴影
- 主题颜色 `styles/theme.ts`，集中定义基于调色板派生的语义化颜色
- 布局契约 `styles/contracts.ts`，集中声明各面板的最小宽度、正文行数、固定操作区和空间不足时的退化方式，并由此生成容器查询
- 全局样式 `styles/global.tsx`，应尽量保持精简
- 可复用样式片段 `styles/mixins.ts`

组件样式：

- 组件的局部样式优先内聚，有复用需求再进行抽象
- 顶层弹窗使用 [`dialogLayout`](../ui/styles/mixins.ts) 按逻辑视口限制尺寸。需要固定标题或操作区时选择 `scroll: "body"`，将固定部分与 [`scrollBody`](../ui/styles/mixins.ts) 并列。[静态检查](../../../scripts/biome/scroll-region.grit) 禁用吸顶定位，避免正文从标题与容器之间的留白露出。允许标题和内容一起滚动时选择 `scroll: "dialog"`。内容高度弹窗由 `fit-content` 收缩到内容高度；不要自行写 `height: auto`，顶层对话框会撑满 `max-height` 并拉伸内部网格行
- 组件优先根据容器的可用空间调整布局。使用 `container-type: size` 时，由父布局确定容器宽高，避免依赖子元素撑开容器
- 需要在脚本中按容器尺寸切换布局时，在 `useLayoutEffect` 中调用 [observeLayout](../ui/hooks/observeLayout.ts)，首帧和尺寸变化时读取同一布局尺寸。舞台旋转会交换 `getBoundingClientRect()` 返回的屏幕宽高，不能用它判断逻辑分栏宽度
- 容器查询只作用于容器的后代。容器自身的布局分支放在子元素上，例如 [选角器](../ui/components/CharacterPicker/styles.ts) 把列定义放在 `Layout`
- 并排布局按 [布局契约](../ui/styles/contracts.ts) 的最小宽度和正文行数判断是否退化。选角器宽度不足时切为列表页和详情页：点选角色进入详情，双将槽位和确认按钮保留在列表页，返回时恢复原卡片焦点并保留筛选、选择和滚动位置；键盘与手柄返回键先返回列表
- 同一组件在舞台和顶层弹窗中复用时，由宿主决定是否补偿舞台缩放。主菜单、大厅和环桌保留舞台布局，使用 [`stageSize`](../ui/styles/mixins.ts) 适度放大文字和控件。需要独立排版的舞台内面板使用 [`stageZoom`](../ui/styles/mixins.ts)，顶层弹窗已经按逻辑视口排版，不再叠加。验证可读性和触控范围时，按 [屏幕上的实际尺寸](../tests/e2e/panel-layout.ts) 检查，避免只看缩放前的布局尺寸
- 手机按原生横屏全屏和竖持模拟横屏验收，浏览器地址栏展开时的高度不作为布局基准。高频文字和按钮可通过 `stageSize` 第三个参数指定屏幕上的目标下限。补偿受第二个参数的布局上限约束，避免字号挤占相邻操作。调整时先收紧留白，再验证 [满员大厅与八人环桌](panels.md)
- 舞台内的密集操作使用 [`stageTouchSize`](../ui/styles/mixins.ts) 计算顶栏按钮、房间操作、出牌按钮和每张手牌的可点击宽度。舞台缩放比例不低于三分之一时，这些目标的对应尺寸至少为 24px。触屏手牌放不下时允许牌列横滑，垂直提起后拖动调序，避免压缩到无法单独点选
- 矮屏先收缩留白和次要信息，再让正文滚动，关键操作保持可见。触屏下正文至少 14px 实际字号、四行可见行数，控件的触控尺寸通常至少为 44px。大厅的 [本地座位](../ui/pages/Lobby/RoomSeat.tsx) 只接收操作回调。座位按钮、人机菜单的触发按钮和纵向选项共用 [按钮尺寸契约](../ui/styles/contracts.ts)，随舞台缩放，允许小于 44px。按钮边框同时界定布局和点击范围，按钮间的留白不可点击
- 组件样式不按物理视口的宽度或高度断点排版，由 [样式规则](../../../scripts/biome/viewport-media.grit) 检查
- 组件样式不手写弹窗或物理视口的尺寸计算，由 [样式规则](../../../scripts/biome/viewport-sizing.grit) 检查。逻辑视口、物理视口和随视口伸缩的尺寸由 `styles/mixins.ts` 集中提供，全屏相机、锚定菜单和提示浮层也通过其中的辅助函数使用独立定位
- 简单组件通过 `css` prop 将样式定义在同一文件中
- 复杂组件通过 `styled` 将样式拆分到同目录的 `styles.ts` 里，并使用 `S.Component` 这种命名空间区分样式组件和业务组件
- 无论 `css` 还是 `styled` 都使用对象或函数定义样式
- 组件变体与动态样式通过 `variant` 等属性进行管理，让使用处可以声明式选择变体

性能优化：

- 高频动态样式使用 CSS Variables
- 静态样式提升到模块作用域，不在 render 内创建

### 字体

根元素指定无单位行高，表单控件继承字体和行高。组件需要调整行距时指定明确的行高，避免字体加载后行框高度发生变化。[静态检查](../../../scripts/biome/stable-line-height.grit) 限制重置行高的声明和字体简写。顶层模态框从根字号开始排版，避免继承舞台内的局部字号补偿。

界面和出版物统一使用 [字体定义](../../../assets/fonts/index.ts) 声明的完整 Noto Sans SC 可变字体，许可证见 [OFL-NotoSansSC.txt](../../../assets/fonts/OFL-NotoSansSC.txt)。Web 在 `styles/global.tsx` 注册字体并按统一字体栈排版，出版系统在测量和渲染时加载同一字体，两者都不依赖系统字体安装。新增文本或装饰符号需要使用字体覆盖的字符，否则改用已覆盖字符或图标；端到端测试在导航或刷新后等待字体加载完成再测量布局。

## 文案

使用 i18next 管理文案。

各语言文案资源位于：

- 中文：[中文资源](../ui/i18n/locales/zh-CN/)

文件按用途拆分为：

- `ui.json`：界面文本和无障碍名称。按功能分组，组内按键名升序排列。使用完整键名。动态选择时，可使用 TypeScript 能推导出全部完整键名的模板字符串，或通过常量映射取值，便于检查未使用的键。通用按钮放在 `common`，联机相关文案按房间、信令交换、设置、诊断、帮助和错误分别放在 `lanRoom`、`lanExchange`、`lanSettings`、`lanDiagnostics`、`lanHelp` 和 `lanError`。
- [messages.json](../ui/i18n/locales/zh-CN/messages.json)：引擎消息，按用途分组。
  - `events`：对局记录及结算原因。用陈述句说明发生了什么。
  - `prompts`：操作提示。说明当前处境、可选响应或下一步操作。
  - `options`：操作选项。用简短的动宾短语或选项名称。
- `rules.json`：规则术语
- `training.json`：训练设置界面专属文案

其余部分的文案见：

- 卡牌、角色和技能的名称和描述，见 [游戏内容](../../../packages/content/README.md)
- 大厅模式规则弹窗直接读取 [游戏规则的特殊规则章节](../../../docs/user/rules.md#特殊规则)
- 消息的生成和展示，见 [消息](../../../packages/engine/docs/message.md)

### 消息展示

[格式化入口](../ui/i18n/format-message.ts) 负责解析角色、卡牌和其他实体。[对局记录格式](../ui/i18n/event-formats.ts) 按事件类型选择模板和插值，每个事件返回一个包含模板键和参数的 `LogLine`。操作提示通过 [消息键](../ui/i18n/message-keys.ts) 查找模板。这三类模板都用自然语句连接信息。`·` 仅用于实体内部，例如「【一号位 · 琴】」和「【♥ 10 · 格挡】」。

[对局记录](../ui/pages/Match/logRows.ts) 只处理当前回放进度或实时视角已收到的事件。先按关联座位筛选，再按 [发动事件引用](../../../packages/engine/docs/message.md#技能发动与结果) 逐行展示。等待期间立即显示已有结果，插入响应或其他技能后，在原位置标明继续结算。

只有当前列表中能看到对应标题，且发动者与消息来源一致时，结果行才可省略重复来源。亮牌保留牌面，获得牌保留获得者、数量和可见牌面。筛选掉标题、记录截断或旧事件没有引用时，使用完整文案。单条播报始终使用完整文案。

记录中的 `【…】` 随正文自然换行，角色名、技能名和牌名内部都可以断行。只有花色与点数保持在一起，后面的 `·` 和牌名可排入下一行。

## 展示声明

所有影响用户界面展示的代码，都需要通过声明式的方式集中到一处统一管理：

- `styles/`：样式。详见 [#样式](#样式)
- `locales/`：文案。详见 [#文案](#文案)
- `presentation/element-appearance.ts`：元素图标和元素颜色
- `presentation/suit-appearance.ts`：花色符号、花色颜色、花色行内样式
- `presentation/phases.ts`：阶段标题和说明
- `presentation/fighter-badges.ts`：角色面板的数值徽标
