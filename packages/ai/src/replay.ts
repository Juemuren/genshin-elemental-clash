import {
  type ModeSimulation,
  samplePublicPlay,
} from "@gec/content/mode-simulation";
import type { BotController, DecisionRequest } from "@gec/controllers";
import type { SettledState } from "@gec/engine/control";
import { isLegal } from "@gec/engine/core";
import { type Action, decisionFor } from "@gec/engine/types";
import { decideBasic } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";
import {
  counted,
  type DecisionMetrics,
  metricsFor,
  type ObserveDecision,
} from "./metrics";

// 只推进尚未结束的响应链，不跨过下一个回合操作。模拟策略不再启动推演。
export async function settle(
  rules: ModeSimulation,
  state: SettledState,
  signal?: AbortSignal,
  expired?: () => boolean,
) {
  for (let i = 0; state.decision; i++) {
    signal?.throwIfAborted();
    if (i >= 8 || expired?.()) return;
    const request = rules.request(state);
    if (!request) return;
    state = await rules.advance(state, decideBasic(request));
  }
  return state;
}

type Previous = {
  request: DecisionRequest;
  action: Action;
  restored?: ModeSimulation;
};

async function resume(
  simulate: SimulationFactory,
  previous: Previous,
  input: DecisionRequest,
  metrics: DecisionMetrics,
  signal?: AbortSignal,
) {
  const { request, action } = previous;
  const { seat, turn, round, mode } = input.state;
  const before = request.state;
  if (
    seat !== before.seat ||
    turn !== before.turn ||
    input.state.turnNumber !== before.turnNumber ||
    round !== before.round ||
    mode !== before.mode
  )
    return;
  const rules = previous.restored ?? simulate(request, 1000);
  if (!rules) {
    metrics.replay = "missingSample";
    return;
  }
  if (JSON.stringify(rules.request(rules.state)) !== JSON.stringify(request)) {
    metrics.replay = "mismatch";
    return;
  }
  return follow(rules, action, input, metrics, signal);
}

// 选项唯一仍可能有多种选牌顺序。只接受不需选择或所有位置都已固定的回答。
function forcedAnswer(request: DecisionRequest) {
  const choices = decisionContext(request).candidates;
  const [only] = choices;
  if (choices.length !== 1 || !only || only.action.kind !== "answer") return;
  const { action, selection } = only;
  if (!selection || selection.count === 0) return action;
  const { cards, count, distribution } = selection;
  if (cards.length !== count) return;
  if (
    count > 1 &&
    (!distribution?.groupBy ||
      distribution.lanes.some((lane) => lane.count > 1))
  )
    return;
  const answer = { ...action, cards: cards.slice() };
  if (isLegal(choices, answer)) return answer;
}

async function follow(
  rules: ModeSimulation,
  action: Action,
  input: DecisionRequest,
  metrics: DecisionMetrics,
  signal?: AbortSignal,
) {
  metrics.replay = "mismatch";
  metrics.advances++;
  let state = await rules.advance(rules.state, action);
  const expected = JSON.stringify(input);
  for (let i = 0; i < 8 && state.decision; i++) {
    signal?.throwIfAborted();
    // 双方都能先提交时，按本人视角恢复询问。另一方在采样分支中独立作答。
    if (state.decision.seat !== input.state.seat) {
      const decision = decisionFor(state, input.state.seat);
      if (decision) state = { ...state, decision };
    }
    const current = rules.request(state);
    if (!current) return;
    if (current.state.seat === input.state.seat)
      return JSON.stringify(current) === expected
        ? { ...rules, state }
        : undefined;
    // 不能猜测其他座位在真实对局中做了什么选择。
    const answer = forcedAnswer(current);
    if (!answer) {
      metrics.replay = "ambiguous";
      return;
    }
    metrics.advances++;
    state = await rules.advance(state, answer);
  }
  if (state.decision) metrics.replay = "depth";
}

// 每局每个座位各自创建，最多保留上次可见请求和一份已核对的采样局面。
export function withReplay(
  simulate: SimulationFactory,
  decide: (
    input: DecisionRequest,
    metrics: DecisionMetrics,
    restored?: ModeSimulation,
    signal?: AbortSignal,
  ) => Promise<Action>,
  observe?: ObserveDecision,
): BotController {
  let previous: Previous | undefined;
  return async ({ publicPlay, ...request }, signal) => {
    signal?.throwIfAborted();
    const last = previous;
    previous = undefined;
    const metrics = metricsFor(request);
    let restored =
      last && request.prompt.kind === "answer"
        ? await resume(simulate, last, request, metrics, signal)
        : undefined;
    if (restored) metrics.replay = "previous";
    if (
      !restored &&
      publicPlay &&
      request.prompt.kind === "answer" &&
      publicPlay.before.seat === request.state.seat &&
      publicPlay.before.mode === request.state.mode &&
      publicPlay.before.turn === request.state.turn &&
      publicPlay.before.round === request.state.round &&
      publicPlay.before.turnNumber === request.state.turnNumber
    ) {
      metrics.replay = "missingSample";
      for (let i = 0; i < 3 && !restored; i++) {
        signal?.throwIfAborted();
        const start = samplePublicPlay(publicPlay, 1000 + i);
        if (start)
          restored = await follow(
            start.rules,
            start.action,
            request,
            metrics,
            signal,
          );
      }
      if (restored) metrics.replay = "publicPlay";
    }
    signal?.throwIfAborted();
    const action = await decide(
      request,
      metrics,
      restored && counted(restored, metrics),
      signal,
    );
    signal?.throwIfAborted();
    previous = { request, action, restored };
    observe?.(metrics);
    return action;
  };
}
