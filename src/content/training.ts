import * as z from "zod";
import { createEngine } from "../engine";
import { cardCost } from "../engine/core";
import type { Rulebook } from "../engine/rules";
import type { Card, Fighter, Seat, State } from "../engine/types";
import { cards, createDeck } from "./cards";
import { characters, playable } from "./characters";
import { reactionRule } from "./elements";
import { skillCatalog, skillEffects } from "./skills";
import { resolveEndPhaseCounters, statuses } from "./statuses";

const characterSchema = z.enum(playable);
const dawnCommand = z.object({
  kind: z.literal("dawn"),
  count: z.number().int().positive(),
});
export type Action = import("../engine").Action | z.infer<typeof dawnCommand>;
export type { State } from "../engine";

const rules = {
  cards,
  characters,
  statuses,
  skills: skillCatalog,
  effects: skillEffects,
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

const engine = createEngine(rules);
export const legalActions = engine.legalActions;
export const cost = (fighter: Fighter, card: Card) =>
  cardCost(rules, fighter, card);

export function startTraining(character: unknown, seed: number) {
  return engine.start([characterSchema.parse(character), "dummy"], seed);
}

export function dispatch(state: State, input: unknown, seat: Seat = 0) {
  const dawn = dawnCommand.safeParse(input);
  return engine.dispatch(
    state,
    dawn.success
      ? { kind: "skill", skill: "dawn", cards: [], count: dawn.data.count }
      : input,
    seat,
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
