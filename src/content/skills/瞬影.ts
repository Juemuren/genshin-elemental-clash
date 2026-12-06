import type { SkillDefinition } from "../../engine/skills";
import { other, selectCards } from "../../engine/skills";

export default function 瞬影(): SkillDefinition {
  return {
    id: "shift",
    description:
      "出牌阶段限 1 次，你可以弃置 1 张牌使你本回合与 1 名其它角色距离为 1。",
    distanceModifier: (game, seat) =>
      game.activeSeat === seat && game.usedSkill("shift") ? -1 : 0,
    offers(game, seat) {
      const { hand } = game.fighter(seat);
      if (
        game.currentPhase !== "play" ||
        !hand.length ||
        game.usedSkill("shift")
      )
        return [];
      return [
        {
          key: "shift",
          label: { kind: "skill", skill: "shift" },
          action: { kind: "skill", skill: "shift", cards: [] },
          selection: selectCards(hand, 1),
        },
      ];
    },
    activate(game, seat, action) {
      game.remove(seat, action.cards);
      game.markSkillUsed("shift");
      game.log({
        kind: "distanceSet",
        skill: "shift",
        distance: 1,
        character: game.characterId(other(seat)),
      });
    },
  };
}
