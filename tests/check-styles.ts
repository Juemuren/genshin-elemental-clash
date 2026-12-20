import { globSync, readFileSync } from "node:fs";
import { parseSync, Visitor } from "vite";

export function unsafeSelectors(file: string, source: string) {
  const { program, errors } = parseSync(file, source);
  if (errors.length) throw new Error(`${file} ${errors[0].message}`);
  const issues: string[] = [];
  function check(selector: string, start: number) {
    for (const match of selector.matchAll(
      /:(?:first|nth|nth-last)-child(?![\w-])/gi,
    )) {
      const line = source.slice(0, start + match.index).split("\n").length;
      issues.push(
        `${file}:${line}: Emotion 选择器 ${match[0]} 依赖子元素位置，请按标签类型或语义属性选择。`,
      );
    }
  }
  new Visitor({
    // 样式对象也可能单独声明，再传给 css、styled 或 JSX 属性。
    Property({ key }) {
      if (key.type === "Literal" && typeof key.value === "string") {
        check(key.value, key.start);
      }
      if (key.type === "TemplateLiteral") {
        for (const part of key.quasis) check(part.value.raw, part.start);
      }
    },
    TaggedTemplateExpression({ tag, quasi }) {
      if (/^(?:css$|styled[.(])/.test(source.slice(tag.start, tag.end))) {
        for (const part of quasi.quasis) check(part.value.raw, part.start);
      }
    },
  }).visit(program);
  return issues;
}

if (import.meta.main) {
  for (const file of globSync("apps/web/ui/**/*.{ts,tsx}")) {
    for (const issue of unsafeSelectors(file, readFileSync(file, "utf8"))) {
      console.error(issue);
      process.exitCode = 1;
    }
  }
}
