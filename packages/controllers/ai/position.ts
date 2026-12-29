import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
import { requireAt } from "@gec/engine/types";
import { retention } from "./basic";

export function evaluate(state: SettledState, rules: ModeSimulation) {
  const rewards = rules.rewards(state);
  if (rewards) return rewards;
  const teams = rules.teamsFor(state);
  const scores = new Map<string, number>();
  for (const [seat, f] of state.fighters.entries()) {
    const team = requireAt(teams, seat, "阵营");
    const hand = f.hand.reduce(
      (sum, card) => sum + Math.min(0.6, retention(card.kind, f.hp) * 0.25),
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
