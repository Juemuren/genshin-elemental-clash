import type { EquipmentSubtype, Lane } from "../../ir";
import type { Build, Scope, Step } from "../ast";
import { reference } from "../compiler";
import type { 同花色费用 } from "../costs";
import { type Amount, numberOf, 数值 } from "../expressions";
import { type 单牌, 牌集合, 自己, 角色, type 角色集合 } from "../references";

export function 交换装备(双方: 角色集合, 然后: (牌数差: 数值) => Step): Step {
  const key = Symbol("牌数差");
  const body = 然后(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `牌数差${s.size}`;
    return {
      kind: "swapEquipment",
      actors: 双方.build(s),
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 摸牌(count: Amount, target = 自己): Step {
  return (scope) => ({
    kind: "draw",
    target: target.build(scope),
    count: numberOf(count, scope),
  });
}
export function 移入弃牌堆(cards: 牌集合): Step {
  return (s) => ({ kind: "toDiscard", cards: cards.build(s) });
}
export function 展示牌(cards: 牌集合): Step {
  return (s) => ({ kind: "reveal", cards: cards.build(s) });
}
export function bindCards(build: (牌: 牌集合) => Step) {
  const key = Symbol("牌集合");
  const body = build(new 牌集合((s) => reference(key, s)));
  return (scope: Scope) => {
    const name = `牌集合${scope.size}`;
    return { name, body: body(new Map(scope).set(key, name)) };
  };
}
export const 观看并分置牌堆顶底 =
  (count: Amount, group?: "花色"): Step =>
  (s) => ({
    kind: "splitDeck",
    count: numberOf(count, s),
    ...(group ? { group } : {}),
  });
export function 若牌堆已有同点数(
  pile: string,
  cards: 牌集合,
  yes: Step,
  no: Step,
): Step {
  return (s) => ({
    kind: "ifSameRank",
    pile,
    cards: cards.build(s),
    yes: yes(s),
    no: no(s),
  });
}
export function 按颜色分配(
  cards: 牌集合,
  执行: (获得: 牌集合, 交给: 牌集合) => Step,
): Step {
  const a = Symbol(),
    b = Symbol();
  const body = 执行(
    new 牌集合((s) => reference(a, s)),
    new 牌集合((s) => reference(b, s)),
  );
  return (s) => {
    const first = `获得${s.size}`,
      second = `交给${s.size}`;
    return {
      kind: "splitColor",
      cards: cards.build(s),
      first,
      second,
      body: body(new Map(s).set(a, first).set(b, second)),
    };
  };
}
export function 展示牌堆顶(count: Amount, build: (牌: 牌集合) => Step): Step {
  const bind = bindCards(build);
  return (s) => ({ kind: "revealTop", count: numberOf(count, s), ...bind(s) });
}
export function 筛选花色(
  cards: 牌集合,
  条件: "与当前卡牌相同" | "在集合中重复",
  build: (牌: 牌集合) => Step,
): Step {
  const bind = bindCards(build);
  return (s) => ({
    kind: "filterSuit",
    cards: cards.build(s),
    match: 条件 === "与当前卡牌相同" ? "current" : "repeated",
    ...bind(s),
  });
}
export function 弃置(cards: 牌集合): Step {
  return (scope) => ({ kind: "discard", cards: cards.build(scope) });
}
export function 逐张(cards: 牌集合, 执行: (单张: 牌集合) => Step): Step {
  const bind = bindCards(执行);
  return (s) => ({ kind: "eachCard", cards: cards.build(s), ...bind(s) });
}
export function 从获得的牌中选一张(选中: (牌: 牌集合) => Step): Step {
  const body = 选取区域牌(
    { 选择者: 自己, 持有者: 自己, 区域: ["手牌区"], 张数: 1 },
    选中,
  );
  return (s) => {
    const op = body(s);
    if (op.kind !== "select") throw new Error("需要区域选牌");
    return { ...op, gained: true };
  };
}
export function 选取区域牌(
  {
    选择者,
    持有者,
    区域,
    同花色,
    同点数,
    子类型,
    张数,
  }: {
    选择者: 角色;
    持有者: 角色;
    同花色?: 同花色费用;
    同点数?: 牌集合;
    子类型?: EquipmentSubtype;
    区域: readonly ("手牌区" | "装备区" | "判定区")[];
    张数: Amount;
  },
  选中: (牌: 牌集合) => Step,
  放弃?: Step,
): Step {
  const key = Symbol("选牌");
  const body = 选中(new 牌集合((s) => reference(key, s)));
  return (scope) => {
    const name = `选牌${scope.size}`;
    return {
      kind: "select",
      chooser: 选择者.build(scope),
      owner: 持有者.build(scope),
      zones: [...区域],
      ...(同花色 ? { suitOf: 同花色.build(scope) } : {}),
      ...(同点数 ? { rankOf: 同点数.build(scope) } : {}),
      ...(子类型 ? { subtype: 子类型 } : {}),
      count: numberOf(张数, scope),
      name,
      body: body(new Map(scope).set(key, name)),
      ...(放弃 ? { otherwise: 放弃(scope) } : {}),
    };
  };
}
export function 可追加弃牌(执行: (数量: 数值) => Step): Step {
  const key = Symbol(),
    body = 执行(new 数值((s) => reference(key, s)));
  return (s) => {
    const name = `额外弃牌数${s.size}`;
    return {
      kind: "extraDiscard",
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 其他角色轮流弃牌(
  初始: Amount,
  递增: number,
  未弃置: (人: 角色) => Step,
): Step {
  const key = Symbol(),
    body = 未弃置(new 角色((s) => reference(key, s)));
  return (s) => {
    const name = `弃牌者${s.size}`;
    return {
      kind: "relay",
      initial: numberOf(初始, s),
      increment: 递增,
      name,
      body: body(new Map(s).set(key, name)),
    };
  };
}
export function 移入手牌(cards: 牌集合, target = 自己): Step {
  return (s) => ({
    kind: "gain",
    cards: cards.build(s),
    target: target.build(s),
  });
}
export function 将(card: 单牌 | 牌集合) {
  const facing = (face: "正面" | "背面") => ({
    置于角色牌上: (target: 角色) => ({
      称为:
        (pile: string): Step =>
        (scope) => ({
          kind: "move",
          card: card.build(scope),
          target: target.build(scope),
          pile,
          face,
        }),
    }),
  });
  return { 正面朝上: () => facing("正面"), 背面朝上: () => facing("背面") };
}
export const 牌堆顶 = (count: Amount) => ({ count, source: "top" as const });
export function 获取(count: Amount, owner = 自己): Build<Lane> {
  return (scope) => ({
    kind: "hand",
    owner: owner.build(scope),
    count: numberOf(count, scope),
  });
}
export const 任意顺序 = "chosen";
export function 置于牌堆底(count: Amount, order: typeof 任意顺序): Build<Lane> {
  return (scope) => ({ kind: "bottom", order, count: numberOf(count, scope) });
}
export const 弃牌堆 = (count: Amount) => ({
  count,
  source: "discard" as const,
});
export const 置于牌堆顶 =
  (count: Amount, order: typeof 任意顺序): Build<Lane> =>
  (s) => ({ kind: "top", count: numberOf(count, s), order });
export function 观看({
  count,
  source,
}: ReturnType<typeof 牌堆顶 | typeof 弃牌堆>) {
  return {
    分配为:
      (first: Build<Lane>, ...rest: Build<Lane>[]): Step =>
      (scope) => ({
        kind: "distribute",
        source,
        count: numberOf(count, scope),
        lanes: [first, ...rest].map((lane) => lane(scope)),
      }),
  };
}
