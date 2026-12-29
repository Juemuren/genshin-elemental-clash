import {
  type ActionEffects,
  cardEffects,
  skillEffects,
} from "@gec/content/action-effects";
import {
  type Action,
  type AnswerOption,
  fighterAt,
  isKnownCard,
  type Selection,
} from "@gec/engine/types";
import type { DecisionRequest } from "../types";
import { type DecisionContext, decisionContext } from "./decision";
import { retention } from "./position";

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

const damageValue = 3;

function benefit(
  context: DecisionContext,
  effects: ActionEffects,
  targets: number[],
) {
  const { state } = context.request;
  const { player } = state;
  const self = player.fighter;
  if (effects.equipment) {
    const equipped = self.piles.装备区 ?? [];
    return equipped.some(
      (c) =>
        isKnownCard(c) && cardEffects(c.kind).equipment === effects.equipment,
    )
      ? 0
      : 2;
  }
  if (effects.loseHp && self.hp <= effects.loseHp) return -10;
  const own =
    Math.min(effects.restoreAP, Math.max(0, player.ap - self.ap)) +
    1.5 * (effects.draw + effects.shield) -
    effects.loseHp * damageValue;
  return targets.reduce((sum, seat) => {
    const target = fighterAt(state.fighters, seat);
    const { hp, sp, aura, statuses } = target.fighter;
    const enemy = hostility(context, seat);
    const damage = (amount: number) => {
      if (!amount) return 0;
      const loss = Math.max(0, amount - sp);
      return loss * damageValue + (amount - loss) * 1.5 + (loss >= hp ? 10 : 0);
    };
    let value =
      damage(effects.damage) + damage(effects.conditionalDamage) * 0.8;
    if (effects.elemental) value += aura ? 1 : 0.25;
    if (effects.alternateDamage)
      value +=
        damage(effects.alternateDamage) *
        (target.handCount > player.handCount ? 0.35 : 0.75);
    value -= Math.min(effects.heal, target.hp - hp) * (hp <= 1 ? 7 : 3);
    value -= effects.targetDraw * 0.75;
    if (effects.steal || effects.denyAction) value += 3;
    if (effects.remove) value += 2;
    if (effects.clearAura && (aura || statuses.length)) value -= 1.5;
    if (effects.status && targets.length >= 2) value += 1.2;
    return sum + enemy * value;
  }, own);
}

function giftReduction(prompt: DecisionRequest["prompt"]) {
  if (prompt.kind !== "answer" || prompt.title.kind !== "selectCards") return 0;
  const { skill, card } = prompt.title;
  if (skill) return skillEffects(skill).giftReduction;
  return card ? cardEffects(card).giftReduction : 0;
}

function response(context: DecisionContext, option: AnswerOption) {
  const { prompt, state } = context.request;
  if (prompt.kind !== "answer" || option.id === "pass") return 0;
  const { title } = prompt;
  const effects = cardEffects(
    "face" in option.label ? option.label.face.kind : "",
  );
  // 只为影响人机响应评分的提示加权，其他提示不加分。
  switch (title.kind) {
    case "selectCards":
      return giftReduction(prompt) * damageValue;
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
      const reduction = effects.reduction;
      const before = prompt.damageByReduction?.[0] ?? title.amount;
      const after =
        prompt.damageByReduction?.[reduction] ??
        Math.max(0, title.amount - reduction);
      const prevented = before - after;
      if (prevented <= 0) return -1;
      const lethal = before >= hp + sp && after < hp + sp;
      return prevented * damageValue + (lethal ? 10 : 0) - effects.cost * 0.3;
    }
    case "auraResponse":
    case "playResponse":
      return effects.clearEventAura ? 1 : 4;
    case "modePrompt":
      return option.id === "main" ||
        option.id === "deputy" ||
        option.id === "both"
        ? 2
        : 0;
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
  const givingCard = giftReduction(prompt);
  const cardCost = (id: number) => {
    const effects = cardEffects(faces.get(id) ?? "");
    const keep = retention(effects, hp);
    if (!givingCard) return keep * 0.5;
    // 交牌既损失自己的牌，也补充对方的手牌。防御和救援牌还可能直接抵消收益。
    const counter =
      effects.reduction || effects.cancelTarget || effects.selfRescue;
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
        (max, c) => Math.max(max, cardEffects(c.kind).cost),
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
          let effects: ActionEffects,
            targets: number[],
            cards: number[],
            points: number;
          let candidate: Action;
          switch (action.kind) {
            case "skill":
              effects = action.当作
                ? cardEffects(action.当作)
                : skillEffects(action.skill);
              targets = action.targets ?? [];
              cards = selection ? select(selection) : action.cards;
              points = action.count ?? (effects.spendAll ? ap : effects.cost);
              candidate = { ...action, cards };
              break;
            case "play":
              effects = cardEffects(faces.get(action.card) ?? "");
              targets = action.targets ?? [action.target];
              cards = [action.card];
              points = action.cost ?? effects.cost;
              candidate = action;
              break;
            default:
              throw new Error("未知的出牌操作", {
                cause: action satisfies never,
              });
          }
          const gain = effects.drawPerDiscard
            ? cards.length * 0.6
            : benefit(context, effects, targets);
          const score = gain - cost(cards) - points * 0.35;
          return score > best.score ? { action: candidate, score } : best;
        },
        { action: prompt.end, score: 0 },
      ).action;
    default:
      return prompt satisfies never;
  }
}
