import type { Execution } from "@gec/dsl/runtime/program";
import type { Resolution } from "../resolution/core";

export function enqueue(game: Resolution, state: Execution) {
  if (state.remaining.length) game.push(state);
}
