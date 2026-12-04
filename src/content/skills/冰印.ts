import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { other, pass, selectCards } from "../../engine/skills";
import { cardSchema, seatSchema } from "../../engine/types";
import { isBlack } from "../cards";

export default function 冰印(effect: DefineSkillEffect): SkillDefinition {
  const iceDamage = { amount: 1, element: "cryo" } as const;

  const finishIce = effect(
    "iceTarget",
    z.object({ black: z.boolean(), target: seatSchema }),
    (game, seat, { black, target }, answer) => {
      if (!answer || answer.option === pass.id) return;
      if (black) game.damage({ source: seat, target, ...iceDamage });
      else game.heal(seatSchema.parse(Number(answer.option)), 1);
    },
  );

  const iceJudgment = effect(
    "iceJudgment",
    z.object({ card: cardSchema, target: seatSchema }),
    (game, seat, { card, target }) => {
      const black = isBlack(card.suit);
      const options = black
        ? [
            {
              id: String(target),
              label: {
                kind: "damageTarget",
                ...iceDamage,
                character: game.characterId(target),
              } as const,
            },
          ]
        : [seat, target].map((value) => ({
            id: String(value),
            label: {
              kind: "healTarget",
              character: game.characterId(value),
            } as const,
          }));
      game.ask(
        {
          seat,
          title: { kind: "judgmentColor", skill: "ice", black },
          options: [...options, pass],
        },
        finishIce.resume(seat, { black, target }),
      );
    },
  );

  return {
    id: "ice",
    description:
      "出牌阶段限一次，弃一张牌并支付 1 AP。判定为黑色可对木桩造成 1 点冰伤，红色可令任一角色回复 1 HP。",
    offers(game, seat) {
      const { hand, ap } = game.fighter(seat);
      if (
        game.currentPhase !== "play" ||
        !ap ||
        !hand.length ||
        game.usedSkill("ice")
      )
        return [];
      return [
        {
          key: "ice",
          label: { kind: "skill", skill: "ice" },
          action: { kind: "skill", skill: "ice", cards: [] },
          selection: selectCards(hand, 1),
        },
      ];
    },
    activate(game, seat, action) {
      game.remove(seat, action.cards);
      game.spendAP(seat, 1);
      game.markSkillUsed("ice");
      game.judge(1, {
        seat,
        target: other(seat),
        result: iceJudgment.id,
        skill: "ice",
      });
    },
  };
}
