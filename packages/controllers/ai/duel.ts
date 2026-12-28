import { createDeck } from "@gec/content/cards";
import type { SettledState } from "@gec/engine/control";
import { shuffle } from "@gec/engine/core";
import { type Fighter, fighterAt, isKnownCard } from "@gec/engine/types";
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
export function sampleDuel(
  input: DecisionRequest,
  seed: number,
): SettledState | undefined {
  const { state, prompt } = input;
  if (
    state.mode !== "单挑模式" ||
    state.fighters.length !== 2 ||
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
  const count = fighterAt(state.fighters, 1 - state.seat).handCount;
  if (unknown.length !== count + state.deckCount + state.discardCount) return;
  const random = { seed };
  shuffle(random, unknown);
  fighterAt(fighters, 1 - state.seat).hand = unknown.splice(0, count);
  const deck = unknown.splice(0, state.deckCount);
  return {
    ...random,
    fighters: structuredClone(fighters),
    deck,
    discard: unknown,
    turn: state.turn,
    round: state.round,
    phase: prompt.kind,
    stack: [],
    used: [],
    nextEvent: 1,
  };
}

// 只比较公开资源。终局按先后阵营结算，独立于本地玩家所在座位。
function evaluate(state: SettledState) {
  function score(seat: number) {
    const f = fighterAt(state.fighters, seat);
    return f.hp + f.sp + 0.3 * f.hand.length;
  }
  if (state.result === "draw") return () => 0;
  if (state.result) {
    const team = state.winningTeam;
    if (team !== "先" && team !== "后") throw new Error("单挑终局缺少胜方阵营");
    const winner = team === "先" ? 0 : 1;
    return (seat: number) => (seat === winner ? 1 : -1);
  }
  const value = Math.tanh((score(0) - score(1)) / 6);
  return (seat: number) => (seat === 0 ? value : -value);
}

export type DuelRules = Pick<
  MatchSimulation<SettledState>,
  "request" | "advance"
>;
export type DuelDecision =
  | { kind: "search"; iterations: number; maxDepth: number; different: boolean }
  | { kind: "forced" | "answer" | "unavailable" | "timeout" };

export function createDuelBot(
  rules: DuelRules,
  budget: Omit<SearchBudget, "signal">,
  record?: (decision: DuelDecision, timing: "turn" | "response") => void,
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
    const first = sampleDuel(input, nextSeed++);
    // 已用技能等回合历史可能影响候选，根请求不一致时放弃本次推演。
    if (
      !first ||
      JSON.stringify(rules.request(first)) !== JSON.stringify(input)
    ) {
      seed = nextSeed;
      return fallback("unavailable");
    }
    const draw =
      input.prompt.kind === "draw"
        ? JSON.stringify({ ...input.state, round: undefined })
        : undefined;
    let moves = searchCandidates(input);
    // 双方连续停摸且局面不变时，改在正摸牌数中搜索，打破空转。
    if (draw && draw === previousDraw) {
      const draws = moves.filter(
        ({ action }) => action.kind === "draw" && action.count > 0,
      );
      if (draws.length) moves = draws;
    }
    const result = await searchMatch(
      input,
      {
        ...rules,
        sample(current, i) {
          if (!i) return first;
          const state = sampleDuel(current, nextSeed++);
          if (!state) throw new Error("单挑采样失败");
          return state;
        },
        candidates: (current, depth) =>
          depth ? searchCandidates(current) : moves,
        evaluate,
      },
      { ...budget, signal },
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
