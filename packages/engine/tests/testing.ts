import { fighterAt, type State } from "../src/types";

export function duelFighters(state: Pick<State, "fighters">) {
  if (state.fighters.length !== 2) throw new Error("测试需要两个座位");
  return [fighterAt(state.fighters, 0), fighterAt(state.fighters, 1)] as const;
}
export { pay } from "../src/actions/payments";
export { convertedCard } from "../src/actions/skill-offers";
export { attack } from "../src/combat/combat";
export { modifiedDamageElement } from "../src/query/modifiers";
export { previewAction } from "../src/query/preview";
export { attackRange, seatDistance } from "../src/query/range";
export { queueDamage } from "../src/resolution/hits";
export type { TraceEntry } from "../src/resolution/trace";
export { queueSkillTriggers } from "../src/resolution/triggers";
export { registerSkills } from "../src/rules/skills";
export { analyzeProgram, analyzeRulebook } from "../src/simulation/analyze";
export { simulate } from "../src/simulation/simulation";
export { placeInPile, takeCards } from "../src/state/cards";
export { characterId } from "../src/state/zones";
