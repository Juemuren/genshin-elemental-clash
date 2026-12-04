import * as z from "zod";
import { other, pass, selectCards } from "../../engine/core";
import { defineEffect, type SkillRule } from "../../engine/rules";
import { cardSchema, seatSchema } from "../../engine/types";
import { isBlack } from "../cards";

const iceDamage = { amount: 1, element: "cryo" } as const;

export const finishIce = defineEffect(
  "iceTarget",
  z.object({ black: z.boolean(), target: seatSchema }),
  (game, seat, { black, target }, answer) => {
    if (!answer || answer.option === pass.id) return;
    if (black)
      game.state.stack.push({
        kind: "hit",
        hit: { source: seat, target, ...iceDamage },
      });
    else game.heal(seatSchema.parse(Number(answer.option)), 1);
  },
);

export const iceJudgment = defineEffect(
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
    game.state.decision = {
      seat,
      title: { kind: "judgmentColor", skill: "ice", black },
      options: [...options, pass],
      handler: finishIce.frame(seat, { black, target }),
    };
  },
);

export const qiqiSkills = {
  zombie: {
    onDying(game, seat) {
      const [corpse] = game.take(1);
      if (!corpse) return true;
      const fighter = game.state.fighters[seat];
      fighter.piles.corpses ??= [];
      const corpses = fighter.piles.corpses;
      const duplicate = corpses.some((card) => card.rank === corpse.rank);
      corpses.push(corpse);
      game.log({ kind: "corpsePlaced", skill: "zombie", face: corpse });
      if (duplicate) game.die(seat);
      else game.heal(seat, 1 - fighter.hp);
      return true;
    },
  },
  ice: {
    offers(game, seat) {
      const { state } = game;
      const { hand, ap } = state.fighters[seat];
      if (
        state.phase !== "play" ||
        !ap ||
        !hand.length ||
        state.used.includes("ice")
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
      game.state.fighters[seat].ap--;
      game.state.used.push("ice");
      game.state.stack.push({
        kind: "judge",
        remaining: 1,
        judgment: {
          seat,
          target: other(seat),
          result: iceJudgment.id,
          skill: "ice",
        },
      });
    },
  },
} satisfies Record<string, SkillRule>;
