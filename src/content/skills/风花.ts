import type { SkillDefinition } from "../../engine/skills";

export default function 风花(): SkillDefinition {
  return {
    id: "windflower",
    description: "出牌阶段，使用的牌与上一张牌花色或点数相同，则摸 1 张牌。",
    afterPlay(game, seat, card) {
      const previous = game.previousCard;
      if (
        previous &&
        (previous.suit === card.suit || previous.rank === card.rank)
      ) {
        const count = 1;
        game.log({ kind: "skillDraw", skill: "windflower", count });
        game.draw(seat, count);
      }
    },
  };
}
