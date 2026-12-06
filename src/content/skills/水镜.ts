import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { pass, selectCards } from "../../engine/skills";
import { hitSchema } from "../../engine/types";

export default function 水镜(effect: DefineSkillEffect): SkillDefinition {
  const finishMirror = effect(
    "mirror",
    hitSchema,
    (game, seat, hit, answer) => {
      if (!answer) return;
      if (answer.option === pass.id) {
        game.continueDefense(hit);
        return;
      }
      game.spendAP(seat, 1);
      game.remove(seat, answer.cards);
      game.log({ kind: "damagePrevented", skill: "mirror" });
    },
  );

  return {
    id: "mirror",
    description:
      "当你受到伤害后，你可以消耗 1 点 AP 并弃置 x+1 张同花色的手牌以抵消本次伤害。（x 为伤害值）",
    beforeDefense(game, seat, hit) {
      const fighter = game.fighter(seat);
      if (fighter.ap < 1) return;
      const required = hit.amount + 1;
      const options = [
        ...new Set(fighter.hand.map((card) => card.suit)),
      ].flatMap((suit) => {
        const matching = fighter.hand.filter((card) => card.suit === suit);
        return matching.length >= required
          ? [
              {
                id: suit,
                label: {
                  kind: "skillSuitOption",
                  skill: "mirror",
                  suit,
                } as const,
                selection: selectCards(matching, required),
              },
            ]
          : [];
      });
      if (options.length) {
        game.ask(
          {
            seat,
            activationSkill: "mirror",
            title: {
              kind: "matchingSuitDefensePrompt",
              skill: "mirror",
              required,
              amount: hit.amount,
            },
            options: [...options, pass],
          },
          finishMirror.resume(seat, hit),
        );
      }
    },
  };
}
