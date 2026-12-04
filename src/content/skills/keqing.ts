import * as z from "zod";
import { other, selectCards } from "../../engine/core";
import { defineEffect, type SkillRule } from "../../engine/rules";
import { cardSchema, seatSchema } from "../../engine/types";
import { isBlack } from "../cards";

export const cloudJudgment = defineEffect(
  "cloudJudgment",
  z.object({ card: cardSchema, target: seatSchema }),
  (game, seat, { card, target }) => {
    if (isBlack(card.suit)) {
      game.state.stack.push({
        kind: "hit",
        hit: { source: seat, target, amount: 1, element: "electro" },
      });
      return;
    }
    const [discarded] = game.state.fighters[target].hand;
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

export const keqingSkills = {
  shift: {
    distanceModifier: (state, seat) =>
      state.turn === seat && state.used.includes("shift") ? -1 : 0,
    offers(game, seat) {
      const { state } = game;
      const { hand } = state.fighters[seat];
      if (
        state.phase !== "play" ||
        !hand.length ||
        state.used.includes("shift")
      )
        return [];
      return [
        {
          key: "shift",
          label: { kind: "skill", skill: "shift" },
          action: { kind: "skill", skill: "shift", cards: [] },
          selection: selectCards(hand, 1),
        },
      ];
    },
    activate(game, seat, action) {
      game.remove(seat, action.cards);
      game.state.used.push("shift");
      game.log({
        kind: "distanceSet",
        skill: "shift",
        distance: 1,
        character: game.characterId(other(seat)),
      });
    },
  },
  cloud: {
    limited: true,
    offers(game, seat) {
      const { ap, hand, limited } = game.state.fighters[seat];
      if (
        game.state.phase !== "play" ||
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
      const fighter = game.state.fighters[seat];
      game.remove(seat, action.cards);
      const remaining = fighter.ap;
      fighter.limited--;
      fighter.ap = 0;
      game.state.stack.push({
        kind: "judge",
        remaining,
        judgment: {
          seat,
          target: other(seat),
          result: cloudJudgment.id,
          skill: "cloud",
        },
      });
    },
  },
} satisfies Record<string, SkillRule>;
