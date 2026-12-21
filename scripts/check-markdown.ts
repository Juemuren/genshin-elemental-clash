import { globSync, readFileSync } from "node:fs";
import MarkdownIt from "markdown-it";

// 保留转义字符和实体的独立节点，避免把字面星号当成未解析的标记。
const markdown = new MarkdownIt({ html: true }).disable("text_join");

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
    for (const line of unparsedStrongLines(readFileSync(file, "utf8"))) {
      console.error(
        `${file}:${line}: 正文中有未解析的 **。检查加粗范围，字面星号请转义或用行内代码表示。`,
      );
      process.exitCode = 1;
    }
  }
}
