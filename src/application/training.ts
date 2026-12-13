import * as z from "zod";
import training from "../../data/modes/训练模式";
import { characterPool } from "../content/mode-setup";
import type { State } from "../engine/types";
import { createMatch } from "./session";
import { visibleState } from "./view";

export type { Action, State } from "../engine";

export const trainingOpponents = characterPool(training.开始.选角[1].牌池);
export const trainingOpponent = characterPool("机关")[0];
export const playable = characterPool(training.开始.选角[0].牌池);
const characterSchema = z.enum(playable);
export type PlayerCharacter = z.infer<typeof characterSchema>;

const sessions = new Map<string, ReturnType<typeof createMatch>>();
function session(character: string) {
  const existing = sessions.get(character);
  if (existing) return existing;
  const match = createMatch(training.名称, {
    座位: [
      { character, local: true },
      { character: trainingOpponent, local: false },
    ],
  });
  sessions.set(character, match);
  return match;
}

type Training = ReturnType<typeof createMatch>;
export const dispatch: Training["dispatch"] = (state, action, seat) =>
  session(state.fighters[0].character).dispatch(state, action, seat);
export const dispatchAsync: Training["dispatchAsync"] = (state, action, seat) =>
  session(state.fighters[0].character).dispatchAsync(state, action, seat);
export const legalActions: Training["legalActions"] = (state, seat) =>
  session(state.fighters[0].character).legalActions(state, seat);

export function startTraining(character: unknown, seed: number) {
  return session(characterSchema.parse(character)).start(seed);
}

export function startTrainingAsync(character: unknown, seed: number) {
  return session(characterSchema.parse(character)).startAsync(seed);
}

export function playerView(state: State) {
  const visible = visibleState(
    training.名称,
    session(state.fighters[0].character),
    state,
    0,
  );
  const dummy = visible.fighters[1];
  return {
    ...visible,
    offers: legalActions(state, 0),
    player: { ...visible.player.fighter, hand: visible.player.hand },
    dummy: { ...dummy.fighter, hand: undefined, handCount: dummy.handCount },
  };
}
