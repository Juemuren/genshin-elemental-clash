import type { Instruction } from "../../ir";
import type { Step } from "../ast";
import { reference } from "../compiler";

import { type Amount, numberOf, 数值 } from "../expressions";
import { 自己, type 角色 } from "../references";

export function 减少行动点(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "loseAP",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
type 可跳过阶段 = "摸牌阶段" | "出牌阶段" | "弃牌阶段";
export function 跳过阶段(
  target: 角色,
  first: 可跳过阶段,
  ...rest: 可跳过阶段[]
): Step {
  return (scope) => ({
    kind: "skipPhases",
    target: target.build(scope),
    phases: [first, ...rest],
  });
}
export function 回复行动点(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "restoreAP",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 获得积分(point: string, count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "gainPoints",
    point,
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 回复生命(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "heal",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 跳过摸牌阶段(): Step {
  return () => ({ kind: "skip", phase: "摸牌阶段" });
}

export function 流失生命(count: Amount): Step {
  return (s) => ({ kind: "loseHp", count: numberOf(count, s) });
}
export function 回复生命至(value: number): Step {
  return () => ({ kind: "healTo", value });
}
export function 消耗全部(
  resource: Extract<Instruction, { kind: "consume" }>["resource"],
  执行: (x: 数值) => Step,
): Step {
  const key = Symbol("消耗");
  const body = 执行(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `消耗${s.size}`;
    return {
      kind: "consume",
      resource,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
