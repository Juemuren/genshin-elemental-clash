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
      "摸牌阶段可花费 X 点 AP，查看牌顶 2X 张牌，获得其中 X 张，其余按指定顺序放到牌底。",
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
