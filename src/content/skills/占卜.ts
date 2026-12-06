import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { pass } from "../../engine/skills";
import { cardSchema, judgmentSchema } from "../../engine/types";

export default function 占卜(effect: DefineSkillEffect): SkillDefinition {
  const finishOracle = effect(
    "oracle",
    z.object({ card: cardSchema, judgment: judgmentSchema }),
    (game, seat, { card, judgment }, answer) => {
      if (!answer) return;
      let result = card;
      if (answer.option !== pass.id) {
        result = game.replaceJudgment(seat, card, Number(answer.option));
        game.log({ kind: "judgmentReplaced", skill: "oracle", face: result });
      }
      game.resolveJudgment(judgment, result);
    },
  );

  return {
    id: "oracle",
    description: "任意角色的判定牌成为判定结果前，你可以打出一张牌替代之。",
    beforeJudgment(game, seat, judgment, card) {
      const hand = game.fighter(seat).hand;
      if (!game.canUseCards(seat) || !hand.length) return;
      game.ask(
        {
          seat,
          activationSkill: "oracle",
          title: { kind: "replaceJudgmentPrompt", skill: "oracle" },
          heldJudgment: card,
          options: [
            ...hand.map((item) => ({
              id: String(item.id),
              responseCard: item.id,
              label: { kind: "card", face: item } as const,
            })),
            pass,
          ],
        },
        finishOracle.resume(seat, { card, judgment }),
      );
    },
  };
}
