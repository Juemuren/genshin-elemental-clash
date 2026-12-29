import type { SettledState } from "@gec/engine/control";
import { shuffle } from "@gec/engine/core";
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
import { type DecisionRequest, decisionRequest } from "./mode-view";

// 只从可见请求重建回合决策。没有弃牌明细时，弃牌与未知手牌、牌堆共用剩余牌池。
function sampleState(
  input: DecisionRequest,
  seed: number,
): SettledState | undefined {
  const { state, prompt } = input;
  if (
    state.fighters.length < 2 ||
    state.turn !== state.seat ||
    prompt.kind === "answer" ||
    state.phase !== prompt.kind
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
  shuffle(random, unknown);
  for (const [i, f] of state.fighters.entries()) {
    if (i !== state.seat)
      fighterAt(fighters, i).hand = unknown.splice(0, f.handCount);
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
    phase: prompt.kind,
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
  const view = input.state;
  const division = simulationDivision(view.mode);
  if (!division) return;
  const state = sampleState(input, seed);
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
