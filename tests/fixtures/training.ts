import {
  type Action,
  dispatch,
  type PlayerCharacter,
  type State,
  startTraining,
} from "../../src/application/training";
import type { Card } from "../../src/content/cards";

export function send(state: State, action: Action) {
  const result = dispatch(state, action);
  if (!result.ok)
    throw new Error(`Illegal test action: ${JSON.stringify(action)}`);
  return result.state;
}

export function playing(character: PlayerCharacter = "迪卢克") {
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
