import { expect, test } from "vitest";
import {
  frontMatter,
  original,
  parseMarkdown,
  readBook,
  reference,
} from "../../src";

test("目录和元数据不占用正文锚点，保留原行号与跨段原文", () => {
  const toc = "## 同名\r\n\r\n";
  const direct = "\r\n第一段\r\n\r\n第二段\r\n\r\n---\r\n\r\n";
  const body =
    "# 章节\r\n\r\n## 同名\r\n" +
    direct +
    "#### 同名\r\n\r\n~~~\r\n# 假标题\r\n~~~\r\n\r\n# 下一章";
  const source = `${frontMatter("书名: 新版").replaceAll("\n", "\r\n")}\r\n${toc}${body}`;
  const book = readBook(source, "示例.md");
  expect(book.title).toBe("书名: 新版");
  expect(book.toc).toBe(toc);
  expect(book.body).toBe(body);
  const section = book.anchors.get("同名");
  if (!section) throw new Error("未找到同名章节");
  expect(section.line).toBe(8);
  expect(
    book
      .contentTokens(section, false)
      .filter((t) => t.type === "inline")
      .map((t) => t.content),
  ).toEqual(["第一段", "第二段"]);
  expect(
    original(book.source, section, { heading: false, children: false }),
  ).toBe(direct);
  expect(original(book.source, section)).toBe(
    body.slice(body.indexOf("##"), body.indexOf("# 下一章")),
  );
  const target = reference(`./archives.md#${encodeURIComponent("同名-1")}`);
  expect(book.anchors.get(target?.anchor ?? "")?.parent).toBe(section);
  expect(book.anchors.has("假标题")).toBe(false);
  expect(reference("#同名")).toEqual({ file: "", anchor: "同名" });
  expect(reference("https://example.org/#同名")).toBeUndefined();
});

test("无元数据模板从任意标题级别开始", () => {
  expect(parseMarkdown("前言\n\n### 模板").sections[0]?.line).toBe(3);
});

test.each([
  ["---\ntitle: 书名", 1],
  ["---\ntitle: false\n---", 2],
  ["---\ntitle: '  '\n---", 2],
  ["---\ntitle: ]\n---", 2],
  ["# 正文", 1],
])("元数据错误报告文件和位置 %s", (source, line) => {
  expect(() => readBook(String(source), "示例.md")).toThrow(`示例.md:${line}`);
});
