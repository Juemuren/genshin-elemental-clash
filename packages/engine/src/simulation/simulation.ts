import type { Action, ActionPrompt, GameEvent, Offer, State } from "../types";
import { requireAt } from "../types";

export interface SimulationRequest {
  readonly state: State;
  readonly seat: number;
  readonly prompt?: ActionPrompt;
  readonly offers: readonly Offer[];
}
export type SimulationPolicy = (
  request: SimulationRequest,
) => Action | undefined;
export interface SimulationStep {
  readonly seat: number;
  readonly action: Action;
  readonly events: readonly GameEvent[];
}
export interface SimulationOptions {
  readonly maxSteps?: number;
  readonly policy?: SimulationPolicy;
}
export type SimulationReason = "finished" | "limit" | "stuck" | "rejected";
export interface SimulationResult {
  readonly state: State;
  readonly steps: readonly SimulationStep[];
  readonly events: readonly GameEvent[];
  readonly complete: boolean;
  readonly reason: SimulationReason;
}
export interface SimulationEngine {
  actionsAt(
    state: State,
    seat: number,
  ): {
    prompt?: ActionPrompt;
    offers: Offer[];
  };
  dispatch(
    state: State,
    input: unknown,
    seat?: number,
  ): Promise<
    | { ok: true; state: State; events: GameEvent[] }
    | { ok: false; state: State; events: never[] }
  >;
}

function fill(action: Action, offer: Offer | undefined): Action {
  if (action.kind !== "answer" || !offer?.selection) return action;
  return {
    ...action,
    cards: offer.selection.cards.slice(0, offer.selection.count),
  };
}
// 确定性默认策略：跳过可跳过的阶段，优先放弃可选询问，其余按候选顺序选择。
export const defaultPolicy: SimulationPolicy = ({ prompt, offers }) => {
  const legal = offers.filter((offer) => offer.action.kind !== "surrender");
  if (!legal.length) return;
  switch (prompt?.kind) {
    case "draw":
      return prompt.skip;
    case "play":
      return prompt.end;
    case "discard":
      return {
        kind: "discard",
        cards: prompt.selection.cards.slice(0, prompt.selection.count),
      };
    case "answer": {
      const pass = legal.find(
        (offer) =>
          offer.action.kind === "answer" && offer.action.option === "pass",
      );
      const selected = pass ?? requireAt(legal, 0, "合法操作");
      return fill(selected.action, selected);
    }
    case undefined:
      break;
    default:
      prompt satisfies never;
  }
  return requireAt(legal, 0, "合法操作").action;
};

export async function simulate(
  engine: SimulationEngine,
  state: State,
  options: SimulationOptions = {},
): Promise<SimulationResult> {
  const limit = options.maxSteps ?? 64;
  const policy = options.policy ?? defaultPolicy;
  let current = structuredClone(state);
  const steps: SimulationStep[] = [];
  let events: GameEvent[] = [];
  for (let index = 0; index < limit; index++) {
    if (current.result)
      return {
        state: current,
        steps,
        events,
        complete: true,
        reason: "finished",
      };
    const seat = current.decision?.seat ?? current.turn;
    const { prompt, offers } = engine.actionsAt(current, seat);
    const action = policy({ state: current, seat, prompt, offers });
    if (!action)
      return {
        state: current,
        steps,
        events,
        complete: false,
        reason: "stuck",
      };
    const result = await engine.dispatch(current, action, seat);
    if (!result.ok)
      return {
        state: current,
        steps,
        events,
        complete: false,
        reason: "rejected",
      };
    steps.push({ seat, action, events: result.events });
    events = [...events, ...result.events];
    current = result.state;
  }
  return {
    state: current,
    steps,
    events,
    complete: Boolean(current.result),
    reason: current.result ? "finished" : "limit",
  };
}
