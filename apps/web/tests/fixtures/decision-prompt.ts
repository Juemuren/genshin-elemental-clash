// 元素编码也是 JSON。按决策对象的字段定位，允许标题和围栏长度变化。
export const decisionBlock =
  /^`{3,}json\s+(\{(?=[^`]*"offers"\s*:)[\s\S]*?\})\s+`{3,}$/m;

export function readDecision(prompt: string | undefined) {
  const data = prompt?.match(decisionBlock)?.[1];
  if (!data) throw new Error("缺少当前局面与可选操作的 JSON 代码块");
  return JSON.parse(data);
}
