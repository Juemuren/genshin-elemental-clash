import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ui } from "@gec/web/resources";
import {
  isCallExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isStringLiteral,
  type Node,
} from "typescript/unstable/ast";
import { API } from "typescript/unstable/sync";

const { events }: { events: Record<string, string> } = JSON.parse(
  readFileSync(
    "apps/web/src/game/messages/locales/zh-CN/messages.json",
    "utf8",
  ),
);
for (const [key, template] of Object.entries(events)) {
  if (key === "skillActivated") {
    if (template !== "{{character}}发动{{skill}}")
      throw new Error("events.skillActivated 只能包含技能发动标题");
    continue;
  }
  if (
    template.includes("发动") ||
    (/\{\{\s*skill\s*\}\}/.test(template) &&
      !["continued", "distanceSet", "judged"].includes(key))
  ) {
    console.error(`events.${key} 不得重复技能发动信息，请单独编写结果文案`);
    process.exitCode = 1;
  }
}

function leaves(tree: object, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string"
      ? [prefix + key]
      : leaves(value, `${prefix}${key}.`),
  );
}
const unused = new Set(leaves(ui));
function markUsed(key: string) {
  unused.delete(key.replace(/^ui\./, ""));
}

const total = unused.size;
const api = new API();
try {
  const config = resolve("apps/web/tsconfig.json");
  const project = api
    .updateSnapshot({ openProjects: [config] })
    .getProject(config);
  if (!project) throw new Error(`无法加载 TypeScript 项目：${config}`);
  const { program, checker } = project;

  const keys: Node[] = [];
  function visit(node: Node) {
    if (
      isCallExpression(node) &&
      isIdentifier(node.expression) &&
      node.expression.text === "copy" &&
      node.arguments[1]
    )
      keys.push(node.arguments[1]);
    if (
      isJsxAttribute(node) &&
      isIdentifier(node.name) &&
      node.name.text === "i18nKey" &&
      node.initializer
    ) {
      const value = isJsxExpression(node.initializer)
        ? node.initializer.expression
        : node.initializer;
      if (value && isStringLiteral(value)) markUsed(value.text);
      else if (value) keys.push(value);
    }
    node.forEachChild(visit);
  }
  for (const path of globSync("apps/web/src/**/*.{ts,tsx}")) {
    const file = program.getSourceFile(resolve(path));
    if (!file) throw new Error(`项目中找不到界面源码：${path}`);
    visit(file);
  }
  for (const type of checker.getTypeAtLocation(keys)) {
    if (!type) continue;
    if (type.isUnionType() && type.getTypes().length >= total)
      throw new Error("界面文案引用覆盖全部键，请保留具体键名类型");
    for (const part of type.isUnionType() ? type.getTypes() : [type]) {
      if (part.isStringLiteralType()) markUsed(part.value);
    }
  }
} finally {
  api.close();
}

for (const key of unused) {
  console.error(`未使用的界面文案：${key}`);
  process.exitCode = 1;
}
