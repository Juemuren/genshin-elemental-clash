import * as z from "zod";
import { pass, selectCards } from "../../engine/core";
import { defineEffect, type SkillRule } from "../../engine/rules";
import { cardSchema, hitSchema, judgmentSchema } from "../../engine/types";

export const finishStargaze = defineEffect(
  "stargaze",
  z.array(cardSchema),
  (game, seat, preview, answer) => {
    if (!answer) return;
    if (answer.option === pass.id) {
      game.state.deck.unshift(...preview);
      return;
    }
    const ordered = answer.cards.map(
      (id) =>
        preview.find((card) => card.id === id) as (typeof preview)[number],
    );
    game.state.deck.unshift(...ordered.slice(0, Number(answer.option)));
    game.state.deck.push(...ordered.slice(Number(answer.option)));
    game.log({
      kind: "skillActivated",
      skill: "stargaze",
      character: game.characterId(seat),
    });
  },
);

export const revealStargaze = defineEffect(
  "stargazeReveal",
  z.null(),
  (game, seat, _data, answer) => {
    if (!answer || answer.option === pass.id) return;
    const preview = game.take(
      game.state.fighters.filter((fighter) => !fighter.dead).length,
    );
    if (!preview.length) return;
    game.state.decision = {
      seat,
      preview,
      title: { kind: "deckOrderPrompt", skill: "stargaze" },
      options: [
        ...Array.from({ length: preview.length + 1 }, (_, top) => ({
          id: String(top),
          label: {
            kind: "deckSplit",
            top,
            bottom: preview.length - top,
          } as const,
          selection: selectCards(preview, preview.length),
        })),
        pass,
      ],
      handler: finishStargaze.frame(seat, preview),
    };
  },
);

export const finishMirror = defineEffect(
  "mirror",
  hitSchema,
  (game, seat, hit, answer) => {
    if (!answer) return;
    if (answer.option === pass.id) {
      game.state.stack.push({ kind: "defend", hit });
      return;
    }
    game.state.fighters[seat].ap--;
    game.remove(seat, answer.cards);
    game.log({ kind: "damagePrevented", skill: "mirror" });
  },
);

export const finishOracle = defineEffect(
  "oracle",
  z.object({ card: cardSchema, judgment: judgmentSchema }),
  (game, seat, { card, judgment }, answer) => {
    if (!answer) return;
    let result = card;
    if (answer.option !== pass.id) {
      const [replacement] = game.remove(seat, [Number(answer.option)]);
      game.state.discard.pop();
      game.state.discard.push(card);
      result = replacement;
      game.log({ kind: "judgmentReplaced", skill: "oracle", face: result });
    }
    game.state.stack.push({ kind: "judgeResult", judgment, card: result });
  },
);

export const monaSkills = {
  stargaze: {
    onStart(game, seat) {
      game.state.decision = {
        seat,
        title: { kind: "revealDeckPrompt", skill: "stargaze" },
        options: [{ id: "reveal", label: { kind: "reveal" } }, pass],
        handler: revealStargaze.frame(seat, null),
      };
    },
  },
  mirror: {
    beforeDefense(game, seat, hit) {
      const fighter = game.state.fighters[seat];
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
        game.state.decision = {
          seat,
          title: {
            kind: "matchingSuitDefensePrompt",
            skill: "mirror",
            required,
            amount: hit.amount,
          },
          options: [...options, pass],
          handler: finishMirror.frame(seat, hit),
        };
      }
    },
  },
  oracle: {
    beforeJudgment(game, seat, judgment, card) {
      const hand = game.state.fighters[seat].hand;
      if (!game.canUseCards(seat) || !hand.length) return;
      game.state.decision = {
        seat,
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
        handler: finishOracle.frame(seat, { card, judgment }),
      };
    },
  },
} satisfies Record<string, SkillRule>;
