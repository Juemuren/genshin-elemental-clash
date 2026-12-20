import { globSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { parseSync, Visitor } from "vite";

const allowed: Record<string, string[]> = {
  dsl: [],
  data: ["dsl"],
  engine: ["dsl"],
  content: ["dsl", "data", "engine"],
  controllers: ["content", "engine"],
  publication: ["data", "dsl"],
  web: ["dsl", "data", "engine", "content", "controllers"],
};

function manifest(path: string) {
  return JSON.parse(readFileSync(path, "utf8")) as {
    name: string;
    dependencies: Record<string, string>;
    exports?: Record<string, string>;
  };
}
const workspaces = new Map(
  globSync("{apps,packages}/*/package.json").map((path) => [
    dirname(path),
    manifest(path),
  ]),
);
const entries = new Map(
  [...workspaces.values()].map((pkg) => [pkg.name, pkg.exports]),
);
function report(path: string, reason: string) {
  console.error(path, reason);
  process.exitCode = 1;
}

for (const [dir, pkg] of workspaces) {
  const name = pkg.name.slice(5);
  const targets = allowed[name];
  if (!targets) throw new Error(`未定义工作区边界 ${pkg.name}`);
  for (const [dep, version] of Object.entries(pkg.dependencies)) {
    if (name === "engine" && dep !== "@gec/dsl")
      report(dir, `引擎禁止依赖 ${dep}`);
    if (
      dep.startsWith("@gec/") &&
      (!targets.includes(dep.slice(5)) ||
        version !== "workspace:*" ||
        !entries.has(dep))
    )
      report(dir, `禁止依赖 ${dep}`);
  }
  for (const file of globSync("**/*.{ts,tsx,mjs,js,jsx,mts}", {
    cwd: dir,
    exclude: ["**/node_modules/**", "**/dist/**"],
  })) {
    const path = resolve(dir, file);
    function check(source: string) {
      if (source.startsWith(".") || source.startsWith("/")) {
        const target = source.startsWith("/")
          ? resolve(source.slice(1))
          : resolve(dirname(path), source);
        const local = relative(dir, target);
        if (local !== ".." && !local.startsWith(`..${sep}`)) return;
        const shared = relative(".", target).split(sep)[0];
        if (
          (["web", "publication"].includes(name) &&
            ["assets", "docs"].includes(shared)) ||
          (["web", "publication"].includes(name) &&
            target === resolve("package.json"))
        )
          return;
        report(path, `禁止跨包路径 ${source}`);
        return;
      }
      if (name === "publication" && source.startsWith("node:")) return;
      const parts = source.split("/");
      const dep = parts.splice(0, source.startsWith("@") ? 2 : 1).join("/");
      if (!Object.hasOwn(pkg.dependencies, dep))
        report(path, `未声明依赖 ${dep}`);
      if (dep.startsWith("@gec/")) {
        const key = parts.length ? `./${parts.join("/")}` : ".";
        if (!Object.hasOwn(entries.get(dep) ?? {}, key))
          report(path, `未公开入口 ${source}`);
      }
    }
    const { program, errors } = parseSync(path, readFileSync(path, "utf8"));
    if (errors.length) throw new Error(`${path} ${errors[0].message}`);
    new Visitor({
      CallExpression(node) {
        const callee = node.callee;
        if (
          callee.type !== "MemberExpression" ||
          callee.object.type !== "MetaProperty" ||
          callee.property.type !== "Identifier" ||
          callee.property.name !== "glob"
        )
          return;
        const first = node.arguments[0];
        for (const pattern of first?.type === "ArrayExpression"
          ? first.elements
          : [first]) {
          if (pattern?.type === "Literal" && typeof pattern.value === "string")
            check(pattern.value.replace(/^!/, ""));
          else report(path, "模板匹配需要明确路径");
        }
      },
      ImportDeclaration(node) {
        check(node.source.value);
      },
      ExportAllDeclaration(node) {
        check(node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source) check(node.source.value);
      },
      TSImportType(node) {
        check(node.source.value);
      },
      ImportExpression(node) {
        if (
          node.source.type === "Literal" &&
          typeof node.source.value === "string"
        )
          check(node.source.value);
        else report(path, "动态导入需要明确路径");
      },
    }).visit(program);
  }
}
