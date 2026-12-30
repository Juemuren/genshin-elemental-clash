import type { ElementName, 花色 } from "../domain";
import type { Numeric, Predicate } from "../ir";
import type { Build, Scope } from "./ast";

export type Amount = number | 数值;

export function numberOf(n: Amount, scope: Scope): Numeric {
  return typeof n === "number" ? { kind: "literal", value: n } : n.build(scope);
}
export class 数值 {
  constructor(readonly build: Build<Numeric>) {}
  private combine(
    kind: "subtract" | "multiply" | "add" | "minimum" | "floorDivide",
    value: Amount,
  ): 数值 {
    return new 数值((scope) => ({
      kind,
      left: this.build(scope),
      right: numberOf(value, scope),
    }));
  }
  乘以(value: Amount) {
    return this.combine("multiply", value);
  }
  减去(value: Amount) {
    return this.combine("subtract", value);
  }
  加上(value: Amount) {
    return this.combine("add", value);
  }
  整除(value: number) {
    return this.combine("floorDivide", value);
  }
  取小(value: Amount) {
    return this.combine("minimum", value);
  }
  等于(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
    return (scope) => ({
      kind: "equal",
      left: this.build(scope),
      right: numberOf(value, scope),
    });
  }
  至多(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
    return (scope) => ({
      kind: "atLeast",
      left: numberOf(value, scope),
      right: this.build(scope),
    });
  }
  至少(
    value: Amount,
  ): Build<Extract<Predicate, { kind: "equal" | "atLeast" }>> {
    return (scope) => ({
      kind: "atLeast",
      left: this.build(scope),
      right: numberOf(value, scope),
    });
  }
}
export function 张数(owner: "自己" | "阶段角色", pile?: string) {
  return new 数值(() => ({
    kind: "zoneCount",
    owner,
    ...(pile ? { pile } : {}),
  }));
}
export const 阶段角色的 = {
  行动点: new 数值(() => ({ kind: "phaseAP" })),
  角色牌上: (pile: string) => ({ pile, owner: "阶段角色" as const }),
  手牌数: 张数("阶段角色"),
  角色牌上张数: (名称: string) => 张数("阶段角色", 名称),
};
export const 自己的 = {
  手牌数: 张数("自己"),
  角色牌上张数: (名称: string) => 张数("自己", 名称),
  已损失生命: new 数值(() => ({ kind: "lostHp" })),
  进入濒死后: "进入濒死后",
  附着元素后: "附着元素后",
  回复生命点数后: "回复生命点数后",
  造成或受到伤害后: "造成或受到伤害后",
  受到元素伤害前: (元素: ElementName) =>
    ({ 事件: "伤害结算前", 元素 }) as const,
  附着元素前: (元素: ElementName) => ({ 事件: "附着元素前", 元素 }) as const,
  进入开始阶段: "进入开始阶段",
  进入结束阶段: "进入结束阶段",
  指定或成为攻击牌目标后: "指定或成为攻击牌目标后",
  出牌阶段伤害: new 数值(() => ({ kind: "playDamage" })),
  出牌阶段: "出牌阶段",
  出牌阶段使用手牌后: "出牌阶段使用手牌后",
  攻击牌指定目标后: "攻击牌指定目标后",
  对其他存活角色造成伤害后: "对其他存活角色造成伤害后",
  攻击牌造成伤害后: "攻击牌造成伤害后",
  受到攻击牌伤害后: "受到攻击牌伤害后",
  受到伤害前: "受到伤害前",
  受到其他角色伤害前: "受到其他角色伤害前",
  受到有来源伤害前: "受到有来源伤害前",
  摸牌阶段: "摸牌阶段",
  行动点: new 数值(() => ({ kind: "ap" })),
  生命: new 数值(() => ({ kind: "hp" })),
  手牌: {
    zones: ["手牌区"],
    花色为: (suit: (typeof 花色)[number]) => ({
      suit,
      zones: ["手牌区"] as const,
    }),
  },
  角色牌上: (pile: string) => ({ pile }),
  手牌或装备: {
    zones: ["手牌区", "装备区"],
    花色为: (suit: (typeof 花色)[number]) => ({
      suit,
      zones: ["手牌区", "装备区"] as const,
    }),
  },
} as const;
export const 可摸牌数 = new 数值(() => ({ kind: "available" }));
export const 取较小值 = (a: 数值, b: Amount) => a.取小(b);
export const 存活角色数 = new 数值(() => ({ kind: "living" }));
