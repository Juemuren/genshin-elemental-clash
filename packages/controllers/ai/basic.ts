import { cards } from "@gec/content/cards";
import {
  type Action,
  type AnswerOption,
  fighterAt,
  isKnownCard,
  type Selection,
} from "@gec/engine/types";
import type { DecisionRequest } from "../types";
import { type DecisionContext, decisionContext } from "./decision";

type Candidate = { action: Action; score: number };

// 正值表示伤害该目标有利，负值表示应当保护。
function hostility(context: DecisionContext, seat: number) {
  if (seat === context.request.state.seat) return -1;
  const { relation, objective, key } = context.target(seat);
  if (relation === "ally") return -1;
  switch (objective) {
    case "reachDuel":
      return key ? -1 : 1;
    case "duel":
      return 1;
    case "defeatKey":
      return key ? 2 : 0.25;
    case "defendKey":
      return relation === "unknown" ? 0.65 : 1;
    case "standard":
      return relation === "unknown" ? 0.5 : 1;
    default:
      return objective satisfies never;
  }
}

export function retention(kind: string, hp: number) {
  switch (kind) {
    case "甜甜花酿鸡":
      return hp <= 2 ? 5 : 2.5;
    case "北地烟熏鸡":
      return hp <= 1 ? 4 : 1.5;
    case "闪避":
      return hp <= 2 ? 3 : 2;
    case "格挡":
      return hp <= 2 ? 2 : 1.3;
    case "纠缠之缘":
      return 2;
    case "普通攻击":
    case "元素攻击":
      return 1.2;
    default:
      return 1;
  }
}

function fee(kind: string) {
  const template = cards[kind]?.template;
  return template && "费用" in template && typeof template.费用 === "number"
    ? template.费用
    : 0;
}

const damageValue = 3;

function benefit(context: DecisionContext, kind: string, targets: number[]) {
  const { state } = context.request;
  const { player } = state;
  const self = player.fighter;
  const template = cards[kind]?.template;
  if (template?.类型 === "装备牌") {
    const equipped = self.piles.装备区 ?? [];
    return equipped.some(
      (c) =>
        isKnownCard(c) && cards[c.kind]?.template?.子类型 === template.子类型,
    )
      ? 0
      : 2;
  }
  if (kind === "纠缠之缘") return 3;
  if (kind === "固若金汤") return 2;
  if (kind === "北地烟熏鸡" || kind === "加班")
    return Math.min(3, player.ap - self.ap);
  if (kind === "引蝶" && self.hp <= 1) return -10;
  const total = targets.reduce((sum, seat) => {
    const target = fighterAt(state.fighters, seat);
    const { hp, sp, aura, statuses } = target.fighter;
    const enemy = hostility(context, seat);
    const damage = (amount: number) => {
      const loss = Math.max(0, amount - sp);
      return (
        enemy *
        (loss * damageValue + (amount - loss) * 1.5 + (loss >= hp ? 10 : 0))
      );
    };
    switch (kind) {
      case "普通攻击":
      case "复仇":
      case "引蝶":
        return sum + damage(1);
      case "元素攻击":
        return sum + damage(1) + enemy * (aura ? 1 : 0.25);
      case "御前决斗":
        return (
          sum + damage(2) * (target.handCount > player.handCount ? 0.35 : 0.75)
        );
      case "流火焦灼":
      case "百川奔流":
      case "寒天宣命":
      case "蔓生飞叶":
      case "梦迹逸风":
        return sum + damage(1) * 0.8;
      case "甜甜花酿鸡":
      case "椰奶":
      case "七天神像":
        return (
          sum -
          enemy *
            Math.min(kind === "七天神像" ? 2 : 1, target.hp - hp) *
            (hp <= 1 ? 7 : 3)
        );
      case "跟随仙灵":
        return sum - enemy * 3;
      case "顺手牵羊":
      case "摸鱼真好":
        return sum + enemy * 3;
      case "过河拆桥":
      case "触摸剑柄":
      case "血梅":
        return sum + enemy * 2;
      case "净化重置":
        return sum - (aura || statuses.length ? enemy * 1.5 : 0);
      case "铁索连环":
        return sum + (targets.length >= 2 ? enemy * 1.2 : 0);
      default:
        return sum;
    }
  }, 0);
  return total - (kind === "引蝶" ? 3 : 0);
}

function isGift(prompt: DecisionRequest["prompt"]) {
  return (
    prompt.kind === "answer" &&
    prompt.title.kind === "selectCards" &&
    prompt.title.skill === "卖萌"
  );
}

