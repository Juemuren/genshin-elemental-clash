import * as ts from "typescript/unstable/ast";

const displayPositions = new Map<
  string,
  {
    ignoredTags?: string[];
    allowedValues?: string[];
  }
>([
  ["children", { allowedValues: ["PDF", "U+"] }],
  ["title", {}],
  [
    "placeholder",
    { allowedValues: ["https://", "http://localhost:…/v1", "https://…/v1"] },
  ],
  ["alt", {}],
  ["aria-label", {}],
  ["aria-description", {}],
  ["aria-valuetext", {}],
  ["aria-roledescription", {}],
  ["label", { ignoredTags: ["BotPicker"] }], // 人机操作标识
  ["text", {}],
  ["description", {}],
  ["hint", { ignoredTags: ["IconButton"] }], // 按键命令
  ["tooltip", {}],
  ["caption", {}],
  ["message", {}],
]);

// 只追踪直接参与显示的值，跳过条件、索引、回调以及普通函数参数。
function displayPosition(node: ts.Node) {
  for (
    let child = node, parent = node.parent;
    parent;
    child = parent, parent = parent.parent
  ) {
    if (ts.isJsxAttribute(parent)) {
      const rule = displayPositions.get(parent.name.getText());
      if (!rule?.ignoredTags) return rule;
      const element = parent.parent.parent;
      if (
        (ts.isJsxOpeningElement(element) ||
          ts.isJsxSelfClosingElement(element)) &&
        rule.ignoredTags.includes(element.tagName.getText())
      )
        return;
      return rule;
    }
    if (ts.isJsxElement(parent) || ts.isJsxFragment(parent))
      return displayPositions.get("children");
    if (
      ts.isJsxExpression(parent) ||
      ts.isParenthesizedExpression(parent) ||
      ts.isAsExpression(parent) ||
      ts.isNonNullExpression(parent) ||
      ts.isTemplateSpan(parent) ||
      ts.isTemplateExpression(parent)
    )
      continue;
    if (ts.isConditionalExpression(parent) && parent.condition !== child)
      continue;
    if (ts.isBinaryExpression(parent)) {
      const op = parent.operatorToken.getText();
      if (
        op === "+" ||
        op === "??" ||
        op === "||" ||
        (op === "&&" && parent.right === child)
      )
        continue;
    }
    if (
      ts.isCallExpression(parent) &&
      ts.isPropertyAccessExpression(parent.expression) &&
      parent.expression.name.getText() === "join" &&
      parent.arguments[0] === child
    )
      continue;
    return;
  }
}

export function fixedJsxText(node: ts.Node) {
  let value: string;
  if (ts.isJsxText(node)) value = node.getText();
  else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    value = node.text;
  else if (ts.isTemplateExpression(node))
    value = [
      node.head.text,
      ...node.templateSpans.map((span) => span.literal.text),
    ].join(" ");
  else return;
  value = value.trim();
  if (!/\p{L}/u.test(value)) return;
  const rule = displayPosition(node);
  if (rule && !rule.allowedValues?.includes(value)) return value;
}
