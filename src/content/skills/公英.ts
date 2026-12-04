import type { SkillDefinition } from "../../engine/skills";

export default function 公英(): SkillDefinition {
  return {
    id: "dandelion",
    description:
      "限定技。交换双方装备区，装备数量差小于已损失 HP 时回复 1 点 HP。",
    limited: true,
    offers(game, seat) {
      if (game.currentPhase !== "play" || !game.fighter(seat).limited)
        return [];
      return [
        {
          key: "dandelion",
          label: { kind: "skill", skill: "dandelion" },
          action: { kind: "skill", skill: "dandelion", cards: [] },
        },
      ];
    },
    activate(game, seat) {
      const fighter = game.fighter(seat);
      game.spendLimited(seat);
      game.log({ kind: "emptyEquipmentSwap", skill: "dandelion" });
      if (fighter.hp < game.character(seat).hp) game.heal(seat, 1);
    },
  };
}
