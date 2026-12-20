# 出版物制作

出版系统从[游戏内容模板](../architecture/content.md#内容来源)提取数据，绘制牌面，生成[游戏图鉴](../user/archives.md)和实体卡套装，并为[游戏规则](../user/rules.md)生成插图和 PDF。

## 目录结构

```text
assets/                     # 美术资源
publication/                # 出版系统
├── content/                    # 内容提取与配置
├── deck.ts                     # 变体展开与副本统计
├── card/                       # 单张牌面绘制
└── print/                      # 排版与文档导出
artifacts/                  # 出版产物
```

## 数据流

```mermaid
flowchart TD
    DSL[游戏内容<br>data/templates/]
    RulesSource[规则正文<br>rules.md]
    Templates[牌面模板<br>templates.ts]
    Artwork[可选本地插图]
    Catalog[提取游戏内容<br>catalog.ts]
    Deck[展开变体与统计副本<br>deck.ts]
    Layout[测量文字与换行<br>layout.ts]
    Faces[绘制牌面<br>svg.ts]
    Examples[生成规则插图<br>deck.ts]
    Preview[样张排版<br>preview.ts]
    Sheets[双面拼版<br>sheets.ts]
    ArchivesLayout[图鉴排版<br>book.ts]
    RulesLayout[规则排版<br>book.ts]
    Manifest[印刷清单<br>manifest.json]
    PreviewPDF[试印样张<br>原神杀-实体卡样张.pdf]
    DeckPDF[实体卡套装<br>原神杀-实体卡套装.pdf]
    ArchivesPDF[游戏图鉴<br>原神杀-游戏图鉴.pdf]
    RulesPDF[游戏规则<br>原神杀-游戏规则.pdf]

    DSL --> Catalog
    Catalog --> Deck
    Catalog --> Layout
    Deck --> Manifest
    Deck --> Faces
    Layout --> Faces
    Templates --> Faces
    Artwork --> Faces
    Templates --> Examples
    Faces --> Preview
    Preview --> PreviewPDF
    Deck --> Sheets
    Faces --> Sheets
    Sheets --> DeckPDF
    Catalog --> ArchivesLayout
    Faces --> ArchivesLayout
    ArchivesLayout --> ArchivesPDF
    RulesSource --> RulesLayout
    Examples --> RulesLayout
    RulesLayout --> RulesPDF
```

### 提取游戏内容

[catalog.ts](../../publication/content/catalog.ts) 从 DSL 提取名称、属性、费用和效果文本，并按技能列表的顺序取出角色和装备的完整技能描述。

### 展开变体与统计副本

[deck.ts](../../publication/deck.ts) 按花色和点数展开手牌变体。相同牌面共用一份 SVG，印刷清单记录每种牌面需要打印的张数。

### 样张排版

[preview.ts](../../publication/print/preview.ts) 选取角色牌、手牌、点数牌和标记牌，排成一张 A4 样张。调整版式时可在这里替换试印条目，检查长文本或特殊牌面。

### 测量文字与换行

[layout.ts](../../publication/card/layout.ts) 用 Chromium Canvas 测量正文各字符在指定字体下的宽度，按可用宽度断行。中文术语可跨行，尽量避免标点出现在行首、开括号落在行尾。

### 绘制牌面

[svg.ts](../../publication/card/svg.ts) 通过字距对齐非末行，段末行保持自然宽度。说明区从底部向上展开，使用最小字号仍放不下时报告牌名并停止生成。

### 双面拼版

[sheets.ts](../../publication/print/sheets.ts) 按牌组和尺寸排列副本。每个正面页紧跟对应背页。长边翻转时，每行的背面位置连同末尾空位一起反序，牌背图案保持正向。点数牌和标记牌的背面使用与正面相同的图案。

### 文档导出

[render.ts](../../publication/print/render.ts) 使用 Chromium 导出所有 PDF。图鉴和规则先在内存中试排一次，再用 pdf-lib 读取目录链接指向的实际页码。回填页码后再次导出，若链接目标的页码发生变化，生成命令会报错。

## 样式与模板

### 设计变量

[templates.ts](../../publication/card/templates.ts) 定义静态设计参数。尺寸和坐标均使用毫米。

目前的设计变量包含：

- `sizes` 控制成品尺寸。宽高分别整除 A4 的 210 和 297 毫米。角色牌长边至少容纳两条点数牌的宽度。
- `panels` 控制说明区位置和高度。正文可用宽度为 `x + width - textX - right`。调整技能标签宽度时，同时检查正文起点 `textX`。
- `typography` 控制字体、候选字号、行距、段距及背景透明度。字号从大到小尝试，最后一档使用紧凑行距。
- `colors` 控制牌框、技能标签和说明区的配色。缺少立绘时，插图区使用 `colors.paper` 指定的底色。
- `elements` 为每种元素指定图标文件名和主题色。
- `points` 分别指定 HP、AP 和 SP 点数牌的底色。
- `suits` 将花色名称映射为手牌上的花色符号。
- `icons` 控制点数图标的间距和大小，以及元素牌和角色牌上元素图标的位置与大小。
- `identityStyle` 控制身份牌正面的徽章位置、半径及身份名称字号。
- `backStyle` 控制牌背的徽章位置、半径及游戏标题字号。

### 卡牌模板

[templates/](../../assets/cards/templates) 中的文件定义牌面布局，包含框线、图形和固定文字的位置。

目前的卡牌模板包含：

- [`character.svg`](../../assets/cards/templates/character.svg) 定义角色牌的边框、名称、势力、属性和立绘区域。详见 [#角色牌](#角色牌)。
- [`hand.svg`](../../assets/cards/templates/hand.svg) 定义手牌的花色、点数、名称、分类、费用或攻击范围及插图区域。详见 [#手牌](#手牌)。
- [`skill.svg`](../../assets/cards/templates/skill.svg) 定义技能标签的轮廓和技能名称的位置。详见 [#技能标签](#技能标签)。
- [`panel.svg`](../../assets/cards/templates/panel.svg) 定义技能和手牌效果共用的半透明说明区。详见 [#效果描述](#效果描述)。
- [`point.svg`](../../assets/cards/templates/point.svg) 定义 HP、AP 和 SP 共用的横向图标条。详见 [#点数牌](#点数牌)。
- [`element.svg`](../../assets/cards/templates/element.svg) 定义元素牌的图标和元素名称的位置。详见 [#元素牌](#元素牌)。
- [`score.svg`](../../assets/cards/templates/score.svg) 定义积分牌的积分名称及类别标签。详见 [#积分牌](#积分牌)。
- [`status.svg`](../../assets/cards/templates/status.svg) 定义状态牌的状态名称及类别标签。详见 [#状态牌](#状态牌)。
- [`identity.svg`](../../assets/cards/templates/identity.svg) 定义身份牌正面的徽章和身份名称布局。详见 [#身份牌](#身份牌)。
- [`back.svg`](../../assets/cards/templates/back.svg) 定义牌背的徽章、游戏标题和牌类布局。详见 [#牌背](#牌背)。

模板中的双花括号表示生成时填入的字段。

#### 角色牌

使用 `character.svg`：

- `{{name}}`：表示角色名称
- `{{faction}}`：表示角色所属势力
- `{{region}}`：表示角色所属子势力
- `{{element}}`：表示神之眼的元素图标，多属性角色使用第一种属性的图标
- `{{vision}}`：表示神之眼属性，多种属性用 `/` 分隔
- `{{hp}}`：表示生命点数上限
- `{{ap}}`：表示行动点数上限
- `{{art}}`：填入角色立绘，缺图时使用 `colors.paper` 指定的底色
- `{{skills}}`：填入排版后的技能标签和技能效果描述

边框默认使用 `elements` 中对应的元素色。`colors.roles` 可按子势力指定特殊配色。

#### 手牌

使用 `hand.svg`：

- `{{name}}`：表示手牌名称
- `{{type}}`：表示手牌类型，如 `基本牌`
- `{{group}}`：表示手牌子类型，如 `攻击牌`
- `{{rank}}`：表示点数，如 `A`、`10` 或 `K`
- `{{suit}}`：表示花色符号
- `{{stat}}`：表示费用或攻击范围，两者均无时留空
- `{{art}}`：填入手牌插图，缺图时使用 `colors.paper` 指定的底色
- `{{effects}}`：填入排版后的手牌效果描述

边框颜色由 `colors.hands` 按手牌类型指定。点数和花色符号使用相同的颜色，红桃和方片使用 `colors.red`，黑桃和梅花使用 `colors.black`。

#### 技能标签

使用 `skill.svg`：

- `{{name}}`：表示技能名称
- `{{y}}`：表示标签顶部相对于说明区顶部的纵向偏移量

标签底色与角色牌边框一致，描边使用角色牌的装饰色。

#### 效果描述

使用 `panel.svg`：

- `{{content}}`：填入排版后的效果正文，角色牌还包含技能标签
- `{{x}}`：表示说明区左边缘相对于牌面左边缘的距离
- `{{top}}`：表示说明区顶部相对于牌面顶部的距离
- `{{width}}`：表示说明区宽度
- `{{height}}`：表示根据正文行数和间距计算出的说明区高度

说明区的位置和可用空间由 `panels` 控制，背景不透明度由 `typography.opacity` 控制。

#### 点数牌

使用 `point.svg`：

- `{{icons}}`：填入一行 HP、AP 或 SP 图标，图标数量等于牌面点数

底色由 `points` 控制，图标大小和间距由 `icons.point` 控制。

#### 元素牌

使用 `element.svg`：

- `{{name}}`：表示元素名称
- `{{icon}}`：填入对应的元素图标

图标文件和底色由 `elements` 指定，图标位置和大小由 `icons.element` 控制。

#### 积分牌

使用 `score.svg`：

- `{{type}}`：为 `积分牌`
- `{{name}}`：表示积分名称

底色由 `colors.score` 控制。

#### 状态牌

使用 `status.svg`：

- `{{type}}`：为 `状态牌`
- `{{name}}`：表示状态名称

底色由 `colors.status` 控制。

#### 身份牌

使用 `identity.svg`：

- `{{type}}`：为 `身份牌`
- `{{name}}`：表示玩家身份，如 `主公` 或 `忠臣`

身份名称的字号由 `identityStyle.size` 控制。徽章位置和大小由 `identityStyle.center` 和 `identityStyle.radius` 控制。

#### 牌背

使用 `back.svg`：

- `{{type}}`：为 `角色牌`、`手牌` 或 `身份牌`
- `{{name}}`：为游戏标题 `原 神 杀`

游戏标题的字号由 `backStyle.size` 控制。徽章位置和大小由 `backStyle.center` 和 `backStyle.radius` 控制。同类牌的背面保持一致，身份牌背面不显示具体身份。

### 本地插图

角色和手牌 DSL 可填写 `图片`，路径相对于 `assets/resources/`。例如：

- 甘雨：`图片: "角色牌/甘雨.png"`
- 风鹰剑：`图片: "手牌/装备牌/武器牌/风鹰剑.png"`

构建时如果添加 `--art`，则 [artwork.ts](../../publication/content/artwork.ts) 会读取对应图片并嵌入牌面。如果省略图片字段或图片文件不存在，则不嵌入图片，保留原模板的背景。

由于插图来自原神公开的解包数据，考虑到版权风险，`assets/resources/` 不提交到 Git 仓库，仅供本地使用。

### 图鉴与规则排版

[book.ts](../../publication/print/book.ts) 将一级、二级标题编入首页目录，点击目录项可跳转到对应章节。PDF 书签保留完整的标题层级。

- 图鉴在每个条目旁展示一张代表牌面。手牌有多个变体时，选用第一个变体。
- 规则在正文中嵌入示例插图，离线阅读时无需另附图片文件。

### 首页模板

在 [deck-cover.html](../../publication/print/deck-cover.html) 中编辑实体卡套装的首页。生成时自动填入以下字段：

- `{{version}}`：项目版本号
- `{{lastCardPage}}`：最后一页卡牌的页码
- `{{totals}}`：各类卡牌的张数和数量明细
- `{{totalCopies}}`：整套卡牌的总张数

在 [book-cover.html](../../publication/print/book-cover.html) 中编辑图鉴和规则的首页。生成时自动填入以下字段：

- `{{title}}`：游戏图鉴或游戏规则
- `{{version}}`：项目版本号
- `{{toc}}`：带页码和跳转链接的目录

### 打印样式

[print.css](../../publication/print/print.css) 控制 A4 纸张、裁切分界线及图鉴和规则的阅读样式。

## 构建与产物

生成牌面需要简体中文字体和 Playwright Chromium。

运行以下命令安装浏览器：

```sh
pnpm exec playwright install chromium
```

### 主要生成命令

更新游戏图鉴和规则插图，并生成全部 PDF：

```sh
pnpm generate
```

仅更新图鉴和规则中的插图：

```sh
pnpm generate:docs
```

仅生成全部 PDF：

```sh
pnpm generate:pdf
```

要更细粒度地控制生成的 PDF，请参考[完整出版物](#完整出版物)。

### 样张

生成 `原神杀-实体卡样张.pdf` 和 `原神杀-实体卡样张.png`，用于预览印刷效果：

```sh
# 不含本地插图
pnpm generate:preview
# 包含本地插图
pnpm generate:preview --art
```

产物位于：

- 不含本地插图：`artifacts/preview/`
- 包含本地插图：`artifacts/preview-local/`

### 单张牌面与印刷清单

生成单张牌面和记录各牌面印刷数量的清单：

```sh
# 不含本地插图
pnpm generate:cards
# 包含本地插图
pnpm generate:cards --art
```

产物位于：

- 不含本地插图：`artifacts/print/cards/` 和 `artifacts/print/manifest.json`
- 包含本地插图：`artifacts/print-local/cards/` 和 `artifacts/print-local/manifest.json`

不加 `--art` 时，此命令还会更新图鉴和规则插图。

### 完整出版物

```sh
pnpm generate:pdf            # 生成全部 PDF
pnpm generate:pdf:archives   # 原神杀-游戏图鉴.pdf
pnpm generate:pdf:rules      # 原神杀-游戏规则.pdf
pnpm generate:pdf:deck       # 原神杀-实体卡套装.pdf
```

在命令后追加 `--art`，可在实体卡套装和图鉴中使用本地插图，规则中的模板插图保持不变。

产物位于：

- 不含本地插图：`artifacts/print/`
- 包含本地插图：`artifacts/print-local/`

注意事项：

- 生成实体卡套装时也会输出单张牌面和印刷清单
- 生成 PDF 的命令均不修改现有的 Markdown 文档；更新图鉴和规则请参考[主要生成命令](#主要生成命令)

## 实体卡制作方式

详见 [deck-cover.html](../../publication/print/deck-cover.html)。
