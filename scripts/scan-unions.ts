import { globSync } from "node:fs";
import { relative, resolve } from "node:path";
import {
  isBinaryExpression,
  isCaseClause,
  isSwitchStatement,
  type Node,
  SyntaxKind,
} from "typescript/unstable/ast";
import { API, type Type, TypeFlags } from "typescript/unstable/sync";

const equality = new Set<SyntaxKind>([
  SyntaxKind.EqualsEqualsToken,
  SyntaxKind.EqualsEqualsEqualsToken,
  SyntaxKind.ExclamationEqualsToken,
  SyntaxKind.ExclamationEqualsEqualsToken,
]);

function literal(type: Type | undefined) {
  if (type?.isStringLiteralType() || type?.isNumberLiteralType())
    return type.value;
}

function members(type: Type | undefined) {
  if (!type?.isUnionType()) return;
  const values = new Set<string | number>();
  for (const part of type.getTypes()) {
    if (part.flags & (TypeFlags.Null | TypeFlags.Undefined)) continue;
    const value = literal(part);
    if (value === undefined) return;
    values.add(value);
  }
  if (values.size > 1) return [...values].sort();
}

export function scan(configs: string[]) {
  const api = new API();
  const files = new Set<string>();
  const findings: {
    path: string;
    line: number;
    form: string;
    expression: string;
    values: (string | number)[];
    missing?: (string | number)[];
  }[] = [];
  try {
    const snapshot = api.updateSnapshot({ openProjects: configs });
    const owners = new Map<string, string>();
    for (const config of configs) {
      for (const name of snapshot.getProject(config)?.rootFiles ?? [])
        owners.set(name, config);
    }
    for (const config of configs) {
      const project = snapshot.getProject(config);
      if (!project) throw new Error(config);
      for (const name of project.program.getSourceFileNames()) {
        // 优先用源码所属项目的配置，只被间接引用的文件随引用方扫描。
        if (owners.has(name) && owners.get(name) !== config) continue;
        const path = relative(process.cwd(), name).replaceAll("\\", "/");
        if (
          files.has(path) ||
          path.startsWith("../") ||
          path.includes("node_modules/") ||
          !/\.tsx?$/.test(path)
        )
          continue;
        files.add(path);
        const file = project.program.getSourceFile(name);
        if (!file) throw new Error(path);
        // 每个文件批量查询一次，避免逐个表达式与 TypeScript 服务通信。
        const nodes: Node[] = [];
        const checks: (() => void)[] = [];
        function query(node: Node) {
          const index = nodes.push(node) - 1;
          return () => types[index];
        }
        const visit = (node: Node) => {
          if (
            isBinaryExpression(node) &&
            equality.has(node.operatorToken.kind) &&
            node.left.kind !== SyntaxKind.TypeOfExpression &&
            node.right.kind !== SyntaxKind.TypeOfExpression
          ) {
            const left = query(node.left),
              right = query(node.right);
            checks.push(() => {
              for (const [subject, target] of [
                [left(), right()],
                [right(), left()],
              ]) {
                const value = literal(target);
                if (value === undefined) continue;
                const values = members(subject);
                if (values?.includes(value)) {
                  findings.push({
                    path,
                    line:
                      file.getLineAndCharacterOfPosition(node.getStart()).line +
                      1,
                    form: "comparison",
                    expression: node.getText(),
                    values,
                  });
                }
              }
            });
          }
          if (isSwitchStatement(node)) {
            const subject = query(node.expression);
            const cases = node.caseBlock.clauses
              .filter(isCaseClause)
              .map((c) => query(c.expression));
            checks.push(() => {
              const values = members(subject());
              if (!values) return;
              const covered = new Set(cases.map((c) => literal(c())));
              const missing = values.filter((value) => !covered.has(value));
              if (missing.length)
                findings.push({
                  path,
                  line:
                    file.getLineAndCharacterOfPosition(node.getStart()).line +
                    1,
                  form: "switch",
                  expression: node.expression.getText(),
                  values,
                  missing,
                });
            });
          }
          node.forEachChild(visit);
        };
        visit(file);
        const types = project.checker.getTypeAtLocation(nodes);
        for (const check of checks) check();
      }
    }
    return { files: [...files], findings };
  } finally {
    api.close();
  }
}

if (import.meta.main) {
  const result = scan(
    globSync([
      "tsconfig.json",
      "apps/*/tsconfig.json",
      "packages/*/tsconfig.json",
    ]).map((p) => resolve(p)),
  );
  if (process.argv.includes("--json")) console.log(JSON.stringify(result));
  else {
    console.log(result.files.length, "files");
    const counts = new Map<string, number>();
    for (const { path, form } of result.findings) {
      const group = path
        .split("/")
        .slice(0, /^(apps|packages)\//.test(path) ? 2 : 1)
        .join("/");
      const key = `${group} ${form}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const [key, count] of [...counts].sort()) console.log(key, count);
  }
}
