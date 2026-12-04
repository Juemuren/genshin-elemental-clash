import type { SkillRule } from "../../engine/rules";

export const jeanSkills = {
  windflower: {
    afterPlay(game, seat, card) {
      const previous = game.state.previous;
      if (
        previous &&
        (previous.suit === card.suit || previous.rank === card.rank)
      ) {
        const count = 1;
        game.log({ kind: "skillDraw", skill: "windflower", count });
        game.draw(seat, count);
      }
    },
  },
  dandelion: {
    limited: true,
    offers(game, seat) {
      if (game.state.phase !== "play" || !game.state.fighters[seat].limited)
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
      const fighter = game.state.fighters[seat];
      fighter.limited--;
      game.log({ kind: "emptyEquipmentSwap", skill: "dandelion" });
      if (fighter.hp < game.character(seat).hp) game.heal(seat, 1);
    },
  },
} satisfies Record<string, SkillRule>;
