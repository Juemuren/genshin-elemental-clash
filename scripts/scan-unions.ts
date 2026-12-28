import { globSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";
import {
  isCaseClause,
  isConditionalExpression,
  isSwitchStatement,
  isVariableDeclaration,
  type Node,
  type SwitchStatement,
} from "typescript/unstable/ast";
import {
  API,
  type Project,
  type Type,
  TypeFlags,
} from "typescript/unstable/sync";

function localPath(name: string) {
  const path = relative(process.cwd(), name).replaceAll("\\", "/");
  if (
    isAbsolute(path) ||
    path.startsWith("../") ||
    path.includes("node_modules/") ||
    !/\.tsx?$/.test(path)
  )
    return;
  return path;
}

// 优先看联合本身的声明，避免把引用浏览器类型的本地参数算成项目定义。
function projectUnion(project: Project, expression: Node, type: Type) {
  const reference = project.checker.getSymbolAtLocation(expression);
  const declared = reference && project.checker.getTypeOfSymbol(reference);
  const symbol =
    type.getAliasSymbol() ??
    type.getSymbol() ??
    declared?.getAliasSymbol() ??
    reference;
  return symbol?.declarations.some((handle) => {
    if (!localPath(handle.path)) return false;
    const declaration = handle.resolve();
    return !(
      declaration &&
      isVariableDeclaration(declaration) &&
      !declaration.type &&
      declaration.initializer &&
      isConditionalExpression(declaration.initializer)
    );
  });
}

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

function missingCases(project: Project, node: SwitchStatement) {
  const file = node.getSourceFile();
  const comment = file.text.slice(node.getFullStart(), node.getStart());
  if (/(?:^|\n)[ \t]*\/\/ 部分匹配：[ \t]*\S[^\n]*\n[ \t]*$/.test(comment))
    return;
  const cases = node.caseBlock.clauses.filter(isCaseClause);
  const [subject, ...labels] = project.checker.getTypeAtLocation([
    node.expression,
    ...cases.map((c) => c.expression),
  ]);
  const values = members(subject);
  if (!subject || !values) return;
  const covered = new Set(labels.map(literal));
  const missing = values.filter((value) => !covered.has(value));
  if (missing.length && projectUnion(project, node.expression, subject))
    return missing;
}

export function scan(configs: string[]) {
  const api = new API();
  const files = new Set<string>();
  const findings: {
    path: string;
    line: number;
    expression: string;
    missing: (string | number)[];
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
        const path = localPath(name);
        if (!path || files.has(path)) continue;
        files.add(path);
        const file = project.program.getSourceFile(name);
        if (!file) throw new Error(path);
        const visit = (node: Node) => {
          if (isSwitchStatement(node)) {
            const missing = missingCases(project, node);
            if (missing)
              findings.push({
                path,
                line:
                  file.getLineAndCharacterOfPosition(node.getStart()).line + 1,
                expression: node.expression.getText(),
                missing,
              });
          }
          node.forEachChild(visit);
        };
        visit(file);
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
    for (const { path, line, expression, missing } of result.findings)
      console.error(
        `${path}:${line} switch (${expression}) 缺少分支：${missing.join("、")}`,
      );
    console.log(
      `已检查 ${result.files.length} 个文件，发现 ${result.findings.length} 处未穷尽的分派。`,
    );
  }
  if (result.findings.length) process.exitCode = 1;
}
