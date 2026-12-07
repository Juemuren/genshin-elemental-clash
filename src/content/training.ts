import * as z from "zod";
import { skillTemplates } from "../../data/templates";
import { createEngine } from "../engine";
import type { Rulebook } from "../engine/rules";
import type { State } from "../engine/types";
import { cards, createDeck } from "./cards";
import { characters, playable } from "./characters";
import { reactionRule } from "./elements";
import { resolveEndPhaseCounters, statuses } from "./statuses";

const characterSchema = z.enum(playable);

export type { Action, State } from "../engine";

const rules = {
  cards,
  characters,
  statuses,
  skills: {},
  effects: {},
  reaction: reactionRule,
  makeDeck: createDeck,
  onEndPhase: resolveEndPhaseCounters,
  mode: {
    automatic: [false, true],
    initialHand: [4, 0],
    defeat: ["defeat", "victory"],
    surrenderRound: 3,
  },
} satisfies Rulebook;

const engine = createEngine(rules, skillTemplates.values());
export const { dispatch, dispatchAsync, legalActions, cost } = engine;

export function startTraining(character: unknown, seed: number) {
  return engine.start([characterSchema.parse(character), "dummy"], seed);
}

export function startTrainingAsync(character: unknown, seed: number) {
  return engine.startAsync([characterSchema.parse(character), "dummy"], seed);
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
