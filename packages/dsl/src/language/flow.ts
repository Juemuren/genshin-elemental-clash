import type { Instruction } from "../ir";
import type { Build, Step } from "./ast";
import { simpleCardStep } from "./card-effects";
import { reference } from "./compiler";

import { type Amount, numberOf } from "./expressions";
import { 角色, type 角色集合 } from "./references";

export function 依次(集合: 角色集合, 执行: (人: 角色) => Step): Step {
  const key = Symbol("逐个角色");
  const body = 执行(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `逐个角色${s.size}`;
    return {
      kind: "each",
      actors: 集合.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 重复(count: Amount, body: Step): Step {
  return (s) => ({ kind: "repeat", count: numberOf(count, s), body: body(s) });
}
export const 无操作: Step = () => ({ kind: "sequence", steps: [] });
export function 顺序(first: Step, ...rest: Step[]): Step {
  return (scope) => ({
    kind: "sequence",
    steps: [first, ...rest].map((step) => step(scope)),
  });
}
export function 如果(
  test: Build<Extract<Instruction, { kind: "if" }>["test"]>,
  yes: Step,
  no?: Step,
): Step {
  return (scope) => ({
    kind: "if",
    test: test(scope),
    consequent: yes(scope),
    ...(no ? { otherwise: no(scope) } : {}),
  });
}
type 结束效果 = Extract<Instruction, { kind: "endPhase" }>["effects"][number];
export function 本回合结束阶段(first: 结束效果, ...rest: 结束效果[]): Step {
  return () => ({ kind: "endPhase", effects: [first, ...rest] });
}
function bindActor(name: "目标" | "事件角色", build: (actor: 角色) => Step) {
  const key = Symbol(name);
  const body = build(new 角色((scope) => reference(key, scope)));
  const result = body(new Map([[key, name]]));
  return simpleCardStep.parse({
    kind: "bindActor",
    binding: name,
    body: result.kind === "sequence" ? result.steps : [result],
  });
}
export const 对每名目标 = (build: (target: 角色) => Step) =>
  bindActor("目标", build);
export const 对事件角色 = (build: (target: 角色) => Step) =>
  bindActor("事件角色", build);
export const 立即执行 = (step: Step) => simpleCardStep.parse(step(new Map()));
