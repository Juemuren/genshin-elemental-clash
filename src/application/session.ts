import type { 模式开局 } from "../../data/types/modes";
import {
  type BotController,
  type DecisionRequest,
  decideIdle,
  human,
} from "../controllers";
import type { Action, GameEvent, State } from "../engine/types";
import type { MatchCommand } from "./commands";
import { createExecution } from "./execution";
import { playerState } from "./view";

export type Step = { state: State; events: GameEvent[] };
export interface BotProgress {
  record?: (command: MatchCommand) => void;
  publish: (step: Readonly<Step>) => void;
  waitWhilePaused?: () => Promise<void> | undefined;
  isActive: () => boolean;
}

export function createMatch(
  mode: string,
  setup: 模式开局,
  bots: Readonly<Record<number, BotController>> = {},
) {
  const { engine, actionsAt, execute, act } = createExecution(mode, setup);
  const { isLocal } = engine;
  function request(state: State, seat: number): DecisionRequest | undefined {
    const { prompt, offers } = actionsAt(state, seat);
    if (!prompt) return;
    return structuredClone({
      prompt,
      offers,
      state: playerState(mode, engine, state, seat),
    });
  }

  function next(state: State) {
    const seat = state.decision?.seat ?? state.turn;
    if (state.result || engine.isLocal(state, seat)) return;
    const current = request(state, seat);
    if (!current) return;
    return { seat, current, controller: bots[seat] ?? decideIdle };
  }

  async function recordAction(
    state: State,
    seat: number,
    action: Action | undefined,
    progress?: BotProgress,
  ) {
    const result = await act(state, seat, action);
    if (result.ok && action)
      progress?.record?.({ kind: "action", seat, action });
    return result;
  }

  function append(step: Step, result: ReturnType<typeof engine.dispatch>) {
    if (!result.ok) throw new Error("控制器返回非法操作");
    step.state = result.state;
    step.events.push(...result.events);
  }

  function advance<T extends Step>(step: T): T {
    for (let turn = next(step.state); turn; turn = next(step.state)) {
      const action = turn.controller(turn.current);
      if (action instanceof Promise)
        throw new Error("异步控制器需要使用异步对局入口");
      const result = execute(step.state, {
        kind: "action",
        seat: turn.seat,
        action,
      });
      append(step, result);
    }
    return step;
  }

  async function advanceAsync<T extends Step>(
    step: T,
    progress?: BotProgress,
  ): Promise<T> {
    for (let turn = next(step.state); turn; turn = next(step.state)) {
      if (progress && !progress.isActive()) break;
      progress?.publish(step);
      const before = progress?.waitWhilePaused?.();
      if (before) await before;
      if (progress && !progress.isActive()) break;
      const action = await turn.controller(turn.current);
      const after = progress?.waitWhilePaused?.();
      if (after) await after;
      if (progress && !progress.isActive()) break;
      const result = await recordAction(
        step.state,
        turn.seat,
        action,
        progress,
      );
      append(step, result);
    }
    return step;
  }

  function submit(state: State, action: unknown, seat: number) {
    if (state.result || !engine.seats[seat] || !engine.isLocal(state, seat))
      return;
    const current = request(state, seat);
    return current && human(current)(action);
  }

  return {
    ...engine,
    execute,
    roleVisible: (state: State, seat: number) =>
      isLocal(state, seat) || engine.rolePublic(state, seat),
    legalActions: (state: State, seat = 0) =>
      engine.seats[seat] && engine.isLocal(state, seat)
        ? engine.legalActions(state, seat)
        : [],
    resume: (state: State, progress: BotProgress) =>
      advanceAsync({ state, events: [] }, progress),
    start: (seed: number) => advance(engine.start(seed)),
    startAsync: async (seed: number, progress?: BotProgress) =>
      advanceAsync(await engine.startAsync(seed), progress),
    dispatch(state: State, action: unknown, seat = 0) {
      const result = engine.dispatch(state, submit(state, action, seat), seat);
      return result.ok ? advance(result) : result;
    },
    async dispatchAsync(
      state: State,
      action: unknown,
      seat = 0,
      progress?: BotProgress,
    ) {
      const result = await recordAction(
        state,
        seat,
        submit(state, action, seat),
        progress,
      );
      return result.ok ? advanceAsync(result, progress) : result;
    },
  };
}
