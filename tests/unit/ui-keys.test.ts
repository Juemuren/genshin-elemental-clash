import { globSync, readFileSync } from "node:fs";
import { parseSync, Visitor } from "vite";
import { expect, test } from "vitest";
import ui from "../../apps/web/ui/i18n/locales/zh-CN/ui.json";

test("每条界面文案都应在 UI 源码中有完整键名引用", () => {
  const unused = new Set(
    Object.entries(ui).flatMap(([group, entries]) =>
      Object.keys(entries).map((key) => `${group}.${key}`),
    ),
  );
  const visitor = new Visitor({
    Literal(node) {
      if (typeof node.value === "string")
        unused.delete(node.value.replace(/^ui\./, ""));
    },
  });
  for (const path of globSync("apps/web/ui/**/*.{ts,tsx}")) {
    const { program, errors } = parseSync(path, readFileSync(path, "utf8"));
    expect(errors, path).toEqual([]);
    visitor.visit(program);
  }
  expect([...unused]).toEqual([]);
});
