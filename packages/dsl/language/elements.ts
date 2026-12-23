// 按附着顺序编译组合，保留外部规则只定义单向反应的能力。
export type ReactionInstruction =
  | {
      kind: "damage";
      element: string;
      count: number;
      pool: "self" | "distanceOne";
    }
  | { kind: "attach"; element: string; pool: "distanceOne" }
  | { kind: "retain"; element: string }
  | { kind: "status"; name: string }
  | { kind: "gainPoints"; point: string; count: number }
  | { kind: "loseAll"; resource: "手牌" | "装备" | "AP" | "SP" };

export interface ReactionRule {
  name: string;
  bonus?: Readonly<Record<string, number>>;
  steps?: readonly ReactionInstruction[];
}
export type Reactions = Readonly<
  Record<string, Readonly<Record<string, ReactionRule>>>
>;
export function reactionAt(
  rules: Reactions,
  previous: string,
  incoming: string,
) {
  if (!Object.hasOwn(rules, previous)) return;
  const row = rules[previous];
  return row && Object.hasOwn(row, incoming) ? row[incoming] : undefined;
}
