import type { ElementName } from "../../data/domain";
import type { Event } from "../../data/dsl";
import type { Numeric } from "../../data/language/ast";
import type { Query, Test } from "../../data/language/query";
import type { Facts, Local } from "../../data/runtime/program";
import { evaluate } from "./interpreter";

interface Inputs extends Facts {
  self: string;
  livingCount?: number;
  usedThisTurn?: boolean;
  remote?: boolean;
  placedCount?: (pile: string) => number;
  source?: { distance: number; piles: Inputs["piles"] };
  piles?: Readonly<Record<string, readonly unknown[]>>;
  target?: { hp: number; limit: number; shield: number };
}

// 每项修正按声明顺序选择第一个匹配的结果，不要求结算上下文。
export function query(
  rules: readonly Query[],
  event: Event,
  facts: Inputs,
):
  | { 增减: number }
  | { 设为: number }
  | { 禁止: true }
  | { 元素: ElementName }
  | undefined {
  const variables: Local[] = [];
  if (facts.target)
    variables.push(
      { kind: "number", name: "目标生命", value: facts.target.hp },
      { kind: "number", name: "目标生命上限", value: facts.target.limit },
      { kind: "number", name: "目标护盾", value: facts.target.shield },
    );
  if (event.种类 === "计算伤害")
    variables.push({ kind: "number", name: "伤害", value: event.点数 });
  const read = (n: Numeric) => evaluate(n, facts, variables);
  const card =
    "卡牌" in event && typeof event.卡牌 === "object" ? event.卡牌 : undefined;
  function matches(term: Test): boolean {
    switch (term.kind) {
      case "equal":
        return read(term.left) === read(term.right);
      case "atLeast":
        return read(term.left) >= read(term.right);
      case "sourceDistance":
        return !!facts.source && facts.source.distance >= term.minimum;
      case "sourcePile":
        return !!facts.source?.piles?.[term.pile]?.length;
      case "usedThisTurn":
        return !!facts.usedThisTurn;
      case "fromOther":
        return event.种类 === "计算距离" && event.从 !== facts.self;
      case "fromSelf":
        return event.种类 === "计算距离" && event.从 === facts.self;
      case "toSelf":
        return event.种类 === "计算距离" && event.目标 === facts.self;
      case "attack":
        return event.种类 === "计算增加伤害" ||
          event.种类 === "计算每点伤害消耗护盾"
          ? event.是攻击牌
          : !!card?.是攻击牌;
      case "hasCard":
        return !!card;
      case "names":
        return !!card && term.names.includes(card.名称);
      case "subtypes":
        return !!card?.子类型 && term.types.includes(card.子类型);
      case "phases":
        return (
          event.种类 === "检查跳过阶段" &&
          !!event.阶段 &&
          term.phases.includes(event.阶段)
        );
      case "response":
        return event.种类 === "检查手牌响应" && event.响应牌 === term.name;
      default:
        return term satisfies never;
    }
  }
  const result = rules.find(
    (r) =>
      r.时机 === event.种类 &&
      (!facts.remote ||
        r.条件.some((t) => t.kind === "fromOther") ||
        (typeof r.结果 === "object" &&
          "value" in r.结果 &&
          r.结果.value.kind === "pileCount" &&
          r.结果.value.自己放置于事件角色)) &&
      r.条件.every(matches),
  )?.结果;
  if (!result) return;
  if (result === "禁止") return { 禁止: true } as const;
  if ("元素" in result) return result;
  let amount: number;
  if (result.value.kind === "livingCount") {
    amount = facts.livingCount ?? 0;
  } else if (result.value.kind === "pileCount") {
    if (result.value.自己放置于事件角色) {
      amount = facts.placedCount?.(result.value.pile) ?? 0;
    } else {
      amount = facts.piles?.[result.value.pile]?.length ?? 0;
    }
  } else {
    amount = read(result.value);
  }
  switch (result.kind) {
    case "increase":
      return { 增减: amount };
    case "decrease":
      return { 增减: -amount };
    case "set":
      return { 设为: amount };
    default:
      return result.kind satisfies never;
  }
}
