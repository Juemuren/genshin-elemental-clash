import {
  type BotController,
  type DecisionRequest,
  decideIdle,
  human,
} from "@gec/controllers";
import type { 模式开局 } from "@gec/dsl/types/modes";
import type { SettledState } from "@gec/engine/control";
import type { Action, GameEvent, State } from "@gec/engine/types";
import type { MatchCommand } from "./commands";
import { createExecution } from "./execution";
import {
  ControllerFailure,
  liveDecisions,
  runController,
} from "./thinking-time";
import { playerState } from "./view";

export type Step = { state: SettledState; events: GameEvent[] };
export const decisionPaused = Symbol("decisionPaused");
export interface BotProgress {
  signal?: AbortSignal;
  onDuel?: (answer?: (action: Action) => void) => void;
  record?: (command: MatchCommand) => void;
  publish: (step: Readonly<Step>) => void;
  waitWhilePaused?: () => Promise<void> | undefined;
  isActive: () => boolean;
}

export function createMatch(
  mode: string,
  setup: 模式开局,
  bots: Readonly<Record<number, BotController>> = {},
  services = liveDecisions,
) {
  const { engine, actionsAt, movePileCard, act } = createExecution(mode, setup);
  const { isLocal } = engine;
  function request(state: State, seat: number): DecisionRequest | undefined {
    const { prompt, offers } = actionsAt(state, seat);
    if (!prompt) return;
    return structuredClone({
      prompt,
      offers,
      state: playerState(mode, engine, state, { kind: "private", seat: seat }),
    });
  }

  function next(state: State) {
    const wait = state.decision?.handler;
    const bot =
      wait?.kind === "duel" && !wait.chosen
        ? wait.seats.find((i) => !engine.isLocal(state, i))
        : undefined;
    const seat = bot ?? state.decision?.seat ?? state.turn;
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
    if (result.ok && action && progress?.isActive())
      progress.record?.({ kind: "action", seat, action });
    return result;
  }

  function append<T extends Step>(
    step: T,
    result: Awaited<ReturnType<typeof engine.dispatch>>,
  ) {
    if (!result.ok) throw new ControllerFailure(result.error, "invalidAction");
    return {
      ...step,
      state: result.state,
      events: [...step.events, ...result.events],
    };
  }

  async function advance<T extends Step>(
    step: T,
    progress?: BotProgress,
  ): Promise<T> {
    for (let turn = next(step.state); turn; turn = next(step.state)) {
      if (progress && !progress.isActive()) break;
      progress?.publish(step);
      const before = progress?.waitWhilePaused?.();
      if (before) await before;
      if (progress && !progress.isActive()) break;
      // 每次恢复都使用新的信号。即使暂停和恢复发生在同一次等待中，也不能提交旧结果。
      const signal = progress?.signal;
      const thinking = runController(
        turn.controller,
        turn.current,
        signal,
        services,
      ).catch((error: unknown): typeof decisionPaused => {
        if (error === decisionPaused && signal?.reason === decisionPaused)
          return decisionPaused;
        throw error;
      });
      const wait = step.state.decision?.handler;
      const local =
        wait?.kind === "duel" && !wait.chosen
          ? wait.seats.find((i) => engine.isLocal(step.state, i))
          : undefined;
      if (local !== undefined && progress?.onDuel) {
        const answer = new Promise<Action>((resolve) => {
          progress.onDuel?.((input) => {
            const action = submit(step.state, input, local);
            if (action) resolve(action);
          });
        });
        const first = await Promise.race([
          thinking.then(() => undefined),
          answer,
        ]).finally(() => progress.onDuel?.());
        if (first && progress.isActive()) {
          step = append(
            step,
            await recordAction(step.state, local, first, progress),
          );
          if (progress.isActive()) progress.publish(step);
        }
      }
      const action = await thinking;
      if (step.state.result) break;
      const after = progress?.waitWhilePaused?.();
      if (after) await after;
      if (progress && !progress.isActive()) break;
      if (action === decisionPaused || signal?.reason === decisionPaused)
        continue;
      signal?.throwIfAborted();
      const result = await recordAction(
        step.state,
        turn.seat,
        action,
        progress,
      );
      step = append(step, result);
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
    movePileCard,
    roleVisible: (state: State, seat: number) =>
      isLocal(state, seat) || engine.rolePublic(state, seat),
    legalActions: (state: State, seat = 0) =>
      engine.seats[seat] && engine.isLocal(state, seat)
        ? engine.legalActions(state, seat)
        : [],
    resume: (state: SettledState, progress: BotProgress) =>
      advance({ state, events: [] }, progress),
    start: async (seed: number, progress?: BotProgress) =>
      advance(await engine.start(seed), progress),
    async dispatch(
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
      return result.ok ? advance(result, progress) : result;
    },
  };
}
