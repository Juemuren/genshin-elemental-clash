import * as z from "zod";
import { direct, type Numeric } from "./ast";
import type { CardTiming } from "./targets";

export const cardStep = z.union([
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
export type CardStep = z.infer<typeof cardStep>;
export function validateSteps(
  steps: CardStep[],
  timing: CardTiming,
  hasTargets: boolean,
  ctx: z.RefinementCtx,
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
        (index !== steps.length - 1 || body.length > 1)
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
