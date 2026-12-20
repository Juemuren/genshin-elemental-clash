import type { Card } from "../../packages/content/cards";
import {
  type Action,
  dispatch,
  type PlayerCharacter,
  type State,
  startTraining,
} from "./training-session";

export async function send(state: State, action: Action) {
  const result = await dispatch(state, action);
  if (!result.ok)
    throw new Error(`Illegal test action: ${JSON.stringify(action)}`);
  return result.state;
}

export async function playing(character: PlayerCharacter = "迪卢克") {
  let state = (await startTraining(character, 73)).state;
  if (state.decision)
    state = await send(state, { kind: "answer", option: "pass", cards: [] });
  return await send(state, { kind: "draw", count: 0 });
}

export function card(
  kind: Card["kind"],
  id = 1000,
  suit: Card["suit"] = "spade",
  rank = 4,
): Card {
  return { id, kind, suit, rank };
}
