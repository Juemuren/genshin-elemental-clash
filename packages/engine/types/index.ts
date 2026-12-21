import type { Seat } from "./game";

export * from "./game";
export type { GameMessage } from "./game-message";

export function fighterAt<T>(fighters: readonly T[], seat: Seat): T {
  const fighter = fighters[seat];
  if (fighter === undefined) throw new Error(`座位不存在：${seat}`);
  return fighter;
}

export function requireAt<T>(
  items: readonly T[],
  index: number,
  context: string,
): T {
  const item = items[index];
  if (item === undefined) throw new Error(`${context}缺少第 ${index + 1} 项`);
  return item;
}
