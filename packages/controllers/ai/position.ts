import {
  type ActionEffects,
  cardEffects,
  pointEffects,
  statusEffects,
} from "@gec/content/action-effects";
import { characterInfo } from "@gec/content/characters";
import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
import type { StatusRule } from "@gec/engine/rules";
import { requireAt } from "@gec/engine/types";

export function retention(effects: ActionEffects, hp: number) {
  if (effects.rescueOthers) return hp <= 2 ? 5 : 2.5;
  if (effects.selfRescue) return hp <= 1 ? 4 : 1.5;
  if (effects.cancelTarget) return hp <= 2 ? 3 : 2;
  if (effects.reduction) return hp <= 2 ? 2 : 1.3;
  if (effects.draw) return 2;
  if (effects.damage) return 1.2;
  return 1;
}

// 引擎的稳定状态也包含等待回答的询问。只有响应链结束后才能对局面计分。
type ScorableState = Extract<SettledState, { readonly decision?: never }>;

// 以 HP 为单位。禁用手牌和技能是损失，免伤和免附着则保护持有者。
const blockCost = {
  cards: 0.5,
  skills: 0.25,
  defense: 0.25,
  damage: -0.5,
  attachment: -0.25,
} satisfies Record<NonNullable<StatusRule["block"]>[number], number>;

function statusCost(state: ScorableState, name: string) {
  const effect = statusEffects(name);
  const {
    block,
    boostDamage,
    beforeTurn,
    afterTurn,
    afterUse,
    afterElementalDamage,
    clearOnDamage: _damage,
    clearOnDying: _dying,
    clearOnElement: _element,
    ...rest
  } = effect;
  // 解除条件由模拟推进，已解除的状态不再计价。
  rest satisfies Record<string, never>;
  const affected = () =>
    state.fighters.filter((f) => !f.dead && f.statuses.includes(name)).length;
  const damage = (hit: StatusRule["afterTurn"]) =>
    hit?.点数 === "同状态角色数" ? affected() : (hit?.点数 ?? 0);
  const pending = beforeTurn === "跳过回合" ? 1 : damage(beforeTurn);
  const spread = afterElementalDamage && affected() > 1 ? 0.25 : 0;
  return (
    (block ?? []).reduce((sum, key) => sum + blockCost[key], 0) +
    0.5 * (pending + damage(afterTurn) + (boostDamage ?? 0)) +
    0.25 * damage(afterUse) +
    spread
  );
}

const resourceValue = { HP: 1, AP: 0.25 };

function pointValue(name: string, count: number) {
  const rule = pointEffects(name);
  const {
    出牌阶段: play,
    结束阶段: end,
    技能类型,
    名称: _name,
    描述: _description,
    ...rest
  } = rule;
  rest satisfies Record<string, never>;
  const usable = play
    ? Math.floor(count / play.消耗) * play.点数 * resourceValue[play.增加]
    : 0;
  const loss = end ? Math.floor(count / end.消耗) * end.流失生命点数 : 0;
  return usable - loss + (技能类型 ? count * 0.25 : 0);
}

export function evaluate(state: ScorableState, rules: ModeSimulation) {
  const rewards = rules.rewards(state);
  if (rewards) return rewards;
  const teams = rules.teamsFor(state);
  const scores = new Map<string, number>();
  for (const [seat, f] of state.fighters.entries()) {
    const team = requireAt(teams, seat, "阵营");
    const hand = f.hand.reduce(
      (sum, card) =>
        sum + Math.min(0.6, retention(cardEffects(card.kind), f.hp) * 0.25),
      0,
    );
    const equipment = f.piles.装备区?.length ?? 0;
    const points = Object.entries(f.points).reduce(
      (total, [name, n]) => total + pointValue(name, n),
      0,
    );
    const statuses = f.statuses.reduce(
      (sum, name) => sum + statusCost(state, name),
      0,
    );
    const hpChange =
      f.hpLimit === undefined ? 0 : f.hpLimit - characterInfo(f.character).hp;
    const apChange =
      f.apLimit === undefined ? 0 : f.apLimit - characterInfo(f.character).ap;
    const score = f.dead
      ? 0
      : f.hp +
        f.sp +
        hand +
        0.5 * equipment +
        resourceValue.AP * (f.ap + apChange) +
        0.25 * hpChange +
        points -
        statuses -
        (f.aura ? 0.25 : 0);
    scores.set(team, (scores.get(team) ?? 0) + score);
  }
  return (seat: number) => {
    const team = requireAt(teams, seat, "阵营");
    const own = scores.get(team) ?? 0;
    const opponent = Math.max(
      0,
      ...Array.from(scores, ([key, value]) => (key === team ? 0 : value)),
    );
    return Math.tanh((own - opponent) / 6);
  };
}
