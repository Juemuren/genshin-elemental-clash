import { createDeck } from "@gec/content/cards";
import type { SettledState } from "@gec/engine/control";
import { shuffle } from "@gec/engine/core";
import {
  type Fighter,
  fighterAt,
  isKnownCard,
  requireAt,
} from "@gec/engine/types";
import type { BotController, DecisionRequest } from "../types";
import { decideBasic } from "./basic";
import { botOffers } from "./choices";
import type { SearchBudget } from "./mcts";
import {
  type MatchSimulation,
  searchCandidates,
  searchMatch,
} from "./search-match";

// 只从可见请求重建回合决策。没有弃牌明细时，弃牌与未知手牌、牌堆共用剩余牌池。
export function sampleMatch(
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

export interface SearchRules
  extends Pick<MatchSimulation<SettledState>, "request" | "advance"> {
  teamsFor(state: SettledState): readonly string[];
}

function evaluate(state: SettledState, rules: SearchRules) {
  const teams = rules.teamsFor(state);
  if (state.result === "draw") return () => 0;
  if (state.result) {
    if (!state.winningTeam) throw new Error("终局缺少胜方阵营");
    return (seat: number) => (teams[seat] === state.winningTeam ? 1 : -1);
  }
  const scores = new Map<string, number>();
  for (const [seat, f] of state.fighters.entries()) {
    const team = requireAt(teams, seat, "阵营");
    const score = f.dead ? 0 : f.hp + f.sp + 0.3 * f.hand.length;
    scores.set(team, (scores.get(team) ?? 0) + score);
  }
  return (seat: number) => {
    const team = requireAt(teams, seat, "阵营");
    const own = scores.get(team) ?? 0;
    const opponent = Math.max(
      0,
      ...Array.from(scores, ([key, value]) => (key === team ? 0 : value)),
    );
    return Math.tanh((own - opponent) / 6);
  };
}

export type SearchDecision =
  | { kind: "search"; iterations: number; maxDepth: number; different: boolean }
  | { kind: "forced" | "answer" | "unavailable" | "timeout" };

export function createSearchBot(
  makeRules: (
    input: DecisionRequest,
    state: SettledState,
    seed: number,
  ) => SearchRules,
  budget: Omit<SearchBudget, "signal">,
  record?: (decision: SearchDecision, timing: "turn" | "response") => void,
): BotController {
  // 每个实例只负责一局中的一个座位，不接收实际对局的随机种子。
  let seed = 1000;
  let previousDraw: string | undefined;
  return async (input, signal) => {
    signal?.throwIfAborted();
    const timing = input.state.turn === input.state.seat ? "turn" : "response";
    const fallback = (kind: "answer" | "unavailable") => {
      record?.({ kind }, timing);
      return decideBasic(input);
    };
    const choices = botOffers(input.offers);
    const [only] = choices;
    if (choices.length === 1 && only && !only.selection) {
      record?.({ kind: "forced" }, timing);
      return only.action;
    }
    if (input.prompt.kind === "answer") return fallback("answer");
    let nextSeed = seed;
    function sample() {
      const state = sampleMatch(input, nextSeed++);
      if (!state) return;
      return { state, rules: makeRules(input, state, state.seed) };
    }
    const first = sample();
    // 已用技能等回合历史可能影响候选，根请求不一致时放弃本次推演。
    if (
      !first ||
      JSON.stringify(first.rules.request(first.state)) !== JSON.stringify(input)
    ) {
      seed = nextSeed;
      return fallback("unavailable");
    }
    const draw =
      input.prompt.kind === "draw"
        ? JSON.stringify({ ...input.state, round: undefined })
        : undefined;
    let moves = searchCandidates(input);
    // 连续停摸且局面不变时，改在正摸牌数中搜索，打破空转。
    if (draw && draw === previousDraw) {
      const draws = moves.filter(
        ({ action }) => action.kind === "draw" && action.count > 0,
      );
      if (draws.length) moves = draws;
    }
    // 多人局轮流重访若干采样。否则每次换手牌都会产生新信息集，后续座位只能尝试首个候选。
    const limit =
      input.state.fighters.length > 2
        ? Math.ceil(Math.cbrt(budget.iterations))
        : budget.iterations;
    const samples = [first];
    const result = await searchMatch<typeof first>(
      input,
      {
        request: ({ rules, state }) => rules.request(state),
        async advance({ rules, state }, action, signal) {
          return { rules, state: await rules.advance(state, action, signal) };
        },
        sample(_, i) {
          const cached = samples[i % limit];
          if (cached) return cached;
          const next = sample();
          if (!next) throw new Error("对局采样失败");
          if (limit < budget.iterations) samples.push(next);
          return next;
        },
        candidates: (current, depth) =>
          depth ? searchCandidates(current) : moves,
        evaluate: ({ state, rules }) => evaluate(state, rules),
      },
      { ...budget, inheritMean: input.state.fighters.length > 2, signal },
    );
    signal?.throwIfAborted();
    seed = nextSeed;
    if (draw) previousDraw = draw;
    if (result.iterations) {
      record?.(
        {
          kind: "search",
          iterations: result.iterations,
          maxDepth: result.maxDepth,
          different:
            JSON.stringify(result.action) !==
            JSON.stringify(decideBasic(input)),
        },
        timing,
      );
    } else record?.({ kind: "timeout" }, timing);
    return result.action;
  };
}
