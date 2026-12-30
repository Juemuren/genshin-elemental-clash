import type { ElementName } from "../domain";
import type { AutomaticResponse, Instruction, Predicate, Program } from "../ir";
import type { Bound, Build, Step } from "./ast";
import { compileProgram, reference } from "./compiler";
import { cardEvent } from "./conditions";
import type { Binding, Declaration } from "./costs";
import { bindCards, 移入手牌 } from "./effects/cards";
import { type Amount, numberOf, 数值 } from "./expressions";
import { 无操作, 顺序 } from "./flow";
import {
  伤害来源,
  type 单牌,
  牌集合,
  自己,
  角色,
  角色集合,
} from "./references";
import { 抵消伤害 } from "./responses";

export const 每回合 = (每回合: number) => ({ 每回合 });
export const 每阶段 = (每阶段: number) => ({ 每阶段 });
type Declarations = Record<string, Declaration<Binding>>;
export const 自动 = { fields: {}, automatic: true } as const;
export function 可选<D extends Declarations>(fields: D) {
  return { fields };
}
const 伤害响应 = {
  抵消伤害,
  取消本次: () => ({ kind: "cancel", event: "伤害结算前" }) as const,
};
const 判定响应 = {
  重判: (): Instruction => ({ kind: "replaceJudgment" }),
  替代:
    (牌: 单牌): Step =>
    (scope) => ({ kind: "replaceJudgment", card: 牌.build(scope) }),
};
const 攻击响应 = {
  攻击目标: new 角色(() => ({ kind: "variable", name: "攻击目标" })),
  增加伤害:
    (amount: number): Step =>
    () => ({ kind: "boostAttack", amount }),
  附着:
    (element: ElementName | "神之眼"): Step =>
    () => ({ kind: "infuseAttack", element }),
};
type 区域响应能力 = {
  任意角色进入开始阶段: unknown;
  其它角色使用手牌后: unknown;
  其它角色进入结束阶段: { 距离一的其它角色: 角色集合 };
  任意角色指定攻击目标后: {
    增加伤害: typeof 攻击响应.增加伤害;
    禁止响应: (...cards: string[]) => Step;
    可交回: (继续: Step) => Step;
  };
};
export function 事件角色有牌<T extends keyof 区域响应能力>(
  时机: T,
  条件: {
    名称: string;
    自己放置: true;
    同类型?: T extends "其它角色使用手牌后" ? true : never;
  },
  执行: (牌: 牌集合, 持有者: 角色, 能力: 区域响应能力[T]) => Step,
): AutomaticResponse {
  const cards = Symbol(),
    owner = Symbol(),
    near = Symbol();
  const 人 = new 角色((s) => reference(owner, s));
  const step = 执行(new 牌集合((s) => reference(cards, s)), 人, {
    增加伤害: 攻击响应.增加伤害,
    禁止响应:
      (...cards: string[]) =>
      () => ({ kind: "blockResponses" as const, cards }),
    距离一的其它角色: new 角色集合((s) => reference(near, s)),
    可交回:
      (继续: Step): Step =>
      (s) => ({
        kind: "select" as const,
        chooser: 人.build(s),
        owner: 人.build(s),
        zones: ["角色牌上方" as const],
        pile: 条件.名称,
        count: numberOf(1, s),
        ...bindCards((牌) => 顺序(移入手牌(牌, 自己), 继续))(s),
        otherwise: 无操作(s),
      }),
  });
  return {
    时机,
    有牌: {
      持有者: "事件角色",
      ...条件,
      ...(时机 === "其它角色进入结束阶段"
        ? { 距离一的其它角色: true as const }
        : {}),
    },
    效果: step(
      new Map([
        [cards, "区域牌"],
        [owner, "持有者"],
        [near, "邻近角色"],
      ]),
    ),
  };
}
export function 发动后本回合(
  时机: "攻击牌指定目标后",
  执行: (
    能力: Omit<typeof 攻击响应, "攻击目标"> & {
      禁止响应: (...cards: string[]) => Step;
    },
  ) => Step,
): AutomaticResponse;
export function 发动后本回合(
  时机: "使用攻击牌后",
  执行: () => Step,
): AutomaticResponse;
export function 发动后本回合(
  时机: "攻击牌指定目标后" | "使用攻击牌后",
  执行: (
    能力: Omit<typeof 攻击响应, "攻击目标"> & {
      禁止响应: (...cards: string[]) => Step;
    },
  ) => Step,
): AutomaticResponse {
  return {
    时机,
    本回合已发动: true,
    效果: 执行({
      ...攻击响应,
      禁止响应:
        (...cards) =>
        () => ({ kind: "blockResponses", cards }),
    })(new Map()),
  };
}
const 伤害目标 = new 角色(() => ({ kind: "variable", name: "伤害目标" }));
const 全场伤害响应 = {
  伤害目标,
  抵消伤害,
  增加伤害:
    (count: Amount): Step =>
    (scope) => ({ kind: "increaseDamage", count: numberOf(count, scope) }),
  若有来源: (存在: (来源: 角色) => Step, 否则: Step): Step => {
    const 有来源 = 存在(伤害来源);
    return (s) => ({
      kind: "ifSource",
      consequent: 有来源(s),
      otherwise: 否则(s),
    });
  },
};
const 阶段事件 = {
  阶段角色: new 角色(() => ({ kind: "variable", name: "阶段角色" })),
};
const 事件数值 = (name: string) => new 数值(() => ({ kind: "variable", name }));
const 回复事件 = {
  回复点数: 事件数值("回复点数"),
  后续回复点数: 事件数值("后续回复点数"),
};
const 伤害事件 = {
  造成点数: 事件数值("造成点数"),
  受到点数: 事件数值("受到点数"),
};
type Capabilities = {
  其它角色进入开始阶段: typeof 阶段事件;
  进入出牌阶段: unknown;
  其它角色进入出牌阶段: typeof 阶段事件;
  其它角色结束出牌阶段: typeof 阶段事件;
  其它角色进入结束阶段: typeof 阶段事件;
  获得手牌后: unknown;
  摸牌阶段外获得牌后: unknown;
  进入濒死后: unknown;
  附着元素后: unknown;
  回复生命点数后: typeof 回复事件;
  受到伤害后: { 后续受到点数: 数值 };
  造成或受到伤害后: typeof 伤害事件;
  任意角色受到伤害前: typeof 全场伤害响应;
  扩散反应后: unknown;
  格挡响应后: { 响应来源: 角色 };
  攻击牌指定目标后: typeof 攻击响应;
  对其它存活角色造成伤害后: { 伤害目标: 角色 };
  判定结果生效前: typeof 判定响应;
  攻击牌造成伤害后: { 伤害目标: 角色 };
  对其它角色造成伤害后: { 伤害目标: 角色 };
  存活角色受到伤害后: { 伤害目标: 角色 };

  进入开始阶段: unknown;
  进入结束阶段: unknown;
  指定或成为攻击牌目标后: unknown;
  出牌阶段: unknown;
  摸牌阶段: unknown;
  出牌阶段使用手牌后: unknown;
  受到攻击牌伤害后: unknown;
  受到伤害前: typeof 伤害响应;
  受到其它角色伤害前: typeof 伤害响应;
  受到有来源伤害前: typeof 伤害响应;
};
export function 定义技能<
  T extends Program["时机"],
  D extends Declarations = Record<never, never>,