function response(context: DecisionContext, option: AnswerOption) {
  const { prompt, state } = context.request;
  if (prompt.kind !== "answer" || option.id === "pass") return 0;
  const { title } = prompt;
  const kind = "face" in option.label ? option.label.face.kind : "";
  // 只为影响人机响应评分的提示加权，其他提示不加分。
  switch (title.kind) {
    case "selectCards":
      return isGift(prompt) ? damageValue : 0;
    case "rescuePrompt": {
      const dying = state.fighters.findIndex(
        ({ fighter }) => !fighter.dead && fighter.hp <= 0,
      );
      return dying < 0 ? 0 : -20 * hostility(context, dying);
    }
    case "dodgePrompt":
      return 4;
    case "guardPrompt": {
      const { hp, sp } = state.player.fighter;
      const reduction = kind === "闪避" ? 2 : 1;
      const before = prompt.damageByReduction?.[0] ?? title.amount;
      const after =
        prompt.damageByReduction?.[reduction] ??
        Math.max(0, title.amount - reduction);
      const prevented = before - after;
      if (prevented <= 0) return -1;
      const lethal = before >= hp + sp && after < hp + sp;
      return prevented * 3 + (lethal ? 10 : 0) - fee(kind) * 0.3;
    }
    case "auraResponse":
    case "playResponse":
      return kind === "净化重置" ? 1 : 4;
    case "modePrompt":
      return title.prompt === "选择是否亮将" ? 2 : 0;
    default:
      return 0;
  }
}

export function decideBasic(request: DecisionRequest): Action {
  return basicAction(decisionContext(request));
}

export function basicAction(
  context: DecisionContext,
  offers = context.candidates,
): Action {
  const { prompt, state } = context.request;
  const { player } = state;
  const { hp, ap } = player.fighter;
  const visibleCards = [
    ...Object.values(player.fighter.piles).flat(),
    ...player.hand,
  ];
  const faces = new Map(
    visibleCards.filter(isKnownCard).map((card) => [card.id, card.kind]),
  );
  const givingCard = isGift(prompt);
  const cardCost = (id: number) => {
    const kind = faces.get(id) ?? "";
    const keep = retention(kind, hp);
    if (!givingCard) return keep * 0.5;
    // 交牌既损失自己的牌，也补充对方的手牌。防御和救援牌还可能直接抵消收益。
    const counter = kind === "格挡" || kind === "闪避" || kind === "甜甜花酿鸡";
    return keep + (counter ? damageValue : 0);
  };
  // 选牌成本可加，取最低的 count 张即为最优组合，避免枚举子集。
  function select(selection?: Selection) {
    if (!selection) return [];
    const { cards, count } = selection;
    if (cards.length === count) return [...cards];
    return [...cards].sort((a, b) => cardCost(a) - cardCost(b)).slice(0, count);
  }
  const cost = (cards: number[]) =>
    cards.reduce((sum, id) => sum + cardCost(id), 0);
  switch (prompt.kind) {
    case "discard":
      return { kind: "discard", cards: select(prompt.selection) };
    case "answer": {
      const candidates = prompt.options.map((option) => {
        const cards = select(option.selection);
        const spent =
          option.responseCard === undefined
            ? cards
            : [...cards, option.responseCard];
        return {
          action: { kind: "answer" as const, option: option.id, cards },
          score: response(context, option) - cost(spent),
        };
      });
      return candidates.reduce((best, next) =>
        next.score > best.score ||
        (next.score === best.score && next.action.option === "pass")
          ? next
          : best,
      ).action;
    }
    case "draw": {
      const reserve = player.hand.reduce(
        (max, c) => Math.max(max, fee(c.kind)),
        ap > 1 || player.handCount ? 1 : 0,
      );
      return offers.reduce<Candidate>(
        (best, { action }) => {
          if (action.kind !== "draw") return best;
          const left = ap - action.count;
          const overflow = Math.max(
            0,
            player.handCount + action.count - hp - left,
          );
          const score =
            action.count -
            1.1 * overflow -
            1.5 * Math.max(0, Math.min(ap, reserve) - left);
          return score > best.score ? { action, score } : best;
        },
        { action: prompt.skip, score: 0 },
      ).action;
    }
    case "play":
      return offers.reduce<Candidate>(
        (best, { action, selection }) => {
          if (action.kind !== "play" && action.kind !== "skill") return best;
          let kind: string, targets: number[], cards: number[], points: number;
          let candidate: Action;
          switch (action.kind) {
            case "skill":
              kind = action.当作 ?? action.skill;
              targets = action.targets ?? [];
              cards = selection ? select(selection) : action.cards;
              points = fee(kind);
              candidate = { ...action, cards };
              break;
            case "play":
              kind = faces.get(action.card) ?? "";
              targets = action.targets ?? [action.target];
              cards = [action.card];
              points = action.cost ?? fee(kind);
              candidate = action;
              break;
            default:
              throw new Error("未知的出牌操作", {
                cause: action satisfies never,
              });
          }
          const gain =
            kind === "质变"
              ? cards.length * 0.6
              : benefit(context, kind, targets);
          const score = gain - cost(cards) - points * 0.35;
          return score > best.score ? { action: candidate, score } : best;
        },
        { action: prompt.end, score: 0 },
      ).action;
    default:
      return prompt satisfies never;
  }
}
