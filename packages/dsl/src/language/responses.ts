import type { AutomaticResponse } from "../ir";
import type { Step } from "./ast";
import { reference } from "./compiler";

import { type Amount, numberOf, 数值 } from "./expressions";
import { 立即执行 } from "./flow";
import { 牌集合, 角色 } from "./references";

export function 抵消伤害(count: Amount): Step {
  return (scope) => ({ kind: "reduceDamage", count: numberOf(count, scope) });
}
export const 取消本次 = ({ 取消本次 }: { 取消本次: Step }) => 取消本次;
type 牌区条件 = NonNullable<AutomaticResponse["有牌"]>;
type 响应时机 = Extract<AutomaticResponse["时机"], string>;
export function 当有牌<T extends 响应时机>(
  时机: T,
  有牌: 牌区条件 & {
    持有者:
      | "自己"
      | (T extends "其它角色进入结束阶段"
          ? "阶段角色"
          : T extends "受到有来源伤害前"
            ? "伤害来源"
            : never);
  },
  效果: (
    牌: 牌集合,
    能力: T extends "受到有来源伤害前" ? { 取消本次: Step } : unknown,
  ) => Step,
): AutomaticResponse {
  const key = Symbol("区域牌");
  const 取消本次: Step = () => ({ kind: "cancel", event: "伤害结算前" });
  const step = 效果(new 牌集合((s) => reference(key, s)), { 取消本次 });
  return { 时机, 有牌, 效果: step(new Map([[key, "区域牌"]])) };
}
export function 当(
  时机: "受到有来源伤害前",
  效果: (能力: { 抵消伤害: typeof 抵消伤害; 取消本次: Step }) => Step,
  条件?: { 来源在攻击范围内: true },
): AutomaticResponse;
export function 当(
  时机: Exclude<响应时机, "受到有来源伤害前">,
  效果: () => Step,
): AutomaticResponse;
export function 当(
  时机: Extract<AutomaticResponse["时机"], { 元素: unknown }>,
  效果: (能力: { 取消本次: Step }) => Step,
): AutomaticResponse;
export function 当(
  时机: AutomaticResponse["时机"],
  效果: (能力: { 取消本次: Step; 抵消伤害: typeof 抵消伤害 }) => Step,
  条件?: { 来源在攻击范围内: true },
): AutomaticResponse {
  const 取消本次: Step = () => {
    if (时机 === "受到有来源伤害前")
      return { kind: "cancel", event: "伤害结算前" };
    if (typeof 时机 === "string" || !("元素" in 时机))
      throw new Error("该时机不能取消");
    return { kind: "cancel", event: 时机.事件 };
  };
  return { 时机, ...条件, 效果: 效果({ 取消本次, 抵消伤害 })(new Map()) };
}
export function 移入角色牌上后(
  条件: Omit<Extract<AutomaticResponse["时机"], { 事件: "牌移动后" }>, "事件">,
  执行: (牌: 牌集合, 持有者: 角色) => Step,
): AutomaticResponse {
  const cards = Symbol("区域牌"),
    owner = Symbol("持有者");
  const body = 执行(
    new 牌集合((s) => reference(cards, s)),
    new 角色((s) => reference(owner, s)),
  );
  return {
    时机: { 事件: "牌移动后", ...条件 },
    效果: body(
      new Map([
        [cards, "区域牌"],
        [owner, "持有者"],
      ]),
    ),
  };
}
export const 曾发动 = (skill: string) => () => ({
  kind: "activated" as const,
  skill,
});
export const 减少行动点上限 =
  (count: Amount): Step =>
  (s) => ({ kind: "reduceAPLimit", count: numberOf(count, s) });
export function 失去积分后(
  名称: string,
  曾发动: string,
  执行: (数量: 数值) => Step,
): AutomaticResponse {
  return {
    时机: { 事件: "失去积分", 名称, 曾发动 },
    效果: 执行(new 数值(() => ({ kind: "variable", name: "失去数量" })))(
      new Map(),
    ),
  };
}
export const 减少生命上限 =
  (count: Amount): Step =>
  (s) => ({ kind: "reduceHPLimit", count: numberOf(count, s) });
export const 本回合禁止其它角色 =
  (operations: ("使用手牌" | "打出手牌")[], ...cards: string[]): Step =>
  () => ({ kind: "restrictOthers", operations, cards });
export const 抵消本次伤害 = (count: Amount) => 立即执行(抵消伤害(count));
export const 移除所选目标 = { kind: "removeTargets" } as const;
export const 移除自己这个目标 = { kind: "cancelTarget" } as const;
