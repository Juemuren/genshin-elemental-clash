import { fighterAt, type State } from "../types";

export function duelFighters(state: Pick<State, "fighters">) {
  if (state.fighters.length !== 2) throw new Error("测试需要两个座位");
  return [fighterAt(state.fighters, 0), fighterAt(state.fighters, 1)] as const;
}
export { analyzeProgram, analyzeRulebook } from "../analyze";
export { attack } from "../combat";
export { characterId, pay } from "../dsl";
export {
  convertedCard,
  modifiedDamageElement,
  queueSkillTriggers,
} from "../dsl-skills";
export { previewAction } from "../preview";
export { simulate } from "../simulation";
export { registerSkills } from "../skills";
export type { TraceEntry } from "../trace";
