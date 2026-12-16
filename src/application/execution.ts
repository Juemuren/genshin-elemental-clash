import type { 模式开局 } from "../../data/types/modes";
import { createModeMatch } from "../content/mode-match";
import type { Action, State } from "../engine/types";
import { type MatchCommand, moveCard } from "./commands";

// 单步执行只结算当前指令，不请求下一位控制器。
export function createExecution(mode: string, setup: 模式开局) {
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

  function finish(
    state: State,
    seat: number,
    action: Action | undefined,
    result: ReturnType<typeof engine.dispatch>,
  ) {
    if (!result.ok || action?.kind !== "discard" || isLocal(state, seat))
      return result;
    const first = result.events[0];
    if (first?.message.kind === "discarded") {
      first.message = { ...first.message, kind: "autoDiscard" };
    }

    return result;
  }

  function execute(state: State, command: MatchCommand) {
    const { seat } = command;
    if (command.kind === "moveCard") {
      const updated =
        engine.interaction?.允许管理牌堆 &&
        engine.seats[seat] &&
        isLocal(state, seat) &&
        (state.decision?.seat ?? state.turn) === seat &&
        moveCard(state, command);
      return updated
        ? { ok: true as const, state: updated, events: [] }
        : {
            ok: false as const,
            state,
            events: [],
            error: { kind: "illegalAction" as const },
          };
    }
    return finish(
      state,
      seat,
      command.action,
      engine.dispatch(state, command.action, seat),
    );
  }

  async function act(state: State, seat: number, action: Action | undefined) {
    return finish(
      state,
      seat,
      action,
      await engine.dispatchAsync(state, action, seat),
    );
  }
  return { engine, actionsAt, execute, act };
}
