import type { 花色 } from "../domain";
import type { EquipmentSubtype, Input } from "../ir";
import type { Build } from "./ast";
import { reference } from "./compiler";

import { type Amount, numberOf, 数值, 自己的 } from "./expressions";
import {
  type 单牌,
  已弃单牌,
  牌集合,
  type 角色,
  type 角色集合,
} from "./references";
import { 声明选牌 } from "./selection";

export class 同花色费用 {
  readonly kind = "同花色费用";
  constructor(readonly build: Build<ReturnType<typeof reference>>) {}
}
export function 弃置同花色手牌(count: number): Declaration<同花色费用> {
  const { input } = 声明选牌(自己的.手牌, count, true, "花色");
  return { input, bind: (key) => new 同花色费用((s) => reference(key, s)) };
}
export type Binding =
  | 同花色费用
  | 角色集合
  | 已弃单牌
  | 数值
  | 角色
  | 单牌
  | 牌集合;
export interface Declaration<T extends Binding> {
  input: Input;
  bind: (key: symbol) => T;
}
export function 弃牌或消耗行动点(
  子类型: EquipmentSubtype,
  cost: number,
): Declaration<数值> {
  return {
    input: { kind: "alternative", 子类型, cost },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 行动点(cost: number | "全部"): Declaration<数值> {
  return {
    input: { kind: "pay", cost },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 消耗行动点({
  最少,
  最多,
}: {
  最少: number;
  最多: Amount;
}): Declaration<数值> {
  return {
    input: { kind: "spend", minimum: 最少, maximum: numberOf(最多, new Map()) },
    bind: (key) => new 数值((s) => reference(key, s)),
  };
}
export function 弃置全部牌(range: typeof 自己的.手牌或装备): Declaration<数值> {
  return {
    input: {
      kind: "cards",
      range: { zones: [...range.zones] },
      minimum: 0,
      all: true,
      discard: true,
    },
    bind: (key) => new 牌集合((s) => reference(key, s)).张数,
  };
}
export function 弃置一张牌(
  range: typeof 自己的.手牌 | typeof 自己的.手牌或装备,
  要求?:
    | { 花色: (typeof 花色)[number] }
    | { 与自己放置的牌同花色: string }
    | { 本回合不同类型: true }
    | { 子类型: EquipmentSubtype },
): Declaration<已弃单牌> {
  return {
    input: { kind: "paidCard", zones: [...range.zones], ...要求 },
    bind: (key) => new 已弃单牌((s) => reference(key, s)),
  };
}
