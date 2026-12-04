import type { SkillDefinition } from "../../engine/skills";

export default function 束手(): SkillDefinition {
  return {
    id: "restrain",
    description: "无法使用或打出手牌。",
    forbidCards: true,
  };
}
