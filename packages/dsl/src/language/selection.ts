import type { Instruction } from "../ir";
import type { Scope, Step } from "./ast";
import { reference } from "./compiler";
import type { Declaration } from "./costs";
import { type Amount, numberOf, 数值, type 自己的 } from "./expressions";
import { 单牌, 牌集合, 角色, 角色集合 } from "./references";

export const 攻击范围内的其它角色 = "attackRange";
export const 其它角色 = "others";
export const 存活角色 = "living";

export function 选择多名角色(
  pool: "others" | "living" | "attackRange",
  范围: { 最少: number; 最多: number | "每人消耗一点行动点"; 距离?: 1 },
): Declaration<角色集合> {
  return {
    input: {
      kind: "characters",
      pool,
      minimum: 范围.最少,
      maximum: typeof 范围.最多 === "number" ? 范围.最多 : "paid",
      ...(范围.距离 ? { distance: 范围.距离 } : {}),
    },
    bind: (key) => new 角色集合((s) => reference(key, s)),
  };
}
export function 选择角色(
  pool: "others" | "living" | "attackRange",
  count: 1,
  条件: { 自己手牌至少?: number; 目标手牌至少?: number } = {},
): Declaration<角色> {
  if (count !== 1) throw new Error("需要单个角色");
  return {
    input: { kind: "character", pool, ...条件 },
    bind: (key) => new 角色((s) => reference(key, s)),
  };
}
type 选择范围 =
  | Extract<Extract<Instruction, { kind: "pickTarget" }>["pool"], string>
  | 角色;
export function 必选一名角色(pool: 选择范围, 选中: (人: 角色) => Step): Step {
  return 选取目标(pool, 选中, { required: true });
}
export function 至多选择(
  pool: 选择范围,
  maximum: Amount,
  逐个: (人: 角色) => Step,
): Step {
  return 选取目标(pool, 逐个, { maximum });
}
export function 可选一名角色(pool: 选择范围, 选中: (人: 角色) => Step): Step {
  return 选取目标(pool, 选中, {});
}
function 选取目标(
  pool: 选择范围,
  选中: (人: 角色) => Step,
  options: { maximum?: Amount; required?: true },
): Step {
  const key = Symbol("角色");
  const body = 选中(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `角色${s.size}`;
    const ref = typeof pool === "string" ? pool : pool.build(s);
    if (typeof ref !== "string" && ref.kind !== "variable")
      throw new Error("候选需要已绑定角色");
    return {
      kind: "pickTarget",
      ...(options.required ? { required: true as const } : {}),
      ...(options.maximum !== undefined
        ? { maximum: numberOf(options.maximum, s) }
        : {}),
      pool: ref,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 选择牌(
  filter:
    | ReturnType<typeof 自己的.手牌.花色为>
    | ReturnType<typeof 自己的.手牌或装备.花色为>
    | typeof 自己的.手牌,
  count: 1,
): Declaration<单牌> {
  if (count !== 1) throw new Error("需要单张牌");
  return {
    input: {
      kind: "card",
      ...("suit" in filter ? { suit: filter.suit } : {}),
      zones: [...filter.zones],
    },
    bind: (key) => new 单牌((s) => reference(key, s)),
  };
}
export function 选择若干牌(
  owner: 角色,
  pile: string,
  minimum = 1,
): Declaration<牌集合> {
  return {
    input: {
      kind: "cards",
      range: { owner: owner.build(new Map()), pile },
      minimum,
    },
    bind: (key) => new 牌集合((s) => reference(key, s)),
  };
}
type 自有牌区 = { zones: readonly ("手牌区" | "装备区")[] } | { pile: string };
export type 数量 = Amount | { 最少: number; 最多: Amount };
export function 声明选牌(
  range: 自有牌区,
  count: 数量,
  discard: boolean,
  同组?: "花色",
): Declaration<牌集合> {
  let bounds: { 最少: number; 最多: Amount };
  if (typeof count === "number") {
    bounds = { 最少: count, 最多: count };
  } else if (count instanceof 数值) {
    bounds = { 最少: 1, 最多: count };
  } else {
    bounds = count;
  }
  const { 最少, 最多 } = bounds;
  return {
    input: {
      kind: "cards",
      range:
        "pile" in range
          ? { owner: { kind: "self" }, pile: range.pile }
          : { zones: [...range.zones] },
      minimum: 最少,
      maximum: numberOf(最多, new Map()),
      ...(count instanceof 数值 ? { exact: true as const } : {}),
      ...(同组 ? { 同组 } : {}),
      ...(discard ? { discard: true as const } : {}),
    },
    bind: (key) => new 牌集合((s) => reference(key, s)),
  };
}
export const 选取牌 = (range: 自有牌区, count: 数量) =>
  声明选牌(range, count, false);
export function 弃置牌(
  range: 自有牌区,
  count: 数量,
  要求?: { 同组: "花色" },
): Declaration<数值> {
  const choice = 声明选牌(range, count, true, 要求?.同组);
  return { input: choice.input, bind: (key) => choice.bind(key).张数 };
}
export const 自己或 = (角色: 角色) => 角色;
export function 选项(label: string, body: Step, cost?: { 弃置手牌: Amount }) {
  return (scope: Scope) => ({
    label,
    body: body(scope),
    ...(cost ? { discard: numberOf(cost.弃置手牌, scope) } : {}),
  });
}
type Option = ReturnType<typeof 选项>;
export function 令(chooser: 角色) {
  return {
    选择其一:
      (first: Option, second: Option, ...others: Option[]): Step =>
      (scope) => ({
        kind: "choose",
        chooser: chooser.build(scope),
        options: [first, second, ...others].map((build) => build(scope)),
      }),
  };
}
