import { globSync, readFileSync } from "node:fs";
import MarkdownIt from "markdown-it";

// 保留转义字符和实体的独立节点，避免把字面星号当成未解析的标记。
const markdown = new MarkdownIt({ html: true }).disable("text_join");

const bracketPairs = new Map([
  ["（", "）"],
  ["【", "】"],
  ["《", "》"],
  ["「", "」"],
  ["『", "』"],
  ["“", "”"],
]);
const closingBrackets = new Map(
  [...bracketPairs].map(([open, close]) => [close, open]),
);

export type BracketProblem = { line: number; message: string };

export function unparsedStrongLines(source: string) {
  const lines = new Set<number>();
  let line = 1;
  for (const block of markdown.parse(source, {})) {
    // 表格单元格没有独立的行号，沿用所在行的起始位置。
    if (block.map) line = block.map[0] + 1;
    for (const token of block.children ?? []) {
      if (token.type === "text" && token.content.includes("**")) {
        lines.add(line);
      }
      if (token.type === "softbreak" || token.type === "hardbreak") line++;
    }
  }
  return [...lines];
}

// 每段独立检查括号，不跨越段落或表格单元格。
export function unbalancedBracketProblems(source: string) {
  const problems: BracketProblem[] = [];
  let line = 1;
  for (const block of markdown.parse(source, {})) {
    if (block.map) line = block.map[0] + 1;
    if (!block.children) continue;
    const stack: { open: string; line: number }[] = [];
    const walk = (tokens: typeof block.children) => {
      for (const token of tokens ?? []) {
        if (token.type === "text") {
          for (const char of token.content) {
            if (bracketPairs.has(char)) {
              stack.push({ open: char, line });
              continue;
            }
            const open = closingBrackets.get(char);
            if (!open) continue;
            const top = stack.at(-1);
            if (!top) {
              problems.push({
                line,
                message: `右括号 ${char} 没有对应的 ${open}。`,
              });
            } else if (bracketPairs.get(top.open) !== char) {
              problems.push({
                line,
                message: `右括号 ${char} 与第 ${top.line} 行的 ${top.open} 不匹配，应为 ${bracketPairs.get(top.open)}。`,
              });
              stack.pop();
            } else {
              stack.pop();
            }
          }
        } else if (token.type === "softbreak" || token.type === "hardbreak") {
          line++;
        } else if (token.type === "image" && token.children) {
          walk(token.children);
        }
      }
    };
    walk(block.children);
    for (const { open, line: openLine } of stack) {
      problems.push({ line: openLine, message: `${open} 未闭合。` });
    }
  }
  return problems;
}

if (import.meta.main) {
  const paths = process.argv.slice(2);
  const files = paths.length
    ? paths
    : globSync([
        "*.md",
        "docs/**/*.md",
        "{apps,packages}/*/README.md",
        "{apps,packages}/*/docs/**/*.md",
      ]);
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const line of unparsedStrongLines(source)) {
      console.error(
        `${file}:${line}: 正文中有未解析的 **。检查加粗范围，字面星号请转义或用行内代码表示。`,
      );
      process.exitCode = 1;
    }
    for (const problem of unbalancedBracketProblems(source)) {
      console.error(`${file}:${problem.line}: ${problem.message}`);
      process.exitCode = 1;
    }
  }
}
