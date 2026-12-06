import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { selectCards } from "../../engine/skills";
import { cardSchema } from "../../engine/types";

export default function 黎明(effect: DefineSkillEffect): SkillDefinition {
  const finishDawn = effect(
    "dawn",
    z.object({ preview: z.array(cardSchema), count: z.number() }),
    (game, seat, { preview, count }, answer) => {
      if (!answer) return;
      const ordered = answer.cards.map(
        (id) =>
          preview.find((card) => card.id === id) as (typeof preview)[number],
      );
      game.giveCards(seat, ordered.slice(0, count));
      game.returnToDeck(ordered.slice(count), "bottom");
      game.log({ kind: "skillCardsGained", skill: "dawn", count });
      game.phase("play");
    },
  );

  return {
    id: "dawn",
    description:
      "摸牌阶段，你可以选择放弃摸牌，并花费若干点 AP，观看牌堆顶 2x 张牌并获取其中的 x 张牌，其余的 x 张牌以任意顺序置于牌堆底。（x 为花费的 AP 点数）",
    offers(game, seat) {
      if (game.currentPhase !== "draw") return [];
      const available = game.availableCards;
      const limit = Math.min(game.fighter(seat).ap, Math.floor(available / 2));
      return Array.from({ length: limit }, (_, index) => {
        const count = index + 1;
        return {
          key: `dawn-${count}`,
          label: { kind: "skillApOption", skill: "dawn", count },
          action: { kind: "skill", skill: "dawn", cards: [], count },
        };
      });
    },
    activate(game, seat, action) {
      const count = action.count ?? 0;
      const preview = game.take(count * 2);
      game.spendAP(seat, count);
      if (!preview.length) return;
      game.ask(
        {
          seat,
          preview,
          title: { kind: "keepAndBottomPrompt", skill: "dawn", count },
          options: [
            {
              id: "confirm",
              label: { kind: "confirmOrder" },
              selection: selectCards(preview, preview.length),
            },
          ],
        },
        finishDawn.resume(seat, { preview, count }),
      );
    },
  };
}
