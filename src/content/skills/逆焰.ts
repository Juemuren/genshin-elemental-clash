import type { SkillDefinition } from "../../engine/skills";

export default function 逆焰(): SkillDefinition {
  return {
    id: "reverseFlame",
    description:
      "HP ≤ 4 时距离减 1，HP ≤ 3 时攻击范围加 2，HP ≤ 2 时攻击牌费用减 1。",
    costModifier: (fighter, card) => (fighter.hp <= 2 && card.attack ? -1 : 0),
    distanceModifier: (game, seat) => (game.fighter(seat).hp <= 4 ? -1 : 0),
    rangeModifier: (fighter) => (fighter.hp <= 3 ? 2 : 0),
  };
}