>(
  definition: Omit<Program, "类型" | "时机" | "条件" | "发动" | "效果"> &
    (
      | { 类型: "锁定技"; 发动: typeof 自动 }
      | { 类型: "普通技" | "限定技"; 发动: { fields: D; automatic?: never } }
    ) & {
      时机: T;
      条件?: T extends "出牌阶段使用手牌后"
        ? (event: ReturnType<typeof cardEvent>) => Build<Predicate>
        : () => Build<Predicate>;
      效果: (bindings: Bound<D>, event: Capabilities[T]) => Step;
    },
): Program {
  const capabilities: Capabilities = {
    其它角色进入开始阶段: 阶段事件,
    进入出牌阶段: {},
    其它角色进入出牌阶段: 阶段事件,
    其它角色结束出牌阶段: 阶段事件,
    其它角色进入结束阶段: 阶段事件,
    获得手牌后: {},
    摸牌阶段外获得牌后: {},
    进入濒死后: {},
    附着元素后: {},
    回复生命点数后: 回复事件,
    受到伤害后: { 后续受到点数: 事件数值("后续受到点数") },
    造成或受到伤害后: 伤害事件,
    任意角色受到伤害前: 全场伤害响应,
    扩散反应后: {},
    格挡响应后: {
      响应来源: new 角色(() => ({ kind: "variable", name: "响应来源" })),
    },
    攻击牌指定目标后: 攻击响应,
    对其它存活角色造成伤害后: { 伤害目标 },
    判定结果生效前: 判定响应,
    攻击牌造成伤害后: { 伤害目标 },
    对其它角色造成伤害后: { 伤害目标 },
    存活角色受到伤害后: { 伤害目标 },
    进入开始阶段: {},
    进入结束阶段: {},
    指定或成为攻击牌目标后: {},
    出牌阶段: {},
    摸牌阶段: {},
    出牌阶段使用手牌后: {},
    受到攻击牌伤害后: {},
    受到伤害前: 伤害响应,
    受到其它角色伤害前: 伤害响应,
    受到有来源伤害前: 伤害响应,
  };
  const { 发动, 效果, 条件, ...metadata } = definition;
  const current = Symbol("使用的牌");
  return compileProgram<D>({
    metadata,
    fields: 发动.fields,
    current,
    condition: 条件?.(cardEvent(current)),
    effect: (bindings) => 效果(bindings, capabilities[definition.时机]),
  });
}
