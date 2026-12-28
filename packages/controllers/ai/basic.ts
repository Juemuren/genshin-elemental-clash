import { cards } from "@gec/content/cards";
import {
  type Action,
  type AnswerOption,
  fighterAt,
  isKnownCard,
  type Selection,
} from "@gec/engine/types";
import type { DecisionRequest, PlayerState } from "../types";

type Candidate = { action: Action; score: number };

// 正值表示伤害该目标有利，负值表示应当保护。
function hostility(state: PlayerState, seat: number) {
  const { player, fighters } = state;
  if (seat === state.seat) return -1;
  const target = fighterAt(fighters, seat);
  switch (state.mode) {
    case "弑神模式":
      return state.seat === 0 || seat === 0 ? 1 : -1;
    case "国战模式":
      if (!player.team || !target.team) return 0.5;
      return player.team === target.team && player.team !== "野心家" ? -1 : 1;
    case "身份模式": {
      const lord = target.role === "主公";
      if (player.role === "内奸")
        return lord && fighters.filter((f) => !f.fighter.dead).length > 2
          ? -1
          : 1;
      if (player.role === "反贼") {
        if (lord) {
          return 2;
        }
        if (target.role === "反贼") {
          return -1;
        }
        return 0.25;
      }
      if (lord || target.role === "忠臣") return -1;
      return target.role ? 1 : 0.65;
    }
    default:
      return 1;
  }
}

function retention(kind: string, hp: number) {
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

function benefit(state: PlayerState, kind: string, targets: number[]) {
  const { player } = state;
  const self = player.fighter;
  const template = cards[kind]?.template;
  switch (template?.类型) {
    case "基本牌":
    case "锦囊牌":
      break;
    case "装备牌": {
      const equipped = self.piles.装备区 ?? [];
      return equipped.some(
        (c) =>
          isKnownCard(c) && cards[c.kind]?.template?.子类型 === template.子类型,
      )
        ? 0
        : 2;
    }
  }
  if (kind === "纠缠之缘") return 3;
  if (kind === "固若金汤") return 2;
  if (kind === "北地烟熏鸡" || kind === "加班")
    return Math.min(3, player.ap - self.ap);
  if (kind === "引蝶" && self.hp <= 1) return -10;
  const total = targets.reduce((sum, seat) => {
    const target = fighterAt(state.fighters, seat);
    const { hp, sp, aura, statuses } = target.fighter;
    const enemy = hostility(state, seat);
    const damage = (amount: number) => {
      const loss = Math.max(0, amount - sp);
      return enemy * (loss * 3 + (amount - loss) * 1.5 + (loss >= hp ? 10 : 0));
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
            Math.min(
              (
                { 七天神像: 2, 椰奶: 1, 甜甜花酿鸡: 1 } satisfies Record<
                  typeof kind,
                  number
                >
              )[kind],
              target.hp - hp,
            ) *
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

function response({ prompt, state }: DecisionRequest, option: AnswerOption) {
  switch (prompt.kind) {
    case "answer":
      break;
    case "discard":
    case "draw":
    case "play":
      return 0;
  }
  if (option.id === "pass") return 0;
  const { title } = prompt;
  const kind = "face" in option.label ? option.label.face.kind : "";
  switch (title.kind) {
    case "rescuePrompt": {
      const dying = state.fighters.findIndex(
        ({ fighter }) => !fighter.dead && fighter.hp <= 0,
      );
      return dying < 0 ? 0 : -20 * hostility(state, dying);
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
    case "attached":
    case "autoDiscard":
    case "card":
    case "chooseEffectOption":
    case "chooseSkillTarget":
    case "confirmCardSelection":
    case "confirmDiscard":
    case "confirmOrder":
    case "convertedResponse":
    case "convertedUse":
    case "damagePrevented":
    case "damaged":
    case "deckExhausted":
    case "deckOrderPrompt":
    case "deckSplit":
    case "died":
    case "discarded":
    case "discardedCard":
    case "distanceSet":
    case "dodged":
    case "draw":
    case "drew":
    case "duel":
    case "dying":
    case "effectOption":
    case "endPlay":
    case "finished":
    case "gainedCardsFrom":
    case "healed":
    case "illegalAction":
    case "judged":
    case "judgmentReplaced":
    case "missingObjective":
    case "modeOption":
    case "orderCards":
    case "pass":
    case "phase":
    case "placedAbove":
    case "placedAboveHidden":
    case "playCard":
    case "playCardAtTarget":
    case "played":
    case "playedResponse":
    case "pointHpLost":
    case "pointsGained":
    case "pointsLost":
    case "reacted":
    case "replaceJudgmentPrompt":
    case "rescued":
    case "reshuffled":
    case "restored":
    case "revealed":
    case "roundLimit":
    case "selectCards":
    case "showCards":
    case "skill":
    case "skillActivated":
    case "skillApOption":
    case "skillCardCount":
    case "skillCardsGained":
    case "skillDraw":
    case "skillTargetOption":
    case "skipDraw":
    case "skippedTurn":
    case "started":
    case "statusApplied":
    case "statusCleared":
    case "surrender":
    case "surrendered":
    case "targetOption":
    case "truce":
    case "usePoint":
    case "useTrickResponse":
      return 0;
  }
}

export function decideBasic(request: DecisionRequest): Action {
  const { prompt, state, offers } = request;
  const { player } = state;
  const { hp, ap } = player.fighter;
  const visibleCards = [
    ...Object.values(player.fighter.piles).flat(),
    ...player.hand,
  ];
  const faces = new Map(
    visibleCards.filter(isKnownCard).map((card) => [card.id, card.kind]),
  );
  const value = (id: number) => retention(faces.get(id) ?? "", hp);
  // 选牌成本可加，取最低的 count 张即为最优组合，避免枚举子集。
  function select(selection?: Selection) {
    if (!selection) return [];
    const { cards, count } = selection;
    if (cards.length === count) return [...cards];
    return [...cards].sort((a, b) => value(a) - value(b)).slice(0, count);
  }
  const cost = (cards: number[]) =>
    cards.reduce((sum, id) => sum + value(id) * 0.5, 0);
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
          score: response(request, option) - cost(spent),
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
          switch (action.kind) {
            case "draw":
              break;
            case "answer":
            case "discard":
            case "play":
            case "skill":
            case "end":
            case "mode":
            case "point":
            case "surrender":
              return best;
          }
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
          let kind: string, targets: number[], cards: number[], points: number;
          let candidate: Action;
          switch (action.kind) {
            case "answer":
            case "discard":
            case "draw":
            case "end":
            case "mode":
            case "point":
            case "surrender":
              return best;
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
          }
          const gain =
            kind === "质变"
              ? cards.length * 0.6
              : benefit(state, kind, targets);
          const score = gain - cost(cards) - points * 0.35;
          return score > best.score ? { action: candidate, score } : best;
        },
        { action: prompt.end, score: 0 },
      ).action;
  }
}
