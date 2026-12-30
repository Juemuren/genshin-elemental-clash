import { createModeMatch } from "@gec/content/mode-match";
import { decisionRequest, projectSeat } from "@gec/content/mode-view";
import type { DecisionRequest } from "@gec/controllers";
import type { 模式开局 } from "@gec/dsl/types/modes";
import type { SettledState } from "@gec/engine/control";
import type { Action, State } from "@gec/engine/types";
import { fighterAt } from "@gec/engine/types";
import { moveCard, type PileCommand } from "./commands";

// 单步执行只结算当前指令，不请求下一位控制器。
export function createExecution(
  mode: string,
  setup: 模式开局,
  options?: Parameters<typeof createModeMatch>[2],
) {
  const match = createModeMatch(mode, setup, options);
  const { actionsAt: _actionsAt, ...rules } = match;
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
    const localSeat = rules.seats.findIndex((s) => s.local);
    if (localSeat < 0) return false;
    const teams = rules.teamsFor(state);
    return (
      teams.findIndex(
        (team, i) =>
          team === teams[localSeat] && !fighterAt(state.fighters, i).dead,
      ) === seat
    );
  }
  function takeover(state: State, seat: number) {
    if (
      state.result ||
      !rules.seats[seat] ||
      fighterAt(state.fighters, seat).dead
    )
      throw new Error("无法接管座位");
    rules.claimSeat(seat);
  }
  const engine = {
    ...rules,
    isLocal,
    takeover,
  };
  // 只在本次出牌引发的询问链内保留起点。请求发出前才按响应者投影。
  type PublicPlay = Omit<NonNullable<DecisionRequest["publicPlay"]>, "before">;
  const plays = new WeakMap<State, { before: State; play: PublicPlay }>();

  function request(state: State, seat: number): DecisionRequest | undefined {
    return decisionRequest(mode, match, state, seat);
  }

  function botRequest(state: State, seat: number) {
    const input = request(state, seat);
    const origin = plays.get(state);
    if (
      input?.prompt.kind === "answer" &&
      origin &&
      origin.before.turn !== seat
    ) {
      input.publicPlay = structuredClone({
        before: projectSeat(mode, match, origin.before, seat),
        ...origin.play,
      });
    }
    return input;
  }

  async function act(state: State, seat: number, action: Action | undefined) {
    const result = await engine.dispatch(state, action, seat);
    if (
      result.ok &&
      result.state.decision &&
      result.state.turnNumber === state.turnNumber &&
      result.state.turn === state.turn &&
      result.state.round === state.round
    ) {
      if (
        !state.decision &&
        (action?.kind === "play" || (action?.kind === "skill" && action.当作))
      ) {
        for (const { message } of result.events) {
          if (message.kind !== "played" && message.kind !== "convertedUse")
            continue;
          if (message.character.seat !== seat) continue;
          const targets = message.characters.map((c) => c.seat);
          const play: PublicPlay = { card: message.face.id, targets };
          if (message.kind === "convertedUse") {
            if (
              action.kind !== "skill" ||
              message.skill !== action.skill ||
              message.face.kind !== action.当作
            )
              continue;
            const materials = message.materials.map((card) => card.id);
            if (
              materials.length !== action.cards.length ||
              materials.some((id, i) => id !== action.cards[i])
            )
              continue;
            play.conversion = {
              skill: message.skill,
              as: message.face.kind,
              materials,
            };
          } else if (action.kind !== "play" || action.card !== message.face.id)
            continue;
          plays.set(result.state, { before: state, play });
          break;
        }
      } else if (action?.kind === "answer") {
        const origin = plays.get(state);
        if (origin) plays.set(result.state, origin);
      }
    }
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
  const visible = (state: State, seat: number) =>
    structuredClone(projectSeat(mode, match, state, seat));
  return { engine, request, botRequest, movePileCard, act, visible };
}
