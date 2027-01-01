import { globSync } from "node:fs";
import { relative, resolve } from "node:path";
import {
  isBinaryExpression,
  type Node,
  SyntaxKind,
} from "typescript/unstable/ast";
import { API, type Project, SignatureKind } from "typescript/unstable/sync";

function checkOperands({ rootFiles, program, checker }: Project) {
  const operands: Node[] = [];
  function visit(node: Node) {
    if (
      isBinaryExpression(node) &&
      node.operatorToken.kind === SyntaxKind.PlusToken
    ) {
      operands.push(node.left, node.right);
    }
    node.forEachChild(visit);
  }
  for (const path of rootFiles) {
    const file = program.getSourceFile(path);
    if (!file) throw new Error(`项目中找不到源码：${path}`);
    visit(file);
  }

  for (const [index, type] of checker.getTypeAtLocation(operands).entries()) {
    if (!type || !checker.getSignaturesOfType(type, SignatureKind.Call).length)
      continue;
    const node = operands[index];
    if (!node) throw new Error("加法检查缺少操作数位置");
    const file = node.getSourceFile();
    const { line, character } = file.getLineAndCharacterOfPosition(
      node.getStart(),
    );
    console.error(
      `${relative(process.cwd(), file.fileName)}:${line + 1}:${character + 1} 函数 ${node.getText()} 不能直接参与 + 运算，请检查变量引用或调用函数。`,
    );
    process.exitCode = 1;
  }
}

const api = new API();
try {
  const configs = globSync([
    "tsconfig.json",
    "apps/*/tsconfig.json",
    "packages/*/tsconfig.json",
  ]).map((path) => resolve(path));
  const snapshot = api.updateSnapshot({ openProjects: configs });
  for (const config of configs) {
    const project = snapshot.getProject(config);
    if (!project) throw new Error(`无法加载 TypeScript 项目：${config}`);
    checkOperands(project);
  }
} finally {
  api.close();
}
