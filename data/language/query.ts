import * as z from "zod";
import { 元素, 阶段 } from "../domain";
import { condition, type Numeric, numberNode } from "./ast";
import { subtype } from "./cards";
import { numberOf, 数值 } from "./index";

const name = z.string().min(1);

const test = z.discriminatedUnion("kind", [
  condition,
  z.strictObject({ kind: z.literal("sourcePile"), pile: name }),
  z.strictObject({
    kind: z.literal("sourceDistance"),
    minimum: z.int().positive(),
  }),
  z.strictObject({ kind: z.enum(["attack", "hasCard", "fromSelf", "toSelf"]) }),
  z.strictObject({ kind: z.literal("names"), names: z.array(name).min(1) }),
  z.strictObject({
    kind: z.literal("subtypes"),
    types: z.array(subtype).min(1),
  }),
  z.strictObject({
    kind: z.literal("phases"),
    phases: z.array(z.enum(阶段)).min(1),
  }),
  z.strictObject({ kind: z.literal("response"), name }),
]);
const numbers = z.enum([
  "计算距离",
  "计算费用",
  "计算攻击范围",
  "计算伤害",
  "计算增加伤害",
  "计算每点伤害消耗护盾",
  "计算额外目标距离",
  "计算额外目标数",
  "计算持牌上限",
]);
const checks = z.enum([
  "检查用牌",
  "检查装备",
  "检查跳过阶段",
  "检查卡牌目标",
  "检查手牌响应",
]);
const pile = z.strictObject({ kind: z.literal("pileCount"), pile: name });
const amount = z.strictObject({
  kind: z.enum(["increase", "decrease", "set"]),
  value: z.union([numberNode, pile]),
});
const terms = z.array(test);
const query = z.discriminatedUnion("时机", [
  z.strictObject({ 时机: numbers, 条件: terms, 结果: amount }),
  z.strictObject({ 时机: checks, 条件: terms, 结果: z.literal("禁止") }),
  z.strictObject({
    时机: z.enum(["确定神之眼属性", "确定伤害元素"]),
    条件: terms,
    结果: z.strictObject({ 元素: z.enum(元素) }),
  }),
]);
export type Query = z.infer<typeof query>;
export type Test = z.infer<typeof test>;
export const queries = z
  .array(query)
  .min(1)
  .superRefine((rules, ctx) => {
    for (const rule of rules) {
      const event = rule.时机;
      const invalid = (field: string) =>
        ctx.addIssue({ code: "custom", message: `${event} 无法读取 ${field}` });
      const opponent =
        event === "计算增加伤害" || event === "计算每点伤害消耗护盾";
      const card =
        event === "计算距离" ||
        event === "计算费用" ||
        event === "计算额外目标距离" ||
        event === "计算额外目标数" ||
        event === "计算攻击范围" ||
        event === "检查卡牌目标" ||
        event === "检查手牌响应" ||
        event === "检查装备" ||
        event === "检查用牌";
      function check(n: Numeric): void {
        switch (n.kind) {
          case "variable":
            if (
              opponent &&
              ["目标生命", "目标生命上限", "目标护盾"].includes(n.name)
            )
              return;
            if (n.name === "伤害" && event === "计算伤害") return;
            invalid(n.name);
            break;
          case "literal":
          case "hp":
          case "ap":
          case "available":
          case "playDamage":
            break;
          case "add":
          case "minimum":
          case "multiply":
          case "floorDivide":
            if (
              n.kind === "floorDivide" &&
              (n.right.kind !== "literal" || !n.right.value)
            )
              invalid("非法除数");
            check(n.left);
            check(n.right);
            break;
          case "phaseAP":
          case "zoneCount":
          case "lostHp":
          case "length":
            invalid("选牌结果");
            break;
          default:
            n satisfies never;
        }
      }
      if (typeof rule.结果 === "object" && "value" in rule.结果)
        if (rule.结果.value.kind !== "pileCount") check(rule.结果.value);
      for (const term of rule.条件) {
        switch (term.kind) {
          case "equal":
          case "atLeast":
            check(term.left);
            check(term.right);
            break;
          case "sourceDistance":
          case "sourcePile":
            if (event !== "计算伤害") invalid(term.kind);
            break;
          case "fromSelf":
          case "toSelf":
            if (event !== "计算距离") invalid(term.kind);
            break;
          case "attack":
            if (!card && !opponent) invalid(term.kind);
            break;
          case "hasCard":
          case "subtypes":
          case "names":
            if (!card) invalid(term.kind);
            break;
          case "phases":
            if (event !== "检查跳过阶段") invalid("阶段");
            break;
          case "response":
            if (event !== "检查手牌响应") invalid("响应牌");
            break;
          default:
            term satisfies never;
        }
      }
    }
  });

const field = (name: string) => new 数值(() => ({ kind: "variable", name }));
export const 生命 = new 数值(() => ({ kind: "hp" })),
  目标生命 = field("目标生命"),
  目标生命上限 = field("目标生命上限"),
  目标护盾 = field("目标护盾"),
  伤害 = field("伤害");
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
type Amount = number | 数值 | z.infer<typeof pile>;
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
