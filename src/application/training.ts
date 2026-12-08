import * as z from "zod";
import training from "../../data/modes/训练模式";
import { createModeEngine } from "../content/mode-engine";
import { characterPool } from "../content/mode-setup";
import type { State } from "../engine/types";

export type { Action, State } from "../engine";

export const trainingOpponents = characterPool(training.开始.选角[1].牌池);
export const trainingOpponent = trainingOpponents[0];
export const playable = characterPool(training.开始.选角[0].牌池);
const characterSchema = z.enum(playable);
export type PlayerCharacter = z.infer<typeof characterSchema>;

const engine = createModeEngine({
  automatic: [false, true],
  initialHand: training.开始.初始手牌,
  defeat: ["defeat", "victory"],
  surrenderRound: training.结束.投降起始轮,
});
export const { dispatch, dispatchAsync, legalActions } = engine;

export function startTraining(character: unknown, seed: number) {
  return engine.start(
    [characterSchema.parse(character), trainingOpponent],
    seed,
  );
}

export function startTrainingAsync(character: unknown, seed: number) {
  return engine.startAsync(
    [characterSchema.parse(character), trainingOpponent],
    seed,
  );
}

export function playerView(state: State) {
  const {
    fighters: [player, dummy],
    decision,
  } = state;
  return {
    player,
    dummy: { ...dummy, hand: undefined, handCount: dummy.hand.length },
    round: state.round,
    phase: state.phase,
    turn: state.turn,
    result: state.result,
    deckCount: state.deck.length,
    discardCount: state.discard.length,
    decision: decision?.title,
    activationSkill: decision?.activationSkill,
    preview: decision?.preview ?? [],
    offers: legalActions(state),
  };
}
