import type { 模式开局 } from "../../data/types/modes";
import { createModeMatch } from "../content/mode-match";
import {
  type BotController,
  type DecisionRequest,
  decideIdle,
  human,
} from "../controllers";
import type { GameEvent, State } from "../engine/types";
import { playerState } from "./view";

export type Step = { state: State; events: GameEvent[] };
export interface BotProgress {
  publish: (step: Readonly<Step>) => void;
  isActive: () => boolean;
}

export function createMatch(
  mode: string,
  setup: 模式开局,
  bots: Readonly<Record<number, BotController>> = {},
) {
  const { actionsAt, ...rules } = createModeMatch(mode, setup);
  const localSeat = rules.seats.findIndex(({ local }) => local);
  function isLocal(state: State, seat: number) {
    if (rules.seats[seat]?.local) return true;
    if (
      !rules.seats[seat] ||
      rules.seats.some(({ local }, i) => local && !state.fighters[i].dead)
    )
      return false;
    // 最后一名本地角色阵亡后按座次接管存活的同阵营角色。
    const teams = rules.teamsFor(state);
    return (
      teams.findIndex(
        (team, i) => team === teams[localSeat] && !state.fighters[i].dead,
      ) === seat
    );
  }
  const engine = { ...rules, isLocal };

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

  function append(
    step: Step,
    result: ReturnType<typeof engine.dispatch>,
    seat: number,
  ) {
    if (!result.ok) throw new Error("控制器返回非法操作");
    const first = result.events[0];
    if (first?.message.kind === "discarded") {
      first.message = {
        kind: "autoDiscard",
        count: first.message.count,
        character: engine.displayNameAt(step.state, seat),
      };
    }
    step.state = result.state;
    step.events.push(...result.events);
  }

  function advance<T extends Step>(step: T): T {
    for (let turn = next(step.state); turn; turn = next(step.state)) {
      const action = turn.controller(turn.current);
      if (action instanceof Promise)
        throw new Error("异步控制器需要使用异步对局入口");
      const result = engine.dispatch(step.state, action, turn.seat);
      append(step, result, turn.seat);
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
      const action = await turn.controller(turn.current);
      if (progress && !progress.isActive()) break;
      const result = await engine.dispatchAsync(step.state, action, turn.seat);
      append(step, result, turn.seat);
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
    roleVisible: (state: State, seat: number) =>
      isLocal(state, seat) || rules.rolePublic(state, seat),
    legalActions: (state: State, seat = 0) =>
      engine.seats[seat] && engine.isLocal(state, seat)
        ? engine.legalActions(state, seat)
        : [],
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
      const result = await engine.dispatchAsync(
        state,
        submit(state, action, seat),
        seat,
      );
      return result.ok ? advanceAsync(result, progress) : result;
    },
  };
}
