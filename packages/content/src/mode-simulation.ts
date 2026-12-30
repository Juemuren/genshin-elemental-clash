import type { SettledState } from "@gec/engine/control";
import { isLegal, shuffle } from "@gec/engine/core";
import {
  type Action,
  type Fighter,
  fighterAt,
  isKnownCard,
  requireAt,
} from "@gec/engine/types";
import { createDeck } from "./cards";
import { characterInfo } from "./characters";
import { createModeMatch } from "./mode-match";
import { characterPool, deputiesFor, simulationDivision } from "./mode-setup";
import {
  type DecisionRequest,
  decisionRequest,
  type PlayerState,
} from "./mode-view";

// 只从可见请求重建回合决策。没有弃牌明细时，弃牌与未知手牌、牌堆共用剩余牌池。
function sampleState(
  state: PlayerState,
  seed: number,
  played: readonly number[] = [],
): SettledState | undefined {
  const { phase } = state;
  if (
    state.fighters.length < 2 ||
    (phase !== "play" && phase !== "draw" && phase !== "discard")
  )
    return;
  const visible = new Set(state.player.hand.map((card) => card.id));
  const fighters: Fighter[] = [];
  for (const [index, { fighter }] of state.fighters.entries()) {
    const piles: Fighter["piles"] = {};
    for (const [key, cards] of Object.entries(fighter.piles)) {
      if (!cards.every(isKnownCard)) return;
      piles[key] = cards;
      for (const card of cards) visible.add(card.id);
    }
    fighters.push({
      ...fighter,
      piles,
      hand: index === state.seat ? state.player.hand : [],
    });
  }
  const unknown = createDeck().filter((card) => !visible.has(card.id));
  const count = state.fighters.reduce(
    (sum, f, i) => sum + (i === state.seat ? 0 : f.handCount),
    0,
  );
  if (unknown.length !== count + state.deckCount + state.discardCount) return;
  const random = { seed };
  // 公开材料可能已在装备区。只将未入可见区域的材料从未知池放回手牌。
  if (played.length) {
    const actor = fighterAt(fighters, state.turn);
    const placed = new Set(
      Object.values(actor.piles)
        .flat()
        .map((card) => card.id),
    );
    for (const id of played) {
      if (placed.has(id)) continue;
      const index = unknown.findIndex((card) => card.id === id);
      if (
        index < 0 ||
        actor.hand.length >= fighterAt(state.fighters, state.turn).handCount
      )
        return;
      actor.hand.push(...unknown.splice(index, 1));
    }
  }
  shuffle(random, unknown);
  for (const [i, f] of state.fighters.entries()) {
    if (i === state.seat) continue;
    const { hand } = fighterAt(fighters, i);
    hand.push(...unknown.splice(0, f.handCount - hand.length));
  }
  const deck = unknown.splice(0, state.deckCount);
  return {
    ...random,
    fighters: structuredClone(fighters),
    deck,
    discard: unknown,
    turn: state.turn,
    lastTurn: state.lastTurn,
    revealedSeats: state.revealedSeats?.slice(),
    round: state.round,
    phase,
    turnNumber: state.turnNumber,
    activations: structuredClone(state.activations),
    stack: [],
    used: [],
    nextEvent: 1,
  };
}

const pool = characterPool("原神");
const pairs = pool.flatMap((character) =>
  deputiesFor(character, pool).map((deputy) => {
    const a = characterInfo(character);
    const b = characterInfo(deputy);
    return {
      character,
      deputy,
      hp: Math.floor((a.hp + b.hp) / 2),
      ap: Math.floor((a.ap + b.ap) / 2),
    };
  }),
);

export interface ModeSimulation {
  state: SettledState;
  request(state: SettledState): DecisionRequest | undefined;
  advance(state: SettledState, action: Action): Promise<SettledState>;
  teamsFor(state: SettledState): readonly string[];
  rewards(state: SettledState): ((seat: number) => number) | undefined;
}

