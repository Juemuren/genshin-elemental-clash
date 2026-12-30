import type { DecisionRequest } from "@gec/controllers";
import type { Action, Selection } from "@gec/engine/types";
import { decisionContext } from "./decision";

function firstCards({ cards, count }: Selection) {
  return cards.slice(0, count);
}

export function decideIdle(
  input: DecisionRequest | Pick<DecisionRequest, "prompt">,
): Action {
  const { prompt } = "state" in input ? decisionContext(input).request : input;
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
