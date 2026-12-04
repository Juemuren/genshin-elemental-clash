import type { SkillDefinition } from "../../engine/skills";

export default function 缴械(): SkillDefinition {
  return { id: "disarm", description: "装备区无法置入装备牌。" };
}
