import type { Action, Selection } from "@gec/engine/types";
import type { DecisionRequest } from "../types";

function firstCards({ cards, count }: Selection) {
  return cards.slice(0, count);
}

export function decideIdle({
  prompt,
}: Pick<DecisionRequest, "prompt">): Action {
  switch (prompt.kind) {
    case "draw":
      return prompt.skip;
    case "play":
      return prompt.end;
    case "discard":
      return { kind: "discard", cards: firstCards(prompt.selection) };
    case "answer": {
      const option =
        prompt.options.find(({ id }) => id === "pass") ?? prompt.options[0];
      return {
        kind: "answer",
        option: option.id,
        cards: option.selection ? firstCards(option.selection) : [],
      };
    }
    default:
      return prompt satisfies never;
  }
}
