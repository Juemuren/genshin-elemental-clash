import {
  type ModeSimulation,
  samplePublicPlay,
} from "@gec/content/mode-simulation";
import type { SettledState } from "@gec/engine/control";
import type { Action } from "@gec/engine/types";
import type { BotController, DecisionRequest } from "../types";
import { decideBasic } from "./basic";
import { decisionContext, type SimulationFactory } from "./decision";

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
  if (
    !rules ||
    JSON.stringify(rules.request(rules.state)) !== JSON.stringify(request)
  )
    return;
  return follow(rules, action, input, signal);
}

async function follow(
  rules: ModeSimulation,
  action: Action,
  input: DecisionRequest,
  signal?: AbortSignal,
) {
  let state = await rules.advance(rules.state, action);
  const expected = JSON.stringify(input);
  for (let i = 0; i < 8 && state.decision; i++) {
    signal?.throwIfAborted();
    const current = rules.request(state);
    if (!current) return;
    if (current.state.seat === input.state.seat)
      return JSON.stringify(current) === expected
        ? { ...rules, state }
        : undefined;
    // 不能猜测其他座位在真实对局中做了什么选择。
    const choices = decisionContext(current).candidates;
    const [only] = choices;
    if (choices.length !== 1 || !only || only.selection) return;
    state = await rules.advance(state, only.action);
  }
}

// 每局每个座位各自创建，最多保留上次可见请求和一份已核对的采样局面。
export function withReplay(
  simulate: SimulationFactory,
  decide: (
    input: DecisionRequest,
    restored?: ModeSimulation,
    signal?: AbortSignal,
  ) => Promise<Action>,
): BotController {
  let previous: Previous | undefined;
  return async ({ publicPlay, ...request }, signal) => {
    signal?.throwIfAborted();
    const last = previous;
    previous = undefined;
    let restored =
      last && request.prompt.kind === "answer"
        ? await resume(simulate, last, request, signal)
        : undefined;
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
      for (let i = 0; i < 3 && !restored; i++) {
        signal?.throwIfAborted();
        const start = samplePublicPlay(publicPlay, 1000 + i);
        if (start)
          restored = await follow(start.rules, start.action, request, signal);
      }
    }
    signal?.throwIfAborted();
    const action = await decide(request, restored, signal);
    signal?.throwIfAborted();
    previous = { request, action, restored };
    return action;
  };
}
