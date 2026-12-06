import type * as z from "zod";
import type { Resolution } from "./core";
import { defineEffect, type SkillRule } from "./rules";
import type { Answer, EffectFrame, Seat } from "./types";

export { other, pass, selectCards } from "./core";

export type SkillContext = Pick<
  Resolution,
  | "activeSeat"
  | "ask"
  | "askToActivate"
  | "availableCards"
  | "canUseCards"
  | "character"
  | "characterId"
  | "continueDefense"
  | "currentPhase"
  | "damage"
  | "die"
  | "distance"
  | "draw"
  | "fighter"
  | "giveCards"
  | "heal"
  | "judge"
  | "livingCount"
  | "log"
  | "markSkillUsed"
  | "phase"
  | "pile"
  | "placeInPile"
  | "previousCard"
  | "remove"
  | "replaceJudgment"
  | "resolveJudgment"
  | "returnToDeck"
  | "spendAP"
  | "spendLimited"
  | "take"
  | "usedSkill"
>;

type SkillHooks = {
  [Key in keyof SkillRule]: NonNullable<SkillRule[Key]> extends (
    game: Resolution,
    ...args: infer Args
  ) => infer Result
    ? (game: SkillContext, ...args: Args) => Result
    : SkillRule[Key];
};

export interface SkillDefinition extends SkillHooks {
  id: string;
  description: string;
}

function skillEffect<Data extends EffectFrame["data"]>(
  id: string,
  schema: z.ZodType<Data>,
  resolve: (
    game: SkillContext,
    seat: Seat,
    data: Data,
    answer?: Answer,
  ) => void,
) {
  const { frame, ...effect } = defineEffect(id, schema, resolve);
  return { ...effect, resume: frame };
}

export type DefineSkillEffect = typeof skillEffect;
export type SkillEffect = Pick<ReturnType<DefineSkillEffect>, "id" | "run">;

export function loadSkill(
  create: (effect: DefineSkillEffect) => SkillDefinition,
) {
  const effects: SkillEffect[] = [];
  const skill = create((id, schema, resolve) => {
    const effect = skillEffect(id, schema, resolve);
    effects.push(effect);
    return effect;
  });
  return { skill, effects };
}
