import * as z from "zod";
import { 花色 } from "../domain";
import { direct, instruction, type Numeric, validateProgram } from "./ast";
import type { CardTiming } from "./targets";

export const simpleCardStep = z.union([
  z.strictObject({ kind: z.literal("firstTarget"), body: instruction }),
  direct,
  z.strictObject({
    kind: z.literal("bindActor"),
    binding: z.enum(["目标", "事件角色"]),
    body: z.array(direct).min(1),
  }),
  z.strictObject({ kind: z.literal("removeTargets") }),
  z.strictObject({ kind: z.literal("cancelTarget") }),
  z.strictObject({ kind: z.literal("clearEventAura") }),
]);
const reference = z.enum(["判定牌", "当前卡牌"]);
export const cardStep = z.union([
  simpleCardStep,
  z.strictObject({
    kind: z.literal("bySuit"),
    ref: reference,
    cases: z.record(z.enum(花色), z.array(simpleCardStep)),
  }),
  z.strictObject({
    kind: z.literal("byColor"),
    ref: reference,
    cases: z.record(z.enum(["红色", "黑色"]), z.array(simpleCardStep)),
  }),
]);
export type CardStep = z.infer<typeof cardStep>;
type Cases<K extends CardStep["kind"]> =
  Extract<CardStep, { kind: K }> extends { cases: infer C } ? C : never;
function face(ref: z.infer<typeof reference>) {
  return {
    按花色: (cases: Cases<"bySuit">) => ({
      kind: "bySuit" as const,
      ref,
      cases,
    }),
    按颜色: (cases: Cases<"byColor">) => ({
      kind: "byColor" as const,
      ref,
      cases,
    }),
  };
}
export const 判定牌 = face("判定牌");
export const 当前卡牌 = face("当前卡牌");
export function branches(node: CardStep) {
  return "cases" in node ? Object.values(node.cases).flat() : [node];
}
export function validateSteps(
  steps: CardStep[],
  timing: CardTiming,
  hasTargets: boolean,
  ctx: z.RefinementCtx,
  delayed = false,
  tail = true,
) {
  const invalid = (message: string) =>
    ctx.addIssue({ code: "custom", message });
  function count(n: Numeric): void {
    if (n.kind === "variable" || n.kind === "length")
      invalid("卡牌没有该数值绑定");
    if ("left" in n) {
      if (
        n.kind === "floorDivide" &&
        (n.right.kind !== "literal" || !n.right.value)
      )
        invalid("整除需要正整数常量");
      count(n.left);
      count(n.right);
    }
  }
  for (const [index, node] of steps.entries()) {
    if ("cases" in node) {
      if (node.ref === "判定牌" && !delayed) invalid("没有判定牌绑定");
      for (const branch of Object.values(node.cases))
        validateSteps(
          branch,
          timing,
          hasTargets,
          ctx,
          delayed,
          tail && index === steps.length - 1,
        );

      continue;
    }
    if (node.kind === "firstTarget") {
      if (!hasTargets) invalid("打出时没有首名目标");
      if (!tail || index !== steps.length - 1)
        invalid("可能中断的指令须在效果末尾，后续步骤用顺序组合");
      validateProgram({ 时机: "用牌", 效果: node.body }, ctx);
      continue;
    }
    const binding = node.kind === "bindActor" ? node.binding : undefined;
    if (binding === "目标" && !hasTargets) invalid("打出时没有选定目标");
    if (binding === "事件角色" && typeof timing !== "object")
      invalid("当前时机没有事件角色");
    if (node.kind === "clearEventAura") {
      if (
        typeof timing !== "object" ||
        !("自己" in timing) ||
        !timing.自己.every((k) => k === "附着元素后")
      )
        invalid("当前时机没有附着元素");
      continue;
    }
    const body = node.kind === "bindActor" ? node.body : [node];
    for (const step of body) {
      if (
        (step.kind === "damage" || step.kind === "attach") &&
        (!tail || index !== steps.length - 1 || body.length > 1)
      )
        invalid("即时牌的伤害或附着须独立作为末步，后续动作需要结算续体");
      if (step.kind === "removeTargets") {
        if (!hasTargets || timing !== "成为锦囊牌目标后")
          invalid("当前时机不能移除锦囊目标");
        continue;
      }
      if (step.kind === "cancelTarget") {
        if (
          hasTargets ||
          typeof timing === "string" ||
          !("自己" in timing) ||
          !timing.自己.every(
            (k) => k === "成为攻击牌目标后" || k === "请求打出手牌",
          )
        )
          invalid("当前时机不能移除攻击目标");
        continue;
      }
      if (
        step.kind === "skipPhases" &&
        (!delayed || binding !== "目标" || step.target.kind !== "variable")
      )
        invalid("只能为本次判定角色预定跳过阶段");
      if ("count" in step) count(step.count);
      if (step.kind === "reduceDamage") {
        if (
          !hasTargets ||
          typeof timing === "string" ||
          !("自己" in timing) ||
          !timing.自己.every((k) => k === "受到有来源伤害后")
        )
          invalid("当前时机不能抵消伤害");
        continue;
      }
      if (step.kind === "damage" && step.source.kind !== "self")
        invalid("牌伤害须来自使用者");
      const actor = step.target;
      if (actor.kind === "self") continue;
      if (actor.kind === "variable") {
        if (actor.name === binding) continue;
      }
      invalid("当前时机没有该角色绑定");
    }
  }
}
