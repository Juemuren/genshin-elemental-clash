import { expect, test } from "vitest";
import { unparsedStrongLines } from "../../scripts/check-markdown";

test("定位段落和表格中未解析的加粗标记，每行只报告一次", () => {
  const source = [
    "第一行",
    "**[界面](ui.md)**用 React 组织组件",
    "",
    "| 模块 |",
    "| --- |",
    "| **[引擎](engine.md)**负责结算 |",
  ].join("\n");
  expect(unparsedStrongLines(source)).toEqual([2, 6]);
});

test("忽略有效加粗、代码、转义星号和字符实体", () => {
  const source = [
    "[**界面**](ui.md)用 React 组织组件",
    "**[界面](ui.md)**。**普通文本**用中文",
    "`**` \\*\\* &#42;&#42;",
    "",
    "```md",
    "**[界面](ui.md)**用 React 组织组件",
    "```",
  ].join("\n");
  expect(unparsedStrongLines(source)).toEqual([]);
});
