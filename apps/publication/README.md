# 出版系统

`@gec/publication` 从 [`@gec/data`](../../packages/data/README.md) 读取模板，独立生成图鉴、牌面和印刷文件。生成命令和版式调整见 [出版物制作](docs/publication.md)。排查输出差异时，先核对模板提取结果，再检查副本展开、牌面绘制和拼版。

在仓库根目录运行 `pnpm --filter @gec/publication test` 检查出版逻辑，运行 `pnpm generate:check` 核对生成物。

## 目录结构

```text
assets/                         # 美术资源
apps/publication/                # 出版系统
├── content/                    # 内容提取与配置
├── deck.ts                     # 变体展开与副本统计
├── card/                       # 单张牌面绘制
└── print/                      # 排版与文档导出
artifacts/                      # 出版产物
```

## 数据流

```mermaid
flowchart TD
    DSL[游戏内容<br>packages/data/templates/]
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

[catalog.ts](content/catalog.ts) 从 DSL 提取名称、属性、费用和效果文本，并按技能列表的顺序取出角色和装备的完整技能描述。

### 展开变体与统计副本

[deck.ts](deck.ts) 按花色和点数展开手牌变体。相同牌面共用一份 SVG，印刷清单记录每种牌面需要打印的张数。

### 样张排版

[preview.ts](print/preview.ts) 选取角色牌、手牌、点数牌和标记牌，排成一张 A4 样张。调整版式时可在这里替换试印条目，检查长文本或特殊牌面。

### 测量文字与换行

[layout.ts](card/layout.ts) 用 Chromium Canvas 测量正文各字符在指定字体下的宽度，按可用宽度断行。中文术语可跨行，尽量避免标点出现在行首、开括号落在行尾。

### 绘制牌面

[svg.ts](card/svg.ts) 通过字距对齐非末行，段末行保持自然宽度。说明区从底部向上展开，使用最小字号仍放不下时报告牌名并停止生成。

### 双面拼版

[sheets.ts](print/sheets.ts) 按牌组和尺寸排列副本。每个正面页紧跟对应背页。长边翻转时，每行的背面位置连同末尾空位一起反序，牌背图案保持正向。点数牌和标记牌的背面使用与正面相同的图案。

### 文档导出

[render.ts](print/render.ts) 使用 Chromium 导出所有 PDF。图鉴和规则先在内存中试排一次，再用 pdf-lib 读取目录链接指向的实际页码。回填页码后再次导出，若链接目标的页码发生变化，生成命令会报错。
