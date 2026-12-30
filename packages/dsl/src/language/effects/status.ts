import type { Instruction } from "../../ir";
import type { Step } from "../ast";

import { type Amount, numberOf } from "../expressions";
import { 自己, type 角色 } from "../references";

export const 免费用牌 =
  (count: Amount): Step =>
  (s) => ({ kind: "freeCards", count: numberOf(count, s) });
export const 本回合增加攻击范围 =
  (count: Amount): Step =>
  (s) => ({ kind: "extraRanges", count: numberOf(count, s) });
export function 本回合禁止(
  target: 角色,
  rule: Extract<Instruction, { kind: "restrict" }>["rule"],
): Step {
  return (s) => ({ kind: "restrict", target: target.build(s), rule });
}
export function 增加护盾(count: Amount, target = 自己): Step {
  return (s) => ({
    kind: "shield",
    target: target.build(s),
    count: numberOf(count, s),
  });
}
export function 进入状态(target: 角色, status: string): Step {
  return (s) => ({ kind: "status", target: target.build(s), status });
}
export function 脱离全部状态(target: 角色): Step {
  return (s) => ({ kind: "clearStatuses", target: target.build(s) });
}
export function 本回合距离({
  从,
  到,
  设为,
}: {
  从: 角色;
  到: 角色;
  设为: number;
}): Step {
  return (scope) => ({
    kind: "turnDistance",
    from: 从.build(scope),
    to: 到.build(scope),
    distance: 设为,
  });
}
