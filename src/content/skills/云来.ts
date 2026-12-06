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
      "限定技，出牌阶段，你可以消耗所有 AP 并弃置 x 张手牌令自己距离为 1 的至多 2 名其它角色各依次进行 x 次判定：若判定结果为黑色，则该角色受到你对其造成的 1 点雷元素伤害；若判定结果为红色，则该角色弃置 1 张牌。（x 为消耗的 AP 点数）",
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
