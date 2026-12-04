import type { SkillDefinition } from "../../engine/skills";

export default function 玉衡(): SkillDefinition {
  return {
    id: "jade",
    description:
      "攻击牌或即时锦囊牌只有一个目标时，可额外指定一个距离为 1 的合法目标。",
  };
}
