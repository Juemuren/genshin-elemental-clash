import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isStringLiteral,
  isTemplateExpression,
  type Node,
} from "typescript/unstable/ast";
import { API } from "typescript/unstable/sync";

const { events }: { events: Record<string, string> } = JSON.parse(
  readFileSync("apps/web/ui/i18n/locales/zh-CN/messages.json", "utf8"),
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

const ui: Record<string, Record<string, string>> = JSON.parse(
  readFileSync("apps/web/ui/i18n/locales/zh-CN/ui.json", "utf8"),
);
const unused = new Set(
  Object.entries(ui).flatMap(([group, entries]) =>
    Object.keys(entries).map((key) => `${group}.${key}`),
  ),
);
function markUsed(key: string) {
  unused.delete(key.replace(/^ui\./, ""));
}

const api = new API();
try {
  const config = resolve("apps/web/tsconfig.json");
  const project = api
    .updateSnapshot({ openProjects: [config] })
    .getProject(config);
  if (!project) throw new Error(`无法加载 TypeScript 项目：${config}`);
  const { program, checker } = project;

  const templates: Node[] = [];
  function visit(node: Node) {
    if (isStringLiteral(node)) markUsed(node.text);
    if (isTemplateExpression(node)) templates.push(node);
    node.forEachChild(visit);
  }
  for (const path of globSync("apps/web/ui/**/*.{ts,tsx}")) {
    const file = program.getSourceFile(resolve(path));
    if (!file) throw new Error(`项目中找不到界面源码：${path}`);
    visit(file);
  }
  for (const type of checker.getTypeAtLocation(templates)) {
    if (!type) continue;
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
