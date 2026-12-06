import type { SkillDefinition } from "../../engine/skills";

export default function 束手(): SkillDefinition {
  return {
    id: "restrain",
    description: "锁定技，你无法打出或使用任何手牌。",
    forbidCards: true,
  };
}
