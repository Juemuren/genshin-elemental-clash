import type { SettledState as State } from "@gec/engine/control";
import type { Action } from "@gec/engine/types";
import { openMatch, type RunningMatch } from "../../game/execution/bots";
import type { MatchCommand, PileCommand } from "../../game/execution/commands";
import { decisionPaused, type Step } from "../../game/execution/session";
import { ControllerFailure } from "../../game/execution/thinking-time";
import {
  controlledSeats,
  selectPerspective,
  view,
} from "../../game/execution/view";
import { perspectives } from "../../game/perspective";
import {
  type MatchRecord,
  type Snapshot,
  snapshotVersion,
} from "../../game/record";
import type { Match } from "./store";
export type Local = {
  kind: "local";
  match: RunningMatch;
  state: State;
  record: MatchRecord;
};
export type Executing = {
  kind: "executing";
  cancel: AbortController;
  checkpoint?: Snapshot;
  match: RunningMatch;
  answerDuel?: (action: Action) => void;
  unblock?: () => void;
};
export function pauseTask(task: Executing, paused: boolean) {
  if (paused) task.cancel.abort(decisionPaused);
  else task.cancel = new AbortController();
}

export function wakeTask(task: Executing) {
  task.unblock?.();
  task.unblock = undefined;
}

export type Run =
  | { kind: "start"; match: RunningMatch; record: MatchRecord }
  | { kind: "resume"; local: Local }
  | { kind: "action"; local: Local; seat: number; action: Action };

export function restoreLocal(
  snapshot: Snapshot,
  sendChat: Parameters<typeof openMatch>[0],
) {
  const saved = structuredClone(snapshot);
  const config = saved.record.config;
  const match = openMatch(sendChat, config);

  for (const command of saved.record.commands)
    if (command.kind === "takeover") match.claimSeat(command.seat);
  const game = view(config.mode, match, saved.state);

  const local: Local = {
    kind: "local",
    match,
    state: saved.state,
    record: saved.record,
  };
  const frame = {
    statistics: match.statistics,
    game,
    events: saved.events,
    decisionId: saved.record.commands.length,
    restoredEventCount: saved.events.length,
    failure: undefined,
    error: undefined,
  };
  const resume =
    (!match.isLocal(saved.state, game.seat) ||
      game.waitingFor !== undefined ||
      game.duel) &&
    !game.result;
  return { local, frame, resume };
}
export function moveCard(
  { match, state, record }: Local,
  command: PileCommand,
): Local | undefined {
  const result = match.movePileCard(state, command);
  if (!result.ok) return;
  return {
    kind: "local",
    match,
    state: result.state,
    record: {
      ...record,
      commands: [...record.commands, structuredClone(command)],
    },
  };
}

type Presentation = Pick<
  Match,
  | "game"
  | "events"
  | "restoredEventCount"
  | "statistics"
  | "observation"
  | "perspectives"
  | "decisionId"
