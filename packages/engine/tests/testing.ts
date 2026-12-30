import { fighterAt, type State } from "../src/types";

export function duelFighters(state: Pick<State, "fighters">) {
  if (state.fighters.length !== 2) throw new Error("测试需要两个座位");
  return [fighterAt(state.fighters, 0), fighterAt(state.fighters, 1)] as const;
}
export { analyzeProgram, analyzeRulebook } from "../src/analyze";
export { attack } from "../src/combat";
export { modifiedDamageElement } from "../src/modifiers";
export { pay } from "../src/payments";
export { previewAction } from "../src/preview";
export { simulate } from "../src/simulation";
export { convertedCard } from "../src/skill-offers";
export { registerSkills } from "../src/skills";
export type { TraceEntry } from "../src/trace";
export { queueSkillTriggers } from "../src/triggers";
export { characterId } from "../src/zones";
