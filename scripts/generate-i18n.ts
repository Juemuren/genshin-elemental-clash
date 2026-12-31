import { readFileSync, writeFileSync } from "node:fs";
import { fixed, messages } from "@gec/web/resources";

const output = "apps/web/src/shared/i18n/templates.generated.ts";
const lines = [
  "// 由 pnpm generate:i18n 生成。",
  "export interface Templates {",
];

function names(matches: IterableIterator<RegExpMatchArray>) {
  return (
    [...new Set(Array.from(matches, (match) => JSON.stringify(match[1])))]
      .sort()
      .join(" | ") || "never"
  );
}

function collect(tree: object, prefix = "") {
  for (const [name, value] of Object.entries(tree)) {
    const key = prefix + name;
    if (typeof value !== "string") {
      collect(value, `${key}.`);
      continue;
    }
    const fields = new Map<string, string>();
    for (const match of value.matchAll(
      /{{\s*(\w+)\s*(?:,\s*(number)\s*)?}}/g,
    )) {
      const [, field, format] = match;
      if (field) fields.set(field, format ?? "string");
    }
    const slots = names(value.matchAll(/<([\w]+)\s*\/?>/g));
    lines.push(`  "${key}": {`);
    if (fields.size) {
      lines.push("    values: {");
      for (const [field, type] of fields)
        lines.push(`      ${field}: ${type};`);
      lines.push("    };");
    } else lines.push("    values: never;");
    lines.push(`    slots: ${slots};`, "  };");
  }
}
collect(fixed);
collect({ messages });
const source = [...lines, "}", ""].join("\n");
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== source)
    throw new Error("文案类型与资源不同步，请运行 pnpm generate:i18n");
} else writeFileSync(output, source);
