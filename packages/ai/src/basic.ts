import {
  type ActionEffects,
  cardEffects,
  skillEffects,
} from "@gec/content/action-effects";
import type { DecisionRequest } from "@gec/controllers";
import {
  type Action,
  type AnswerOption,
  fighterAt,
  isKnownCard,
  type Selection,
} from "@gec/engine/types";
import { type DecisionContext, decisionContext } from "./decision";
import { selectionOrder } from "./selection";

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

// 费用和材料在 scorePlay 扣除，响应和留牌另行计分。其余字段都必须在收益计算中解构。
type PlayEffects = Omit<
  ActionEffects,
  | "cost"
  | "spendAll"
  | "drawPerDiscard"
  | "reduction"
  | "clearEventAura"
  | "giftReduction"
  | "rescueOthers"
  | "selfRescue"
  | "cancelTarget"
>;

function benefit(
  context: DecisionContext,
  effects: PlayEffects,
  targets: number[],
): number {
  const {
    equipment,
    loseHp,
    selfDamage,
    defeat,
    selfHeal,
    healTo,
    restoreAP,
    draw,
    shield,
    branches,
    damage,
    elemental,
    heal,
    targetShield,
    targetAP,
    targetDraw,
    steal,
    denyAction,
    remove,
    clearAura,
    clearStatuses,
    status,
    ...unscored
  } = effects;
  unscored satisfies Record<string, never>;
  const { state } = context.request;
  const { player } = state;
  const self = player.fighter;
  if (equipment) {
    const equipped = self.piles.装备区 ?? [];
    return equipped.some(
      (c) => isKnownCard(c) && cardEffects(c.kind).equipment === equipment,
    )
      ? 0
      : 2;
  }
  const loss = loseHp + Math.max(0, selfDamage - self.sp);
  if (defeat || (loss && self.hp <= loss)) return -10;
  const recovery = Math.max(selfHeal, healTo - self.hp);
  let own =
    Math.min(restoreAP, Math.max(0, player.ap - self.ap)) +
    Math.min(recovery, Math.max(0, player.hp - self.hp)) *
      (self.hp <= 1 ? 7 : 3) +
    1.5 * (draw + shield) -
    loss * damageValue -
    Math.min(self.sp, selfDamage) * 1.5;
  for (const branch of branches) {
    switch (branch.kind) {
      case "firstTarget":
        own += benefit(context, branch.body, targets.slice(0, 1));
        break;
      case "choice":
        own +=
          0.8 *
          Math.max(
            0,
            ...branch.options.map((option) =>
              benefit(context, option, targets),
            ),
          );
        break;
      case "repeat":
        own += branch.times * benefit(context, branch.body, targets);
        break;
      case "alternate":
        for (const seat of targets) {
          const hand = fighterAt(state.fighters, seat).handCount;
          own +=
            benefit(context, branch.body, [seat]) *
            (hand > player.handCount ? 0.35 : 0.75);
        }
        break;
      default:
        branch satisfies never;
    }
  }
  return targets.reduce((sum, seat) => {
    const target = fighterAt(state.fighters, seat);
    const { hp, sp, aura, statuses } = target.fighter;
    const enemy = hostility(context, seat);
    const damageScore = (amount: number) => {
      if (!amount) return 0;
      const loss = Math.max(0, amount - sp);
      return loss * damageValue + (amount - loss) * 1.5 + (loss >= hp ? 10 : 0);
    };
    let value = damageScore(damage);
    if (elemental) value += aura ? 1 : 0.25;
    value -= Math.min(heal, target.hp - hp) * (hp <= 1 ? 7 : 3);
    value -=
      1.5 * targetShield +
      Math.min(targetAP, Math.max(0, target.ap - target.fighter.ap));
    value -= targetDraw * 0.75;
    if (steal || denyAction) value += 3;
    if (remove) value += 2;
    if ((clearAura && aura) || (clearStatuses && statuses.length)) value -= 1.5;
    if (status && targets.length >= 2) value += 1.2;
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
  order = selectionOrder(context.request),
): Action {
  const { prompt, state } = context.request;
  const { player } = state;
  const { hp, ap } = player.fighter;
  const givingCard = giftReduction(prompt);
  const cardCost = (id: number) => {
    const { cost, response } = order(id);
    if (!givingCard) return cost * 0.5;
    // 交牌既损失自己的牌，也补充对方的手牌。防御和救援牌还可能直接抵消收益。
    return cost + (response ? damageValue : 0);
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
      // 摸一张还会让手牌上限降低一张。仅余一个空位且没有直接伤害牌时也允许换牌。
      const space = hp + ap - player.handCount;
      const cycle =
        ap > 1 &&
        (space <= 0 ||
          (space === 1 &&
            !player.hand.some((c) => cardEffects(c.kind).damage)));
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
            Math.min(player.handCount, hp + ap) + action.count - hp - left,
          );
          const score =
            action.count -
            1.1 * (cycle ? Math.max(0, overflow - 2) : overflow) -
            1.5 * Math.max(0, Math.min(ap, reserve) - left);
          return score > best.score ? { action, score } : best;
        },
        { action: prompt.skip, score: 0 },
      ).action;
    }
    case "play":
      return offers.reduce<Candidate>(
        (best, { action, selection, targets: fixedTargets }) => {
          if (action.kind !== "play" && action.kind !== "skill") return best;
          const candidate =
            action.kind === "skill" && selection
              ? { ...action, cards: select(selection) }
              : action;
          const score = scorePlay(context, candidate, order, fixedTargets);
          return score > best.score ? { action: candidate, score } : best;
        },
        { action: prompt.end, score: 0 },
      ).action;
    default:
      return prompt satisfies never;
  }
}

// 输入已经选好材料的操作。名称只用于查找公开效果，计分只依赖效果、目标和资源成本。
export function scorePlay(
  context: DecisionContext,
  action: Extract<Action, { kind: "play" | "skill" }>,
  order: ReturnType<typeof selectionOrder>,
  fixedTargets?: number[],
) {
  let effects: ActionEffects,
    targets: number[],
    cards: number[],
    points: number;
  if (action.kind === "skill") {
    effects = action.当作
      ? cardEffects(action.当作)
      : skillEffects(action.skill);
    targets = action.targets ?? fixedTargets ?? [];
    cards = action.cards;
    points =
      action.count ??
      (effects.spendAll
        ? context.request.state.player.fighter.ap
        : effects.cost);
  } else {
    effects = order(action.card).effect;
    targets = action.targets ?? [action.target];
    cards = [action.card];
    points = action.cost ?? effects.cost;
  }
  const gain = effects.drawPerDiscard
    ? cards.length * 0.6
    : benefit(context, effects, targets);
  const cost = cards.reduce((sum, id) => sum + order(id).cost * 0.5, 0);
  return gain - cost - points * 0.35;
}
