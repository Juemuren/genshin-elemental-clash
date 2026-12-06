import type { SkillDefinition } from "../../engine/skills";

export default function 玉衡(): SkillDefinition {
  return {
    id: "jade",
    description:
      "你使用的攻击牌和即时锦囊牌如果只有 1 个目标，则可以额外指定 1 名距离为 1 的合法角色为目标。",
  };
}
