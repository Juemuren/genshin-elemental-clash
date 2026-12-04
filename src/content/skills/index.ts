import {
  type DefineSkillEffect,
  loadSkill,
  type SkillDefinition,
  type SkillEffect,
} from "../../engine/skills";
import { contentName } from "../load-content";

const modules = import.meta.glob<
  (effect: DefineSkillEffect) => SkillDefinition
>(["./*.ts", "!./index.ts"], { eager: true, import: "default" });

export const skillIdByName = new Map<string, string>();
export const skillText: Record<string, { name: string; description: string }> =
  Object.create(null);
export const skillCatalog = Object.create(null) as Record<
  string,
  SkillDefinition
>;
export const skillEffects = Object.create(null) as Record<string, SkillEffect>;

for (const [path, createSkill] of Object.entries(modules)) {
  const name = contentName(path);
  const { skill, effects } = loadSkill(createSkill);
  if (skillCatalog[skill.id]) throw new Error(`重复的技能 ID：${skill.id}`);
  skillIdByName.set(name, skill.id);
  skillText[skill.id] = { name, description: skill.description };
  skillCatalog[skill.id] = skill;
  for (const effect of effects) {
    if (skillEffects[effect.id])
      throw new Error(`重复的技能效果 ID：${effect.id}`);
    skillEffects[effect.id] = effect;
  }
}
