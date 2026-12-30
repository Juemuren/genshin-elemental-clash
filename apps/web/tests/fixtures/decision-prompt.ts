// 元素编码和当前决策都是 JSON，按章节定位，避免依赖代码块的行数或位置。
export const decisionBlock =
  /^### 当前局面与可选操作\s+```json\n([\s\S]*?)\n```$/m;

export function readDecision(prompt: string | undefined) {
  const data = prompt?.match(decisionBlock)?.[1];
  if (!data) throw new Error("缺少当前局面与可选操作的 JSON 代码块");
  return JSON.parse(data);
}
