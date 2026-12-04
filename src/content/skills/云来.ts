import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { other, selectCards } from "../../engine/skills";
import { cardSchema, seatSchema } from "../../engine/types";
import { isBlack } from "../cards";

export default function 云来(effect: DefineSkillEffect): SkillDefinition {
  const cloudJudgment = effect(
    "cloudJudgment",
    z.object({ card: cardSchema, target: seatSchema }),
    (game, seat, { card, target }) => {
      if (isBlack(card.suit)) {
        game.damage({ source: seat, target, amount: 1, element: "electro" });
        return;
      }
      const [discarded] = game.fighter(target).hand;
      if (discarded) {
        game.remove(target, [discarded.id]);
        game.log({
          kind: "discardedCard",
          character: game.characterId(target),
          face: discarded,
        });
      }
    },
  );

  return {
    id: "cloud",
    description:
      "限定技。消耗全部 X 点 AP 并弃置 X 张手牌，令距离为 1 的木桩判定 X 次。黑色受 1 点雷伤，红色弃 1 张牌。",
    limited: true,
    offers(game, seat) {
      const { ap, hand, limited } = game.fighter(seat);
      if (
        game.currentPhase !== "play" ||
        !limited ||
        !ap ||
        hand.length < ap ||
        game.distance(seat, other(seat)) > 1
      )
        return [];
      return [
        {
          key: "cloud",
          label: { kind: "skill", skill: "cloud" },
          action: { kind: "skill", skill: "cloud", cards: [] },
          selection: selectCards(hand, ap),
        },
      ];
    },
    activate(game, seat, action) {
      const fighter = game.fighter(seat);
      game.remove(seat, action.cards);
      const remaining = fighter.ap;
      game.spendLimited(seat);
      game.spendAP(seat, remaining);
      game.judge(remaining, {
        seat,
        target: other(seat),
        result: cloudJudgment.id,
        skill: "cloud",
      });
    },
  };
}
