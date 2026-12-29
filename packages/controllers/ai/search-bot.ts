import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
import { requireAt } from "@gec/engine/types";
import type { BotController } from "../types";
import { basicAction } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";
import type { SearchBudget } from "./mcts";
import { searchCandidates, searchMatch } from "./search-match";

export type SearchRules = ModeSimulation;
function evaluate(state: SettledState, rules: SearchRules) {
  const rewards = rules.rewards(state);
  if (rewards) return rewards;
  const teams = rules.teamsFor(state);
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
  simulate: SimulationFactory,
  budget: Omit<SearchBudget, "signal">,
  record?: (decision: SearchDecision, timing: "turn" | "response") => void,
): BotController {
  // 每个实例只负责一局中的一个座位，不接收实际对局的随机种子。
  let seed = 1000;
  let previousDraw: string | undefined;
  return async (request, signal) => {
    const context = decisionContext(request, simulate);
    const input = context.request;
    signal?.throwIfAborted();
    const timing = input.state.turn === input.state.seat ? "turn" : "response";
    const fallback = (kind: "answer" | "unavailable") => {
      record?.({ kind }, timing);
      return basicAction(context);
    };
    const choices = context.candidates;
    const [only] = choices;
    if (choices.length === 1 && only && !only.selection) {
      record?.({ kind: "forced" }, timing);
      return only.action;
    }
    if (input.prompt.kind === "answer") return fallback("answer");
    let nextSeed = seed;
    function sample() {
      const rules = context.sample(nextSeed++);
      if (rules) return { state: rules.state, rules };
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
        async advance({ rules, state }, action) {
          return { rules, state: await rules.advance(state, action) };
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
            JSON.stringify(basicAction(context)),
        },
        timing,
      );
    } else record?.({ kind: "timeout" }, timing);
    return result.action;
  };
}
