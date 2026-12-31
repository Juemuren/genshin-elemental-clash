import { globSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fixed, messages } from "@gec/web/resources";
import {
  isCallExpression,
  isIdentifier,
  isPropertyAccessExpression,
  type Node,
} from "typescript/unstable/ast";
import { API } from "typescript/unstable/sync";

import { fixedJsxText } from "./jsx-text.ts";

for (const [key, template] of Object.entries(messages.events)) {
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

const templates = new Map<string, string>();
function collect(tree: object, prefix = "") {
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") templates.set(prefix + key, value);
    else collect(value, `${prefix}${key}.`);
  }
}
collect(fixed);
collect({ messages });
const unused = new Set(templates.keys());
const report = process.argv.includes("--report");
function markUsed(key: string, node: Node) {
  unused.delete(key);
  const template = templates.get(key);
  if (!report || !template) return;
  const file = node.getSourceFile();
  const { line } = file.getLineAndCharacterOfPosition(node.getStart());
  const path = relative(".", file.fileName).replaceAll("\\", "/");
  const fields = Array.from(template.matchAll(/{{\s*(\w+)/g), (m) => m[1]);
  console.log(JSON.stringify({ key, path, line: line + 1, template, fields }));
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
    const literal = fixedJsxText(node);
    if (literal) {
      const file = node.getSourceFile();
      const { line, character } = file.getLineAndCharacterOfPosition(
        node.getStart(),
      );
      const path = relative(".", file.fileName).replaceAll("\\", "/");
      console.error(
        `${path}:${line + 1}:${character + 1} 请将固定文案移入语言资源：${JSON.stringify(literal)}`,
      );
      process.exitCode = 1;
    }
    if (
      isPropertyAccessExpression(node) &&
      isIdentifier(node.expression) &&
      node.expression.text === "fixed"
    ) {
      let access = node;
      while (isPropertyAccessExpression(access.parent)) access = access.parent;
      markUsed(access.getText().slice("fixed.".length), access);
    }
    if (
      isCallExpression(node) &&
      isIdentifier(node.expression) &&
      node.expression.text === "message" &&
      node.arguments[0]
    )
      keys.push(node.arguments[0]);
    if (
      isCallExpression(node) &&
      isIdentifier(node.expression) &&
      ["text", "rich"].includes(node.expression.text) &&
      node.arguments[1]
    ) {
      keys.push(node.arguments[1]);
    }
    node.forEachChild(visit);
  }
  for (const path of globSync("apps/web/src/**/*.{ts,tsx}")) {
    if (resolve(path) === resolve("apps/web/src/shared/i18n/translator.tsx"))
      continue;
    const file = program.getSourceFile(resolve(path));
    if (!file) throw new Error(`项目中找不到界面源码：${path}`);
    visit(file);
  }
  for (const [index, type] of checker.getTypeAtLocation(keys).entries()) {
    const node = keys[index];
    if (!node) throw new Error("文案检查缺少调用位置");
    if (!type) continue;
    if (type.isUnionType() && type.getTypes().length >= total)
      throw new Error("界面文案引用覆盖全部键，请保留具体键名类型");
    for (const part of type.isUnionType() ? type.getTypes() : [type]) {
      if (part.isStringLiteralType()) markUsed(part.value, node);
    }
  }
} finally {
  api.close();
}

for (const key of unused) {
  console.error(`未使用的界面文案：${key}`);
  process.exitCode = 1;
}
