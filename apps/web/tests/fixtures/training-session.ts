import { characterPool } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import type { State } from "@gec/engine/types";
import { fighterAt } from "@gec/engine/types";
import * as z from "zod";
import { createMatch } from "../../src/application/match/session";
import { visibleState } from "../../src/application/match/view";

export type { Action, State } from "@gec/engine";

const training = modeTemplates.get("训练模式");
if (training?.开始.方式 !== "自由选角") throw new Error("缺少自由选角模式");
const trainingMode = training.名称;
export const trainingOpponent = training.开始.默认对手;
export const playable = characterPool(training.开始.选角[0].牌池);
const characterSchema = z.enum(playable);
export type PlayerCharacter = z.infer<typeof characterSchema>;

const sessions = new Map<string, ReturnType<typeof createMatch>>();
function session(character: string) {
  const existing = sessions.get(character);
  if (existing) return existing;
  const match = createMatch(trainingMode, {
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
    trainingMode,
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
