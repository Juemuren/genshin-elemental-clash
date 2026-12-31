# 出版物制作

出版系统从 [游戏内容模板](../../../packages/data/README.md#模板与索引) 提取数据，绘制牌面，生成 [游戏图鉴](../../../docs/user/archives.md) 和实体卡套装，并为 [游戏规则](../../../docs/user/rules.md) 生成插图和 PDF。

排查数据提取、牌面绘制或双面拼版问题时，参阅 [出版系统数据流](../README.md#数据流)。

## 构建与产物

生成牌面使用与 Web 界面相同的 [自带字体](../../../assets/fonts/index.ts)，不依赖系统字体安装；浏览器需要 Playwright Chromium。

运行以下命令安装浏览器：

```sh
pnpm exec playwright install chromium
```

### 主要生成命令

- `pnpm generate:check` 对比仓库中的生成物，发现差异时报告文件名。只想检查是否过期时用这条命令。
- `pnpm generate:docs` 更新 [模板类型索引](../../../packages/data/src/registry.generated.d.ts)、两份文档的目录、图鉴条目、规则插图引用和 [示例 SVG](../../../assets/cards/examples/)。
- `pnpm generate` 同时更新文档并生成全部 PDF。只需要 PDF 时见 [完整出版物](#完整出版物)。
- 需要嵌入图片时，先配置 [本地插图](#本地插图)，再生成样张检查裁切和换行。

[生成入口](../src/main.ts) 在生成文档和检查文档时都使用当前模板。若检查失败，先核对 [数据来源](../README.md#按产物排查)。涉及规则或图鉴的改动须事先确认，再重新生成并复查差异。生成物一致仍需通过样张检查排版。

### 文档生成区域

在规则和图鉴中直接维护文件开头的 YAML 元数据、一级标题和手写说明。将成对标记独占一行，移动内容时连同标记一起移动。下次生成时，标记之间的修改会被覆盖。

```markdown
<!-- generate:toc -->

<!-- /generate:toc -->
```

两份文档都使用 `toc`。生成器先更新正文，再按最终标题顺序生成目录。图鉴的 `cards`、`characters`、`reactions`、`statuses` 和 `points` 分别对应手牌、角色、元素反应、状态和积分。规则插图使用独立的英文标识，例如 `character-card`、`character-card-back` 和 `hand-card-1`。调整标题或图片名称时保留标记名。

每个区域在对应文件中只出现一次，不允许嵌套。运行 `pnpm generate:docs` 后检查差异，再用 `pnpm generate:check` 核对结果。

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

不加 `--art` 时，此命令还会写入 [文档生成命令](#主要生成命令) 对应的全部文件。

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
- 生成 PDF 的命令均不修改现有的 Markdown 文档；更新图鉴和规则请参考 [主要生成命令](#主要生成命令)

## 样式与模板

### 设计变量

[templates.ts](../src/card/templates.ts) 定义静态设计参数。尺寸和坐标均使用毫米。

目前的设计变量包含：

- `sizes` 控制成品尺寸。宽高分别整除 A4 的 210 和 297 毫米。角色牌长边至少容纳两条点数牌的宽度。
- `panels` 控制说明区位置和高度。正文可用宽度为 `x + width - textX - right`。调整技能标签宽度时，同时检查正文起点 `textX`。
- `typography` 控制字体、候选字号、行距、段距及背景透明度。字号从大到小尝试，最后一档使用紧凑行距。

### 卡牌模板

[SVG 模板](../../../assets/cards/templates) 中的双花括号表示生成时填入的字段。先调整布局，再用 [样张](#样张) 检查长文案、多属性角色和缺图时的效果。

- [角色牌](../../../assets/cards/templates/character.svg) 的元素图标取第一种属性，神之眼文本用 `/` 列出全部属性。缺图时角色牌和手牌都使用 `colors.paper` 底色。
- [手牌](../../../assets/cards/templates/hand.svg) 的 `stat` 显示费用或攻击范围，两者均无时留空。边框按牌类着色，点数与花色同色。
- [技能标签](../../../assets/cards/templates/skill.svg) 的纵向偏移以 [说明区](../../../assets/cards/templates/panel.svg) 顶部为基准。说明区高度随行数和间距变化，背景透明度由 `typography.opacity` 控制。
- [点数牌](../../../assets/cards/templates/point.svg) 和 [元素牌](../../../assets/cards/templates/element.svg) 的图标尺寸、位置或间距由 `icons` 控制。调整 [身份牌](../../../assets/cards/templates/identity.svg) 或 [牌背](../../../assets/cards/templates/back.svg) 时分别使用 `identityStyle` 和 `backStyle`。同类牌背应保持一致，避免泄露身份。

### 本地插图

角色和手牌 DSL 可填写 `图片`，路径相对于 `assets/resources/`。例如：

- 甘雨：`图片: "角色牌/甘雨.png"`
- 风鹰剑：`图片: "手牌/装备牌/武器牌/风鹰剑.png"`

构建时如果添加 `--art`，则 [artwork.ts](../src/content/artwork.ts) 会读取对应图片并嵌入牌面。如果省略图片字段或图片文件不存在，则不嵌入图片，保留原模板的背景。

由于插图来自原神公开的解包数据，考虑到版权风险，`assets/resources/` 不提交到 Git 仓库，仅供本地使用。

### 图鉴与规则排版

[book.ts](../src/print/book.ts) 将一级、二级标题编入首页目录，点击目录项可跳转到对应章节。PDF 书签保留完整的标题层级。

- 图鉴在每个条目旁展示一张代表牌面。手牌有多个变体时，选用第一个变体。
- 规则在正文中嵌入示例插图，离线阅读时无需另附图片文件。

### 封面与打印

[实体卡封面](../src/print/deck-cover.html) 显示卡牌统计和末页页码，[图鉴与规则封面](../src/print/book-cover.html) 嵌入带页码的目录。修改版式后检查目录跳转和末页页码，实体卡制作步骤见实体卡封面。

[print.css](../src/print/print.css) 控制 A4 纸张、裁切分界线及图鉴和规则的阅读样式。
