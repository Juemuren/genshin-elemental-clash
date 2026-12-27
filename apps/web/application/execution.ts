import { createModeMatch } from "@gec/content/mode-match";
import type { DecisionRequest } from "@gec/controllers";
import type { 模式开局 } from "@gec/dsl/types/modes";
import type { SettledState } from "@gec/engine/control";
import type { Action, State } from "@gec/engine/types";
import { fighterAt } from "@gec/engine/types";
import { moveCard, type PileCommand } from "./commands";
import { playerState } from "./view";

// 单步执行只结算当前指令，不请求下一位控制器。
export function createExecution(
  mode: string,
  setup: 模式开局,
  options?: Parameters<typeof createModeMatch>[2],
) {
  const { actionsAt, ...rules } = createModeMatch(mode, setup, options);
  const localSeat = rules.seats.findIndex(({ local }) => local);
  function isLocal(state: State, seat: number) {
    if (rules.seats[seat]?.local) return true;
    if (
      !rules.seats[seat] ||
      rules.seats.some(
        ({ local }, i) => local && !fighterAt(state.fighters, i).dead,
      )
    )
      return false;
    // 最后一名本地角色阵亡后按座次接管存活的同阵营角色。
    const teams = rules.teamsFor(state);
    return (
      teams.findIndex(
        (team, i) =>
          team === teams[localSeat] && !fighterAt(state.fighters, i).dead,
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
      state: playerState(mode, engine, state, { kind: "private", seat }),
    });
  }

  async function act(state: State, seat: number, action: Action | undefined) {
    const result = await engine.dispatch(state, action, seat);
    if (!result.ok || action?.kind !== "discard" || isLocal(state, seat))
      return result;
    const first = result.events[0];
    if (first?.message.kind === "discarded") {
      first.message = { ...first.message, kind: "autoDiscard" };
    }

    return result;
  }

  function movePileCard(state: SettledState, command: PileCommand) {
    const { seat } = command;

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
  return { engine, request, movePileCard, act };
}
