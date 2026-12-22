import { expect, test } from "vitest";
import {
  unbalancedBracketProblems,
  unparsedStrongLines,
} from "../../scripts/check-markdown";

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

test("接受段内配对和嵌套的中文括号与引号", () => {
  const source = [
    "段落（跨行",
    "继续【嵌套「引号『内层』」】）。",
    "《书名》和“引号”配对。",
  ].join("\n");
  expect(unbalancedBracketProblems(source)).toEqual([]);
});

test("定位未闭合、多余和错配的括号", () => {
  const source = ["未闭合（", "", "多余）和【】", "", "错配（【）】"].join(
    "\n",
  );
  expect(
    unbalancedBracketProblems(source).map((problem) => problem.line),
  ).toEqual([1, 3, 5, 5]);
});

test("括号不跨段落配对", () => {
  const source = ["段落（", "", "另一段）"].join("\n");
  expect(
    unbalancedBracketProblems(source).map((problem) => problem.line),
  ).toEqual([1, 3]);
});

test("忽略代码、链接目标和 HTML 中的括号", () => {
  const source = [
    "`（` 和 ``【``",
    "[文字](说明（一）.md)",
    '<span title="（">内容</span>',
    "",
    "```md",
    "未闭合（",
    "```",
  ].join("\n");
  expect(unbalancedBracketProblems(source)).toEqual([]);
});
