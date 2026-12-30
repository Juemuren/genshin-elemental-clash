import { cardEffects } from "@gec/content/action-effects";
import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { BotController, DecisionRequest } from "@gec/controllers";
import type { SettledState } from "@gec/engine/control";
import { isLegal } from "@gec/engine/core";
import { type Action, fighterAt } from "@gec/engine/types";
import { basicAction, decideBasic } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";
import { counted, metricsFor, type ObserveDecision } from "./metrics";
import { evaluate } from "./position";
import { settle, withReplay } from "./replay";
import { searchCandidates } from "./search-match";

type Choice = { action: Action; score: number };
type Stage = Pick<SettledState, "turn" | "turnNumber" | "phase" | "round">;
function sameStage(a: Stage, b: Stage) {
  return (
    a.turn === b.turn &&
    a.turnNumber === b.turnNumber &&
    a.phase === b.phase &&
    a.round === b.round
  );
}

async function compare(
  rules: ModeSimulation,
  state: SettledState,
  input: DecisionRequest,
  signal?: AbortSignal,
) {
  const moves = searchCandidates(input);
  if (!moves.length || moves.length > 12) return;
  let best: Choice | undefined;
  let stage: Stage | undefined;
  for (const { action } of moves) {
    signal?.throwIfAborted();
    const next = await rules.advance(state, action);
    const end = await settle(rules, next, signal);
    if (!end) return;
    if (!end.result) {
      stage ??= end;
      if (!sameStage(end, stage)) return;
    }
    const score = evaluate(end, rules)(input.state.seat);
    if (!best || score > best.score) best = { action, score };
  }
  return best && { ...best, stage };
}

// 首次轮到本人回答时展开候选。之后只用各响应者自己的可见请求推进。
export async function preview(
  rules: ModeSimulation,
  action: Action,
  signal?: AbortSignal,
) {
  const root = rules.state;
  let face: string | undefined;
  if (action.kind === "play")
    face = fighterAt(root.fighters, root.turn).hand.find(
      (card) => card.id === action.card,
    )?.kind;
  if (action.kind === "skill") face = action.当作;
  const direct = !!face && !!cardEffects(face).damage;
  let state = await rules.advance(root, action);
  for (let i = 0; i < 8 && state.decision; i++) {
    signal?.throwIfAborted();
    const current = rules.request(state);
    if (current?.prompt.kind !== "answer") return;
    if (current.state.seat === root.turn) {
      const best = await compare(rules, state, current, signal);
      if (!best || (best.stage && !sameStage(best.stage, root))) return;
      return {
        score: best.score,
        immediate: direct || current.prompt.options.some((o) => o.selection),
      };
    }
    state = await rules.advance(state, decideBasic(current));
  }
  if (state.decision || (!state.result && !sameStage(state, root))) return;
  return { score: evaluate(state, rules)(root.turn), immediate: direct };
}

export function createBasicBot(
  simulate: SimulationFactory,
  observe?: ObserveDecision,
): BotController {
  const plan = withReplay(
    simulate,
    async (input, metrics, restored, signal) => {
      const basic = decideBasic(input);
      if (input.prompt.kind === "answer") {
        const choices = decisionContext(input).candidates;
        if (choices.length === 1 && !choices[0]?.selection) return basic;
        if (!restored) {
          metrics.fallback = "replay";
          return basic;
        }
        const best = await compare(restored, restored.state, input, signal);
        if (!best) metrics.fallback = "limit";
        return best?.action ?? basic;
      }
      if (input.prompt.kind !== "play") return basic;
      const moves = searchCandidates(input)
        .filter(
          ({ action }) => action.kind === "play" || action.kind === "skill",
        )
        .slice(0, 3);
      if (!moves.length) return basic;
      const key = JSON.stringify(input);
      const samples = [];
      for (const seed of [1000, 1001]) {
        const rules = simulate(input, seed);
        if (
          !rules ||
          rules.state.decision ||
          JSON.stringify(rules.request(rules.state)) !== key
        ) {
          metrics.fallback = "sample";
          return basic;
        }
        samples.push({
          rules: counted(rules, metrics),
          baseline: evaluate(rules.state, rules)(input.state.seat),
        });
      }
      let best: Choice | undefined;
      let rejectFirst = false;
      for (const move of moves) {
        let gain = 0;
        let immediate = false;
        for (const { rules, baseline } of samples) {
          signal?.throwIfAborted();
          const result = await preview(rules, move.action, signal);
          if (!result) {
            metrics.fallback = "limit";
            return basic;
          }
          gain += result.score - baseline;
          immediate ||= result.immediate;
        }
        if (immediate && gain <= 0 && move.key === JSON.stringify(basic))
          rejectFirst = true;
        if (gain > 0 && (!best || gain > best.score))
          best = { action: move.action, score: gain };
      }
      if (best) return best.action;
      // 延时效果无法单靠当前资源变化估计，不因短期收益为零而统一停牌。
      if (!rejectFirst) return basic;
      const context = decisionContext(input);
      return basicAction(
        context,
        context.candidates.filter((offer) => !isLegal([offer], basic)),
      );
    },
    observe,
  );
  return async (input, signal) => {
    try {
      return await plan(input, signal);
    } catch (error) {
      signal?.throwIfAborted();
      console.warn("基础人机推演失败，本次使用轻量策略", error);
      observe?.({ ...metricsFor(input), fallback: "error" });
      return decideBasic(input);
    }
  };
}
