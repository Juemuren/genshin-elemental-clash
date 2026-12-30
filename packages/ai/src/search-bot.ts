import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { BotController } from "@gec/controllers";
import { basicAction } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";
import type { SearchBudget } from "./mcts";
import { counted, type ObserveDecision } from "./metrics";
import { preview } from "./planning";
import { evaluate } from "./position";
import { settle, withReplay } from "./replay";
import { searchCandidates, searchMatch } from "./search-match";

export type SearchRules = ModeSimulation;
export type SearchDecision =
  | {
      kind: "search";
      iterations: number;
      maxDepth: number;
      different: boolean;
      incomplete?: true;
    }
  | { kind: "forced" | "answer" | "unavailable" | "timeout" };

export function createSearchBot(
  simulate: SimulationFactory,
  budget: Omit<SearchBudget, "signal">,
  record?: (decision: SearchDecision, timing: "turn" | "response") => void,
  observe?: ObserveDecision,
): BotController {
  // 每个实例只负责一局中的一个座位，不接收实际对局的随机种子。
  let seed = 1000;
  let previousDraw: string | undefined;
  return withReplay(
    simulate,
    async (request, metrics, restored, signal) => {
      const context = decisionContext(request, simulate);
      const input = context.request;
      signal?.throwIfAborted();
      const timing =
        input.state.turn === input.state.seat ? "turn" : "response";
      const fallback = (kind: "answer" | "unavailable") => {
        metrics.fallback = kind === "answer" ? "replay" : "sample";
        record?.({ kind }, timing);
        return basicAction(context);
      };
      const choices = context.candidates;
      const [only] = choices;
      if (choices.length === 1 && only && !only.selection) {
        record?.({ kind: "forced" }, timing);
        return only.action;
      }
      if (input.prompt.kind === "answer" && !restored)
        return fallback("answer");
      let nextSeed = seed;
      function sample() {
        const rules = restored ?? context.sample(nextSeed++);
        if (rules)
          return {
            state: rules.state,
            rules: restored ?? counted(rules, metrics),
          };
      }
      const first = sample();
      // 已用技能等回合历史可能影响候选，根请求不一致时放弃本次推演。
      if (
        !first ||
        JSON.stringify(first.rules.request(first.state)) !==
          JSON.stringify(input)
      ) {
        seed = nextSeed;
        return fallback("unavailable");
      }
      const draw =
        input.prompt.kind === "draw"
          ? JSON.stringify({
              ...input.state,
              round: undefined,
              turnNumber: undefined,
            })
          : undefined;
      let moves = searchCandidates(input);
      // 静态首选没有计入被动减伤。用根样本复核即时收益，只调整先验，保留搜索机会。
      const preferred = moves[0];
      if (
        !first.state.decision &&
        (preferred?.action.kind === "play" ||
          (preferred?.action.kind === "skill" && preferred.action.当作)) &&
        !budget.expired?.()
      ) {
        const result = await preview(first.rules, preferred.action, signal);
        if (
          result?.immediate &&
          result.score <= evaluate(first.state, first.rules)(input.state.seat)
        ) {
          preferred.prior = 0.5;
          const end = moves.find((move) => move.action.kind === "end");
          if (end) end.prior = 2;
        }
      }
      // 连续停摸且局面不变时，改在正摸牌数中搜索，打破空转。
      if (draw && draw === previousDraw) {
        const draws = moves.filter(
          ({ action }) => action.kind === "draw" && action.count > 0,
        );
        if (draws.length) moves = draws;
      }
      // 多人局轮流重访若干采样。否则每次换手牌都会产生新信息集，后续座位只能尝试首个候选。
      const sampleLimit =
        input.state.fighters.length > 2
          ? Math.ceil(Math.cbrt(budget.iterations))
          : budget.iterations;
      const limit = restored ? 1 : sampleLimit;
      const samples = [first];
      const result = await searchMatch<typeof first>(
        input,
        {
          request: ({ rules, state }) => rules.request(state),
          async advance({ rules, state }, action) {
            let next = await rules.advance(state, action);
            // 唯一且无需选牌的回答不构成策略选择，避免空询问挤占搜索深度。
            for (let i = 0; i < 8 && next.decision; i++) {
              signal?.throwIfAborted();
              if (budget.expired?.()) break;
              const decision = rules.request(next);
              if (!decision) break;
              const choices = decisionContext(decision).candidates;
              const [only] = choices;
              if (!only || only.selection || choices.length !== 1) break;
              next = await rules.advance(next, only.action);
            }
            return { rules, state: next };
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
          async evaluate({ state, rules }) {
            const end = await settle(rules, state, signal, budget.expired);
            if (end) return evaluate(end, rules);
          },
        },
        { ...budget, inheritMean: input.state.fighters.length > 2, signal },
      );
      signal?.throwIfAborted();
      seed = nextSeed;
      if (draw) previousDraw = draw;
      metrics.iterations = result.iterations;
      if (result.iterations) {
        record?.(
          {
            kind: "search",
            iterations: result.iterations,
            ...(result.incomplete && { incomplete: true as const }),
            maxDepth: result.maxDepth,
            different:
              JSON.stringify(result.action) !==
              JSON.stringify(basicAction(context)),
          },
          timing,
        );
      } else {
        const timeout = budget.expired?.();
        metrics.fallback = timeout ? "timeout" : "limit";
        record?.({ kind: timeout ? "timeout" : "unavailable" }, timing);
      }
      return result.action;
    },
    observe,
  );
}
