import type { SkillDefinition } from "../../engine/skills";

export default function 公英(): SkillDefinition {
  return {
    id: "dandelion",
    description:
      "限定技，出牌阶段，你可以将任意两名角色的装备区进行交换，若双方装备区的牌数差值小于 x，则你回复 1 点 HP。（x 为你已损失的 HP）",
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
