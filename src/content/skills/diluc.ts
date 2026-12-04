import * as z from "zod";
import { selectCards } from "../../engine/core";
import { defineEffect, type SkillRule } from "../../engine/rules";
import { cardSchema } from "../../engine/types";

export const finishDawn = defineEffect(
  "dawn",
  z.object({ preview: z.array(cardSchema), count: z.number() }),
  (game, seat, { preview, count }, answer) => {
    if (!answer) return;
    const ordered = answer.cards.map(
      (id) =>
        preview.find((card) => card.id === id) as (typeof preview)[number],
    );
    game.state.fighters[seat].hand.push(...ordered.slice(0, count));
    game.state.deck.push(...ordered.slice(count));
    game.log({ kind: "skillCardsGained", skill: "dawn", count });
    game.phase("play");
  },
);

export const dilucSkills = {
  reverseFlame: {
    costModifier: (fighter, card) => (fighter.hp <= 2 && card.attack ? -1 : 0),
    distanceModifier: (state, seat) => (state.fighters[seat].hp <= 4 ? -1 : 0),
    rangeModifier: (fighter) => (fighter.hp <= 3 ? 2 : 0),
  },
  dawn: {
    offers(game, seat) {
      if (game.state.phase !== "draw") return [];
      const available = game.state.deck.length + game.state.discard.length;
      const limit = Math.min(
        game.state.fighters[seat].ap,
        Math.floor(available / 2),
      );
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
      game.state.fighters[seat].ap -= count;
      if (!preview.length) return;
      game.state.decision = {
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
        handler: finishDawn.frame(seat, { preview, count }),
      };
    },
  },
} satisfies Record<string, SkillRule>;
