import type { Card } from "../../src/content/cards";
import type { PlayerCharacter } from "../../src/content/characters";
import {
  type Action,
  dispatch,
  type State,
  startTraining,
} from "../../src/content/training";

export function send(state: State, action: Action) {
  const result = dispatch(state, action);
  if (!result.ok)
    throw new Error(`Illegal test action: ${JSON.stringify(action)}`);
  return result.state;
}

export function playing(character: PlayerCharacter = "diluc") {
  let state = startTraining(character, 73).state;
  if (state.decision)
    state = send(state, { kind: "answer", option: "pass", cards: [] });
  return send(state, { kind: "draw", count: 0 });
}

export function card(
  kind: Card["kind"],
  id = 1000,
  suit: Card["suit"] = "spade",
  rank = 4,
): Card {
  return { id, kind, suit, rank };
}
