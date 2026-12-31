# @gec/markdown

Web 和出版应用通过 `@gec/markdown` 解析规则、图鉴和提示词模板。调用方加载文件并决定如何展示链接、插图与目录。

## 读取与查询

- `readBook(source, file)` 读取文件开头的 YAML 元数据。必填的 `title` 是封面和 PDF 共用的完整书名。书名与其它元数据由作者维护。
- `parseMarkdown(source)` 解析无元数据的片段或模板。书籍从首个一级标题建立索引，模板可从任意级别开始。代码围栏中的标题不参与索引。
- `sections` 按原文顺序保留重名标题。通过 `parent` 区分父章节，通过 `anchors` 查询整份文档中唯一的锚点。`line` 从原文件第一行起算，字符范围相对于返回的 `source`，不含元数据。
- `original(book.source, section)` 保留标题、子章节和原始换行。读取段下注释时传入 `{ heading: false, children: false }` 只取直接正文。
- `reference(href)` 识别页内和图鉴引用，解码锚点。外部链接交给调用方处理。Web 的 DOM 前缀和印刷版的链接样式仅在渲染时应用。

## 生成区域

`updateBook(source, file, values)` 按名称替换成对注释之间的内容。项目约定用小写英文单词和数字命名，以短横线分隔，例如 `generate:hand-card-1`。传入的映射必须覆盖全部区域，缺失、未知、重复、嵌套或未配对的标记会中止生成。代码围栏中的示例不参与替换。

`readBook` 移除生成标记及其后的一行空行，章节仍记录原文件行号。目录生成和印刷排版使用 `hideComments` 排除独立注释中的编辑占位。具体标记见 [出版物制作](../../apps/publication/docs/publication.md#文档生成区域)。

## 验证

在仓库根目录运行 `pnpm --filter @gec/markdown test`。调整章节边界后，结合 [Web 引用检查](../../apps/web/tests/unit/books.test.ts)、[提示词测试](../../apps/web/tests/integration/llm/prompt.test.ts) 和 [印刷版测试](../../apps/publication/tests/unit/publication.test.ts) 核对真实文档。
