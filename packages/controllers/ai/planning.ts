import type { ModeSimulation } from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
import type { Action } from "@gec/engine/types";
import type { BotController, DecisionRequest } from "../types";
import { basicAction, decideBasic } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";
import { evaluate } from "./position";
import { settle, withReplay } from "./replay";
import { searchCandidates } from "./search-match";

async function compare(
  rules: ModeSimulation,
  state: SettledState,
  input: DecisionRequest,
  signal?: AbortSignal,
) {
  const moves = searchCandidates(input);
  if (moves.length < 2 || moves.length > 12) return;
  let best: { action: Action; score: number } | undefined;
  for (const { action } of moves) {
    signal?.throwIfAborted();
    const next = await rules.advance(state, action);
    const end = await settle(rules, next, signal);
    // 任意一条响应链未完成，整组沿用轻量策略。
    if (!end) return;
    const score = evaluate(end, rules)(input.state.seat);
    if (!best || score > best.score) best = { action, score };
  }
  return best;
}

export function createBasicBot(simulate: SimulationFactory): BotController {
  const plan = withReplay(simulate, async (input, restored, signal) => {
    const context = decisionContext(input);
    let offers = context.candidates;
    let basic = basicAction(context, offers);
    if (restored && input.prompt.kind === "answer") {
      const best = await compare(restored, restored.state, input, signal);
      return best?.action ?? basic;
    }
    if (input.prompt.kind !== "play" || basic.kind !== "play") return basic;
    const rules = simulate(input, 1000);
    if (
      !rules ||
      JSON.stringify(rules.request(rules.state)) !== JSON.stringify(input)
    )
      return basic;
    const baseline = evaluate(rules.state, rules)(input.state.seat);
    // 同一采样上按轻量策略的顺序复核，跳过会因后续选牌而亏损的行动。
    for (let attempt = 0; attempt < 3 && basic.kind === "play"; attempt++) {
      const candidate: Action = basic;
      let state = await rules.advance(rules.state, basic);
      for (let i = 0; i < 8 && state.decision; i++) {
        signal?.throwIfAborted();
        const current = rules.request(state);
        if (current?.prompt.kind !== "answer") break;
        if (current.state.seat === input.state.seat) {
          if (!current.prompt.options.some((option) => option.selection)) break;
          const best = await compare(rules, state, current, signal);
          if (best && best.score <= baseline) {
            offers = offers.filter(({ action }) => action !== candidate);
            basic = basicAction(context, offers);
          }
          break;
        }
        state = await rules.advance(state, decideBasic(current));
      }
      if (candidate === basic) break;
    }
    return basic;
  });
  return async (input, signal) => {
    try {
      return await plan(input, signal);
    } catch {
      signal?.throwIfAborted();
      console.warn("基础人机推演失败，本次使用轻量策略");
      return decideBasic(input);
    }
  };
}