>;
interface Execution {
  begin: () => void;
  read: () => Pick<
    Match,
    | "game"
    | "events"
    | "restoredEventCount"
    | "statistics"
    | "observation"
    | "paused"
  >;
  isActive: () => boolean;
  publish: (frame: Presentation) => void;
  complete: (local: Local, frame: Presentation) => void;
  rollback: (
    frame: Partial<Presentation> & Pick<Match, "error" | "failure">,
  ) => void;
}
export async function executeLocal(
  input: Run,
  task: Executing,
  { begin, read, isActive, publish, complete, rollback }: Execution,
) {
  const { record: current, match } =
    input.kind === "start" ? input : input.local;
  const { mode, seed } = current.config;
  const pending: MatchCommand[] = [];
  const { game, events, restoredEventCount, statistics } = read();
  const prior = input.kind === "start" ? [] : events;
  let localSeats =
    input.kind === "start" ? [] : controlledSeats(match, input.local.state);
  function snapshot(step: Step): Snapshot {
    return {
      version: snapshotVersion,
      state: step.state,
      events: [...prior, ...step.events],
      record: {
        config: current.config,
        commands: [...current.commands, ...pending],
      },
    };
  }
  function presentation(saved: Snapshot) {
    const { state } = saved;
    const wait = state.decision?.handler;
    const localDuel =
      wait?.kind === "duel" && !wait.chosen
        ? wait.seats.find((i) => match.isLocal(state, i))
        : undefined;
    // 接管时释放原座位的模型会话或搜索线程，其它座位继续使用各自的资源。
    const controlled = controlledSeats(match, state);
    for (const seat of controlled)
      if (!localSeats.includes(seat)) match.releaseSeat(seat);
    localSeats = controlled;
    const acting = state.decision?.seat ?? state.turn;
    const watching = controlled.length === 0;
    const controls =
      input.kind === "start" && !task.checkpoint
        ? undefined
        : read().observation;
    const observation =
      watching && !state.result
        ? {
            speed: controls?.speed ?? 1,
            frozen: controls?.frozen ?? false,
            fixed: controls?.fixed,
            acting,
            bots: current.config.bots,
          }
        : undefined;
    const perspective = watching
      ? selectPerspective(
          match.seats.map((_, i) => i),
          undefined,
          controls?.fixed ?? acting,
        )
      : selectPerspective(
          controlled,
          state.result
            ? undefined
            : (localDuel ?? state.decision?.seat ?? state.turn),
          input.kind === "start" && !task.checkpoint
            ? undefined
            : read().game?.seat,
        );
    const views = perspectives(perspective, (seat) =>
      view(mode, match, state, { kind: "local", seat }),
    );
    return {
      ...views,
      observation,
      statistics: match.statistics,
      decisionId:
        saved.record.commands.length -
        (wait?.kind === "duel" && wait.chosen && views.game.decision ? 1 : 0),
      restoredEventCount: input.kind === "start" ? 0 : restoredEventCount,
      events: saved.events,
    };
  }
  function waiting() {
    if (!isActive()) return false;
    const { paused, observation } = read();
    return paused || observation?.frozen;
  }
  const progress = {
    get speed() {
      return read().observation?.speed;
    },
    get signal() {
      return task.cancel.signal;
    },
    onDuel(answer?: (action: Action) => void) {
      task.answerDuel = answer;
    },
    isActive,
    waitWhilePaused: () => {
      async function wait() {
        while (waiting()) {
          await new Promise<void>((resolve) => {
            task.unblock = resolve;
          });
        }
      }
      return waiting() ? wait() : undefined;
    },
    publish(step: Step) {
      if (!isActive()) return;
      const saved = snapshot(step);
      const update = presentation(saved);
      task.checkpoint = saved;
      publish(update);
    },
    record: (command: MatchCommand) => pending.push(structuredClone(command)),
  };
  begin();
  if (!isActive()) return;
  try {
    let step: Step;
    switch (input.kind) {
      case "action": {
        const result = await match.dispatch(
          input.local.state,
          input.action,
          input.seat,
          progress,
        );
        if (!result.ok) {
          if (isActive()) {
            rollback({ error: result.error });
          }
          return;
        }
        step = result;
        break;
      }
      case "resume":
        step = await match.resume(input.local.state, progress);
        break;
      case "start":
        step = await match.start(seed, progress);
        break;
      default:
        throw new Error("未知的对局输入", { cause: input satisfies never });
    }
    if (!isActive()) return;
    if (step.state.result) match.closeBots();
    const saved = snapshot(step);
    const update = presentation(saved);
    complete(
      { kind: "local", match, state: saved.state, record: saved.record },
      update,
    );
  } catch (cause) {
    if (!isActive()) return;
    // 整段推进回滚，不能让其中成功的单步操作进入恢复后的会话。
    match.releaseBots();
    rollback({
      statistics,
      observation: undefined,
      perspectives: undefined,
      game,
      events,
      restoredEventCount,

      error: { kind: "illegalAction" },
      failure: {
        kind: cause instanceof ControllerFailure ? "controller" : "resolution",
        cause,
      },
    });
  }
}
