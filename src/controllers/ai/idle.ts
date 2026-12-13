import type { Action, Selection } from "../../engine/types";
import type { DecisionRequest } from "../types";
import { withThinkingTime } from "./thinking-time";

export const idle = withThinkingTime(decideIdle, 1000, 1500);

function firstCards({ cards, count }: Selection) {
  return cards.slice(0, count);
}

export function decideIdle({ prompt }: DecisionRequest): Action {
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
  }
}