// 每次采样只用当前座位可见的身份、武将和公开上限补全开局。
export function sampleMatch(
  input: DecisionRequest,
  seed: number,
): ModeSimulation | undefined {
  if (
    input.state.seat !== input.state.turn ||
    input.prompt.kind === "answer" ||
    input.state.phase !== input.prompt.kind
  )
    return;
  return samplePosition(input.state, seed);
}

export function samplePublicPlay(
  origin: NonNullable<DecisionRequest["publicPlay"]>,
  seed: number,
) {
  const { before, card, targets, conversion } = origin;
  if (before.phase !== "play" || before.seat === before.turn) return;
  const rules = samplePosition(before, seed, conversion?.materials ?? [card]);
  if (!rules) return;
  const request = rules.request(rules.state);
  if (!request) return;
  if (conversion) {
    const [first, ...rest] = targets;
    if (first === undefined || conversion.materials[0] !== card) return;
    const action: Action = {
      kind: "skill",
      skill: conversion.skill,
      当作: conversion.as,
      cards: conversion.materials.slice(),
      targets: [first, ...rest],
    };
    if (isLegal(request.offers, action)) return { rules, action };
    return;
  }
  for (const { action } of request.offers) {
    if (action.kind !== "play" || action.card !== card) continue;
    const seats = action.targets ?? [action.target];
    if (
      seats.length === targets.length &&
      seats.every((s, i) => s === targets[i])
    )
      return { rules, action };
  }
}

function samplePosition(
  view: PlayerState,
  seed: number,
  played: readonly number[] = [],
): ModeSimulation | undefined {
  const division = simulationDivision(view.mode);
  if (!division) return;
  const state = sampleState(view, seed, played);
  if (!state) return;
  const { mode, fighters } = view;
  const random = { seed: state.seed };

  const distribution =
    "身份表" in division ? division.身份表[fighters.length] : undefined;
  const roles = Object.entries(distribution ?? {}).flatMap(([role, count]) =>
    Array<string>(count - fighters.filter((f) => f.role === role).length).fill(
      role,
    ),
  );
  shuffle(random, roles);
  if (view.player.generals) {
    state.generals = fighters.map((f) => ({ shown: f.generals?.shown ?? 0 }));
  }
  const seats = fighters.map((f, i) => {
    const local = i === view.seat;
    if (!f.generals)
      return {
        character: f.character ?? f.fighter.character,
        role: f.role ?? roles.pop(),
        local,
      };
    const choices = pairs.filter(
      (p) =>
        (!f.character || f.character === p.character) &&
        (!f.deputy || f.deputy === p.deputy) &&
        ((f.character && f.deputy) || (p.hp === f.hp && p.ap === f.ap)),
    );
    shuffle(random, choices);
    const { character, deputy } = requireAt(choices, 0, "可用双将");
    const fighter = fighterAt(state.fighters, i);
    fighter.character = `双将-${i}`;
    fighter.instanceId = `${character}-${i}`;
    fighter.element ??= characterInfo(character).element;
    return { character, deputy, local };
  });
  state.seed = random.seed;
  const match = createModeMatch(
    mode,
    { 座位: seats },
    { continueAfterElimination: true },
  );
  return {
    state,
    teamsFor: match.teamsFor,
    rewards(current: SettledState) {
      if (!current.result) return;
      if (current.result === "draw") return () => 0;
      const winner = current.winningTeam;
      if (!winner) throw new Error("终局缺少胜方阵营");
      const teams = match.teamsFor(current);
      return (seat: number) =>
        requireAt(teams, seat, "阵营") === winner ? 1 : -1;
    },
    request(current: SettledState) {
      if (current.result) return;
      const request = decisionRequest(
        mode,
        match,
        current,
        current.decision?.seat ?? current.turn,
      );
      if (!request) throw new Error("模拟缺少决策");
      return request;
    },
    async advance(current: SettledState, action: Action) {
      const result = await match.dispatch(
        current,
        action,
        current.decision?.seat ?? current.turn,
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      return result.state;
    },
  };
}
