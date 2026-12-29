import { type ActionEffects, cardEffects } from "@gec/content/action-effects";
import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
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
    const score = f.dead ? 0 : f.hp + f.sp + hand + 0.5 * equipment;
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
