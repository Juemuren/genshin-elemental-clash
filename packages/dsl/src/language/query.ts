import type * as z from "zod";
import type { 元素, 阶段 } from "../domain";
import type {
  amount,
  checks,
  numbers,
  pile,
  Query,
  Test,
} from "../ir/query-schema";
import type { subtype } from "./cards";
import { numberOf, 数值 } from "./expressions";

export { type Query, queries, type Test } from "../ir/query-schema";
export const 本回合已发动 = { kind: "usedThisTurn" } as const;
export const 自己放置在事件角色牌上张数 = (
  名称: string,
): z.infer<typeof pile> => ({
  kind: "pileCount",
  pile: 名称,
  自己放置于事件角色: true,
});
const field = (name: string) => new 数值(() => ({ kind: "variable", name }));
export const 生命 = new 数值(() => ({ kind: "hp" })),
  目标生命 = field("目标生命"),
  目标生命上限 = field("目标生命上限"),
  目标护盾 = field("目标护盾"),
  伤害 = field("伤害");
export const 从其他角色 = { kind: "fromOther" } as const;
export const 从自己 = { kind: "fromSelf" } as const,
  到自己 = { kind: "toSelf" } as const,
  用牌时 = { kind: "hasCard" } as const,
  攻击牌 = { kind: "attack" } as const;
export const 牌名为 = (...names: string[]): Test => ({ kind: "names", names });
export const 子类型为 = (...types: z.infer<typeof subtype>[]): Test => ({
  kind: "subtypes",
  types,
});
export const 阶段为 = (...phases: (typeof 阶段)[number][]): Test => ({
  kind: "phases",
  phases,
});
export const 响应牌为 = (name: string): Test => ({ kind: "response", name });
export const 角色牌上张数 = (名称: string): z.infer<typeof pile> => ({
  kind: "pileCount",
  pile: 名称,
});
export const 存活人数 = { kind: "livingCount" } as const;
type Amount = typeof 存活人数 | number | 数值 | z.infer<typeof pile>;
function queryAmount(n: Amount) {
  return typeof n === "number" || n instanceof 数值
    ? numberOf(n, new Map())
    : n;
}
export const 增加 = (n: Amount) => ({
  kind: "increase" as const,
  value: queryAmount(n),
});
export const 减少 = (n: Amount) => ({
  kind: "decrease" as const,
  value: queryAmount(n),
});
export const 设为 = (n: Amount) => ({
  kind: "set" as const,
  value: queryAmount(n),
});

export const 来源到自己距离至少 = (minimum: number) => ({
  kind: "sourceDistance" as const,
  minimum,
});
export const 来源角色牌上有 = (pile: string) => ({
  kind: "sourcePile" as const,
  pile,
});
type Term = Test | ReturnType<数值["至少"]>;
const compile = (terms: Term[]) =>
  terms.map((t) => (typeof t === "function" ? t(new Map()) : t));
type WithoutPrefix<S, P extends string> = S extends `${P}${infer Tail}`
  ? Tail
  : never;
export function 计算(
  项目: WithoutPrefix<z.infer<typeof numbers>, "计算">,
  结果: z.infer<typeof amount>,
  ...条件: Term[]
): Query {
  return { 时机: `计算${项目}`, 条件: compile(条件), 结果 };
}
export function 禁止(
  操作: WithoutPrefix<z.infer<typeof checks>, "检查">,
  ...条件: Term[]
): Query {
  return { 时机: `检查${操作}`, 条件: compile(条件), 结果: "禁止" };
}
export function 元素为(
  项目: "神之眼属性" | "伤害元素",
  属性: (typeof 元素)[number],
  ...条件: Term[]
): Query {
  return { 时机: `确定${项目}`, 条件: compile(条件), 结果: { 元素: 属性 } };
}
