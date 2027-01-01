import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { parseSync, Visitor } from "vite";

const allowed: Record<string, string[]> = {
  root: [
    "web",
    "data",
    "dsl",
    "content",
    "ai",
    "controllers",
    "engine",
    "markdown",
  ],
  dsl: [],
  data: ["dsl"],
  engine: ["dsl"],
  content: ["dsl", "data", "engine"],
  ai: ["content", "controllers", "engine"],
  controllers: ["content", "engine"],
  markdown: [],
  publication: ["data", "dsl", "markdown"],
  web: ["dsl", "data", "engine", "content", "ai", "controllers", "markdown"],
};

function manifest(path: string) {
  return JSON.parse(readFileSync(path, "utf8")) as {
    name: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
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

const dependencies = new Map<string, Set<string>>();
function edge(from: string, to: string) {
  const target = [to, `${to}.ts`, resolve(to, "index.ts")].find(
    (file) => file.endsWith(".ts") && existsSync(file),
  );
  if (!target) return;
  const imports = dependencies.get(from) ?? new Set<string>();
  imports.add(target);
  dependencies.set(from, imports);
}

workspaces.set(".", manifest("package.json"));
for (const [dir, pkg] of workspaces) {
  const root = dir === ".";
  const name = root ? "root" : pkg.name.slice(5);
  const targets = allowed[name];
  if (!targets) throw new Error(`未定义工作区边界 ${pkg.name}`);
  for (const [dep, version] of Object.entries({
    ...pkg.dependencies,
    ...pkg.devDependencies,
  })) {
    if (
      name === "engine" &&
      dep !== "@gec/dsl" &&
      Object.hasOwn(pkg.dependencies ?? {}, dep)
    )
      report(dir, `引擎禁止依赖 ${dep}`);
    if (
      dep.startsWith("@gec/") &&
      (!targets.includes(dep.slice(5)) ||
        version !== "workspace:*" ||
        !entries.has(dep))
    )
      report(dir, `禁止依赖 ${dep}`);
  }
  for (const file of globSync(
    root
      ? "{tests,scripts}/**/*.{ts,tsx,mjs,js,jsx,mts}"
      : "**/*.{ts,tsx,mjs,js,jsx,mts}",
    {
      cwd: dir,
      exclude: ["**/node_modules/**", "**/dist/**"],
    },
  )) {
    const path = resolve(dir, file);
    const browserTest =
      name === "web" && file.startsWith(`tests${sep}e2e${sep}`);
    const test =
      root || file.startsWith(`tests${sep}`) || file === "playwright.config.ts";
    function check(source: string) {
      if (source.startsWith(".") || source.startsWith("/")) {
        const target = source.startsWith("/")
          ? resolve(source.slice(1))
          : resolve(dirname(path), source);
        edge(path, target);
        const local = relative(dir, target);
        if (!test && local.startsWith(`tests${sep}`))
          report(path, "生产代码不能导入测试文件");
        if (root) {
          if (
            local.startsWith(`scripts${sep}`) ||
            (file.startsWith(`tests${sep}`) && local.startsWith(`tests${sep}`))
          )
            return;
        } else if (local !== ".." && !local.startsWith(`..${sep}`)) return;
        const shared = relative(".", target).split(sep)[0];
        if (
          (["web", "publication"].includes(name) &&
            (shared === "assets" || shared === "docs")) ||
          (["web", "publication"].includes(name) &&
            target === resolve("package.json"))
        )
          return;
        report(path, `禁止跨包路径 ${source}`);
        return;
      }
      if ((test || name === "publication") && source.startsWith("node:"))
        return;
      const parts = source.split("/");
      const dep = parts.splice(0, source.startsWith("@") ? 2 : 1).join("/");
      if (
        !Object.hasOwn(pkg.dependencies ?? {}, dep) &&
        !(test && Object.hasOwn(pkg.devDependencies ?? {}, dep))
      )
        report(path, `未声明依赖 ${dep}`);
      if (dep.startsWith("@gec/")) {
        const key = parts.length ? `./${parts.join("/")}` : ".";
        const entry = entries.get(dep)?.[key];
        if (entry && dep === "@gec/dsl")
          edge(path, resolve("packages/dsl", entry));
        if (!test && entries.get(dep)?.[key]?.startsWith("./tests/"))
          report(path, `禁止使用测试入口 ${source}`);
        if (!Object.hasOwn(entries.get(dep) ?? {}, key))
          report(path, `未公开入口 ${source}`);
      }
    }
    const { program, errors } = parseSync(path, readFileSync(path, "utf8"));
    if (errors[0]) throw new Error(`${path} ${errors[0].message}`);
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
        else if (!browserTest) report(path, "动态导入需要明确路径");
      },
    }).visit(program);
  }
}

function checkRuntime(root: string) {
  const visited = new Set<string>();
  function visit(path: string, chain: string[]) {
    if (visited.has(path)) return;
    visited.add(path);
    const route = [...chain, relative(".", path)];
    // 牌、目标和元素的共享定义也供运行时校验使用。
    const module = relative(resolve("packages/dsl/src/language"), path);
    if (
      !module.startsWith("..") &&
      !["cards.ts", "card-effects.ts", "targets.ts", "elements.ts"].includes(
        module,
      )
    ) {
      report(root, `运行时不能依赖编写层：${route.join(" → ")}`);
      return;
    }
    for (const target of dependencies.get(path) ?? []) visit(target, route);
  }
  visit(resolve(root), []);
}
for (const root of [
  "packages/engine/src/index.ts",
  "packages/engine/src/program/interpreter.ts",
  "packages/dsl/src/runtime/program.ts",
  "packages/dsl/src/ir/index.ts",
])
  checkRuntime(root);
