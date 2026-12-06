import * as z from "zod";
import type { DefineSkillEffect, SkillDefinition } from "../../engine/skills";
import { pass, selectCards } from "../../engine/skills";
import { cardSchema } from "../../engine/types";

export default function 观星(effect: DefineSkillEffect): SkillDefinition {
  const finishStargaze = effect(
    "stargaze",
    z.array(cardSchema),
    (game, seat, preview, answer) => {
      if (!answer) return;
      if (answer.option === pass.id) {
        game.returnToDeck(preview, "top");
        return;
      }
      const ordered = answer.cards.map(
        (id) =>
          preview.find((card) => card.id === id) as (typeof preview)[number],
      );
      game.returnToDeck(ordered.slice(0, Number(answer.option)), "top");
      game.returnToDeck(ordered.slice(Number(answer.option)), "bottom");
      game.log({
        kind: "skillActivated",
        skill: "stargaze",
        character: game.characterId(seat),
      });
    },
  );

  const revealStargaze = effect(
    "stargazeReveal",
    z.null(),
    (game, seat, _data, answer) => {
      if (!answer || answer.option === pass.id) return;
      const preview = game.take(game.livingCount);
      if (!preview.length) return;
      game.ask(
        {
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
        },
        finishStargaze.resume(seat, preview),
      );
    },
  );

  return {
    id: "stargaze",
    description:
      "回合开始阶段，你可以观看牌堆顶的 x 张牌，以任意方式将牌置于牌堆顶或牌堆底。（x 为当前场上存活角色数）",
    onStart(game, seat) {
      game.ask(
        {
          seat,
          activationSkill: "stargaze",
          title: { kind: "revealDeckPrompt", skill: "stargaze" },
          options: [{ id: "reveal", label: { kind: "reveal" } }, pass],
        },
        revealStargaze.resume(seat, null),
      );
    },
  };
}
