import type { SkillDefinition } from "../../engine/skills";

export default function 逆焰(): SkillDefinition {
  return {
    id: "reverseFlame",
    description:
      "锁定技，当你 HP 小于等于 4 时，你与其它所有角色的距离减 1；当你 HP 小于等于 3 时，你的攻击范围加 2；当你 HP 小于等于 2 时，你的所有攻击牌 Cost 减少 1 点。",
    costModifier: (fighter, card) => (fighter.hp <= 2 && card.attack ? -1 : 0),
    distanceModifier: (game, seat) => (game.fighter(seat).hp <= 4 ? -1 : 0),
    rangeModifier: (fighter) => (fighter.hp <= 3 ? 2 : 0),
  };
}
