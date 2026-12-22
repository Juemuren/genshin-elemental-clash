import { characterPool } from "@gec/content/mode-setup";
import training from "@gec/data/modes/训练模式";
import type { State } from "@gec/engine/types";
import { fighterAt } from "@gec/engine/types";
import * as z from "zod";
import { createMatch } from "../../application/session";
import { visibleState } from "../../application/view";

export type { Action, State } from "@gec/engine";

export const trainingOpponent = "木桩";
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
  session(fighterAt(state.fighters, 0).character).dispatch(state, action, seat);
export const legalActions: Training["legalActions"] = (state, seat) =>
  session(fighterAt(state.fighters, 0).character).legalActions(state, seat);

export function startTraining(character: unknown, seed: number) {
  return session(characterSchema.parse(character)).start(seed);
}

export function playerView(state: State) {
  const visible = visibleState(
    training.名称,
    session(fighterAt(state.fighters, 0).character),
    state,
    { kind: "private", seat: 0 },
  );
  const dummy = fighterAt(visible.fighters, 1);
  return {
    ...visible,
    offers: legalActions(state, 0),
    player: { ...visible.player.fighter, hand: visible.player.hand },
    dummy: { ...dummy.fighter, hand: undefined, handCount: dummy.handCount },
  };
}
