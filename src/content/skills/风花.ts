import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";

export default function 风花(effect: DefineSkillEffect): SkillDefinition {
  const draw = effect("windflower", z.null(), (game, seat, _data, answer) => {
    if (answer?.option !== "activate") return;
    game.log({ kind: "skillDraw", skill: "windflower", count: 1 });
    game.draw(seat, 1);
  });
  return {
    id: "windflower",
    description:
      "出牌阶段，当你使用的牌与上一张使用的牌花色或点数相同时，你摸 1 张牌。",
    afterPlay(game, seat, card) {
      const previous = game.previousCard;
      if (
        previous &&
        (previous.suit === card.suit || previous.rank === card.rank)
      ) {
        game.askToActivate(seat, "windflower", draw.resume(seat, null));
      }
    },
  };
}
