import { reference } from "@gec/markdown";
import { expect, test } from "vitest";
import { archives, rules } from "../../src/application/books";

test("正文引用能按完整文档锚点定位", () => {
  const missing: string[] = [];
  for (const book of [rules, archives]) {
    let heading = "";
    for (const token of book.tokens) {
      if (token.type === "heading_open") heading = String(token.attrGet("id"));
      for (const child of token.children ?? []) {
        const target = reference(child.attrGet("href"));
        if (!target) continue;
        const destination = target.file ? archives : book;
        if (!destination.anchors.has(target.anchor))
          missing.push(
            `${book.title}#${heading} → ${target.file}#${target.anchor}`,
          );
      }
    }
  }
  expect(missing).toEqual([]);
});
