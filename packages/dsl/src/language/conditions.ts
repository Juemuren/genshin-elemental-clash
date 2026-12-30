import type { EquipmentSubtype, Predicate } from "../ir";
import type { Build } from "./ast";

import { 牌面 } from "./references";

export function 或(
  first: Build<Predicate>,
  ...rest: Build<Predicate>[]
): Build<Predicate> {
  return (scope) => ({
    kind: "any",
    terms: [first, ...rest].map((test) => test(scope)),
  });
}
export function cardEvent(current: symbol) {
  return {
    使用的牌: new 牌面("current", current),
    上一张牌: {
      存在且(body: (previous: 牌面) => Build<Predicate>): Build<Predicate> {
        const key = Symbol("上一张牌");
        const test = body(new 牌面("previous", key));
        return (scope) => ({
          kind: "exists",
          ref: "previous",
          body: test(new Map(scope).set(key, "previous")),
        });
      },
    },
  };
}
export const 使用牌名为 =
  (name: string): Build<Predicate> =>
  () => ({ kind: "cardName", name });
export const 未附着元素 = () => ({ kind: "noAura" }) as const;
export function 且(
  first: Build<Predicate>,
  second: Build<Predicate>,
  ...rest: Build<Predicate>[]
): Build<Predicate> {
  return (s) => ({
    kind: "all",
    terms: [first, second, ...rest].map((f) => f(s)),
  });
}
export const 伤害目标有装备 =
  (subtype?: EquipmentSubtype): Build<Predicate> =>
  () => ({ kind: "equipped", ...(subtype ? { subtype } : {}) });
export const 本次移牌张数为 =
  (count: number): Build<Predicate> =>
  () => ({ kind: "movedCount", count });
