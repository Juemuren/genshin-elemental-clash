import type { ElementName } from "../../domain";
import type { Step } from "../ast";
import { compileRequest, reference } from "../compiler";

import { type Amount, numberOf } from "../expressions";
import { 自己, 角色 } from "../references";

export const 阵亡: Step = () => ({ kind: "defeat" });
export function 对距离一的其他角色(中心: 角色, 执行: (人: 角色) => Step): Step {
  const key = Symbol(),
    body = 执行(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `邻近角色${s.size}`;
    return {
      kind: "nearby",
      center: 中心.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 请求打出(人: 角色, 名称: string, 未打出: Step): Step {
  return requestStep("request", 人, 自己, { 名称 }, () => 未打出);
}
export function 轮流打出(
  先手: 角色,
  后手: 角色,
  要求: { 名称: string } | { 子类型: "攻击牌" },
  停止: (停止者: 角色, 另一方: 角色) => Step,
): Step {
  return requestStep("alternate", 先手, 后手, 要求, 停止);
}
function requestStep(
  kind: "request" | "alternate",
  先手: 角色,
  后手: 角色,
  要求: { 名称: string } | { 子类型: "攻击牌" },
  停止: (停止者: 角色, 另一方: 角色) => Step,
): Step {
  const a = Symbol("停止者"),
    b = Symbol("另一方");
  const body = 停止(
    new 角色((s) => reference(a, s)),
    new 角色((s) => reference(b, s)),
  );
  return compileRequest({
    kind,
    first: (s) => 先手.build(s),
    second: (s) => 后手.build(s),
    requirement: 要求,
    stopped: a,
    other: b,
    body,
  });
}
export function 拼点(
  发起者: 角色,
  对手: 角色,
  结果: { 赢: Step; 平: Step; 输: Step },
): Step {
  return (s) => ({
    kind: "duel",
    initiator: 发起者.build(s),
    opponent: 对手.build(s),
    赢: 结果.赢(s),
    平: 结果.平(s),
    输: 结果.输(s),
  });
}
export function 对首名目标(build: (target: 角色) => Step) {
  const key = Symbol("首名目标");
  const body = build(new 角色((s) => reference(key, s)));
  return {
    kind: "firstTarget" as const,
    body: body(new Map([[key, "首名目标"]])),
  };
}
export function 造成伤害({
  来源 = 自己,
  目标,
  点数,
  元素,
  若未进入濒死,
}: {
  若未进入濒死?: Step;
  来源?: 角色;
  目标: 角色;
  点数: Amount;
  元素?: ElementName | "神之眼";
}): Step {
  return (scope) => {
    const damage = {
      kind: "damage" as const,
      source: 来源.build(scope),
      target: 目标.build(scope),
      count: numberOf(点数, scope),
      ...(元素 ? { element: 元素 } : {}),
    };
    return 若未进入濒死
      ? { kind: "trackDamage", damage, notDying: 若未进入濒死(scope) }
      : damage;
  };
}
