import type { SkillDefinition } from "../../engine/skills";

export default function 缴械(): SkillDefinition {
  return {
    id: "disarm",
    description: "锁定技，你的装备区无法置入任何装备牌。",
  };
}
