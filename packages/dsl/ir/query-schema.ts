import * as z from "zod";
import { 元素, 阶段 } from "../domain";
import { condition, type Numeric, numberNode } from "./numeric";
import { subtype } from "./subtype";

const name = z.string().min(1);

const test = z.discriminatedUnion("kind", [
  condition,
  z.strictObject({ kind: z.literal("usedThisTurn") }),
  z.strictObject({ kind: z.literal("sourcePile"), pile: name }),
  z.strictObject({
    kind: z.literal("sourceDistance"),
    minimum: z.int().positive(),
  }),
  z.strictObject({
    kind: z.enum(["attack", "hasCard", "fromSelf", "fromOther", "toSelf"]),
  }),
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
export const numbers = z.enum([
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
export const checks = z.enum([
  "检查用牌",
  "检查装备",
  "检查跳过阶段",
  "检查卡牌目标",
  "检查手牌响应",
]);
export const pile = z.strictObject({
  kind: z.literal("pileCount"),
  pile: name,
  自己放置于事件角色: z.literal(true).optional(),
});
export const amount = z.strictObject({
  kind: z.enum(["increase", "decrease", "set"]),
  value: z.union([
    numberNode,
    pile,
    z.strictObject({ kind: z.literal("livingCount") }),
  ]),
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
      if (
        typeof rule.结果 === "object" &&
        "value" in rule.结果 &&
        rule.结果.value.kind === "pileCount" &&
        rule.结果.value.自己放置于事件角色 &&
        event !== "计算攻击范围"
      )
        ctx.addIssue({
          code: "custom",
          message: "全场牌堆修正需要攻击范围事件",
        });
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
          case "subtract":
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
          case "living":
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
        if (
          rule.结果.value.kind !== "pileCount" &&
          rule.结果.value.kind !== "livingCount"
        )
          check(rule.结果.value);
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
          case "usedThisTurn":
            break;
          case "fromOther":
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
