import type { BotController } from "@gec/controllers";
import type { SettledState as State } from "@gec/engine/control";
import type { Action, GameEvent, GameMessage } from "@gec/engine/types";
import { createStore } from "zustand/vanilla";
import type { LlmStatistics } from "../../game/ai/llm-statistics";
import { openMatch, type RunningMatch } from "../../game/execution/bots";
import type { MatchCommand, PileCommand } from "../../game/execution/commands";
import { decisionPaused, type Step } from "../../game/execution/session";
import { ControllerFailure } from "../../game/execution/thinking-time";
import {
  controlledSeats,
  selectPerspective,
  view,
} from "../../game/execution/view";
import { type Game, perspectives } from "../../game/perspective";
import {
  type MatchConfig,
  type MatchRecord,
  type Snapshot,
  snapshotVersion,
} from "../../game/record";
import type { BotType } from "../../game/room";
import { nextSeed } from "../../shared/runtime/services";
import { appendMessage, type ChatMessage } from "./chat";
import { createPlayer, type Playback } from "./replay/player";

type Local = {
  kind: "local";
  match: RunningMatch;
  state: State;
  record: MatchRecord;
};
type Executing = {
  kind: "executing";
  cancel: AbortController;
  checkpoint?: Snapshot;
  match: RunningMatch;
  answerDuel?: (action: Action) => void;
  unblock?: () => void;
};
type Session =
  | { kind: "idle" }
  | Local
  | Executing
  | {
      kind: "replay";
      close: () => void;
      seek: (index: number) => Promise<void>;
    };

type Run =
  | { kind: "start"; match: RunningMatch; record: MatchRecord }
  | { kind: "resume"; local: Local }
  | { kind: "action"; local: Local; seat: number; action: Action };

export interface Match {
  observation?: {
    fixed?: number;
    acting: number;
    speed: number;
    frozen: boolean;
    bots?: Readonly<Record<number, BotType>>;
  };
  observe: (seat?: number) => void;
  setSpeed: (speed: number) => void;
  freeze: (value: boolean) => void;
  takeover: () => void;
  statistics?: LlmStatistics;
  messages: ChatMessage[];
  sendChat?: (seat: number, text: string) => void;
  perspectives?: {
    seats: readonly number[];
    read: (seat: number) => Game | undefined;
  };
  switchSeat: (seat: number) => void;
  decisionId?: number;
  sendAction?: (action: Action) => void;
  paused: boolean;
  pause: (value: boolean) => void;
  playback?: Playback;
  watch: (saved: Snapshot) => Promise<void>;
  seek: (index: number) => Promise<void>;
  restore: (snapshot: Snapshot) => void;
  game?: ReturnType<typeof view>;
  events: GameEvent[];
  restoredEventCount: number;
  error?: GameMessage;
  failure?: { kind: "controller" | "resolution"; cause: unknown };
  busy: boolean;
  snapshot: () => Snapshot | undefined;
  start: (
    config: Omit<MatchConfig, "seed"> & { seed?: number },
    overrides?: Readonly<Record<number, BotController>>,
  ) => Promise<void>;
  submit: (action: Action) => Promise<void>;
  movePileCard: (
    zone: PileCommand["zone"],
    id: number,
    target: PileCommand["target"],
  ) => void;
  leave: () => void;
}

export function createSession() {
  function receiveChat(seat: number, text: string) {
    matchStore.setState(({ messages }) => ({
      messages: appendMessage(messages, seat, text),
    }));
  }
  function sendChat(seat: number, text: string) {
    (matchStore.getState().sendChat ?? receiveChat)(seat, text);
  }
  let remote: AbortSignal | undefined;
  function connectRoom(signal: AbortSignal) {
    matchStore.getState().leave();
    remote = signal;
    const active = () => remote === signal && !signal.aborted;
    return {
      active,
      seat: () => (active() ? matchStore.getState().game?.seat : undefined),
      receive(
        frame: Pick<
          Match,
          | "events"
          | "game"
          | "perspectives"
          | "decisionId"
          | "busy"
          | "error"
          | "sendChat"
          | "sendAction"
        >,
      ) {
        if (active()) matchStore.setState(frame);
      },
      begin() {
        if (!active() || matchStore.getState().busy) return false;
        matchStore.setState({ busy: true, error: undefined });
        return true;
      },
      chat(seat: number, text: string) {
        if (active()) receiveChat(seat, text);
      },
      clear() {
        if (remote !== signal) return;
        matchStore.getState().leave();
        if (!signal.aborted) remote = signal;
      },
    };
  }
  const matchStore = createStore<Match>((set, get) => {
    let closeBots: (() => void) | undefined;
    let session: Session = { kind: "idle" };

    async function run(input: Run) {
      const { record: current, match } =
        input.kind === "start" ? input : input.local;
      if (input.kind === "start") {
        closeBots?.();
        closeBots = match.closeBots;
      }
      const { mode, seed } = current.config;
      const pending: MatchCommand[] = [];
      const { game, events, restoredEventCount, statistics } = get();
      const previous = session;
      const task: Executing = {
        kind: "executing",
        match,
        cancel: new AbortController(),
      };
      session = task;
      const prior = input.kind === "start" ? [] : events;
      const isActive = () => session === task;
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
            : get().observation;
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
                : get().game?.seat,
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
            (wait?.kind === "duel" && wait.chosen && views.game.decision
              ? 1
              : 0),
          restoredEventCount: input.kind === "start" ? 0 : restoredEventCount,
          events: saved.events,
        };
      }
      const progress = {
        get speed() {
          return get().observation?.speed;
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
            while ((get().paused || get().observation?.frozen) && isActive()) {
              await new Promise<void>((resolve) => {
                task.unblock = resolve;
              });
            }
          }
          return (get().paused || get().observation?.frozen) && isActive()
            ? wait()
            : undefined;
        },
        publish(step: Step) {
          if (!isActive()) return;
          const saved = snapshot(step);
          const update = presentation(saved);
          task.checkpoint = saved;
          set(update);
        },
        record: (command: MatchCommand) =>
          pending.push(structuredClone(command)),
      };
      set({ busy: true, error: undefined, failure: undefined });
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
                session = previous;
                set({ busy: false, error: result.error });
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
        session = {
          kind: "local",
          match,
          state: saved.state,
          record: saved.record,
        };
        set({ ...update, busy: false });
      } catch (cause) {
        if (!isActive()) return;
        // 整段推进回滚，不能让其中成功的单步操作进入恢复后的会话。
        match.releaseBots();
        session = previous;
        set({
          statistics,
          observation: undefined,
          perspectives: undefined,
          game,
          events,
          restoredEventCount,
          busy: false,
          error: { kind: "illegalAction" },
          failure: {
            kind:
              cause instanceof ControllerFailure ? "controller" : "resolution",
            cause,
          },
        });
      }
    }

    return {
      messages: [],
      events: [],
      restoredEventCount: 0,
      busy: false,

      paused: false,
      observe(fixed) {
        const { observation, perspectives } = get();
        if (!observation) return;
        const game = perspectives?.read(fixed ?? observation.acting);
        if (game) set({ game, observation: { ...observation, fixed } });
      },
      setSpeed(speed) {
        const { observation } = get();
        if (observation && [0.5, 1, 2, 4].includes(speed))
          set({ observation: { ...observation, speed } });
      },
      freeze(frozen) {
        const { observation, paused } = get();
        if (
          !observation ||
          paused ||
          session.kind !== "executing" ||
          observation.frozen === frozen
        )
          return;
        if (frozen) session.cancel.abort(decisionPaused);
        else session.cancel = new AbortController();
        set({ observation: { ...observation, frozen } });
        if (!frozen) session.unblock?.();
      },
      takeover() {
        const { game, observation, paused } = get();
        if (
          paused ||
          !game ||
          !observation?.frozen ||
          session.kind !== "executing" ||
          !session.checkpoint
        )
          return;
        const { checkpoint, match } = session;
        const { state, record } = checkpoint;
        const seat = game.seat;
        if (state.fighters[seat]?.dead) return;
        match.takeover(state, seat);
        match.releaseSeat(seat);
        session.cancel.abort(decisionPaused);
        session.unblock?.();
        const local: Local = {
          kind: "local",
          match,
          state,
          record: {
            ...record,
            commands: [...record.commands, { kind: "takeover", seat }],
          },
        };
        session = local;
        set({
          observation: undefined,
          perspectives: undefined,
          game: view(record.config.mode, match, state),
        });
        void run({ kind: "resume", local });
      },
      pause(value) {
        if (get().playback || get().paused === value) return;
        if (session.kind === "executing") {
          if (value) session.cancel.abort(decisionPaused);
          else session.cancel = new AbortController();
        }
        set({ paused: value });
        if (!value && session.kind === "executing") {
          session.unblock?.();
          session.unblock = undefined;
        }
      },
      async watch(saved) {
        if (get().busy) return;
        const player = createPlayer(saved, set);
        const { total, seek } = player;
        get().leave();
        session = player;
        set({
          playback: { index: 0, total },
          failure: undefined,
          paused: false,
          statistics: undefined,
        });
        await seek(0);
      },
      async seek(index) {
        if (session.kind === "replay") await session.seek(index);
      },
      snapshot() {
        if (session.kind === "executing" && get().paused)
          return structuredClone(session.checkpoint);
        if (session.kind !== "local") return;
        const { state, record } = session;
        return structuredClone({
          version: snapshotVersion,
          state,
          record,
          events: get().events,
        });
      },
      // 只接收应用内部生成的稳定快照。外部文件需要先经过导入校验。
      restore(snapshot) {
        if (get().busy || get().playback || get().paused) return;
        if (snapshot.version !== snapshotVersion)
          throw new Error("不支持的快照版本");
        remote = undefined;
        const saved = structuredClone(snapshot);
        const config = saved.record.config;
        closeBots?.();
        const match = openMatch(sendChat, config);
        closeBots = match.closeBots;
        for (const command of saved.record.commands)
          if (command.kind === "takeover") match.claimSeat(command.seat);
        const game = view(config.mode, match, saved.state);

        const local: Local = {
          kind: "local",
          match,
          state: saved.state,
          record: saved.record,
        };
        session = local;
        set({
          statistics: match.statistics,
          game,
          events: saved.events,
          decisionId: saved.record.commands.length,
          restoredEventCount: saved.events.length,
          failure: undefined,
          error: undefined,
        });
        if (
          session === local &&
          (!match.isLocal(saved.state, game.seat) ||
            game.waitingFor !== undefined ||
            game.duel) &&
          !game.result
        )
          void run({ kind: "resume", local });
      },
      async start(input, overrides) {
        if (get().busy || get().playback || get().paused) return;
        try {
          remote = undefined;
          const config = structuredClone({
            ...input,
            seed: input.seed ?? nextSeed(),
          });
          return run({
            kind: "start",
            record: { config, commands: [] },
            match: openMatch(sendChat, config, overrides),
          });
        } catch {
          set({ error: { kind: "illegalAction" } });
          return;
        }
      },
      switchSeat(seat) {
        const { perspectives, game } = get();
        if (seat === game?.seat) return;
        const next = perspectives?.read(seat);
        if (next) set({ game: next });
      },
      async submit(action) {
        const { sendAction } = get();
        if (sendAction) {
          if (!get().busy && get().game?.offers.length) sendAction(action);
          return;
        }
        if (
          session.kind === "executing" &&
          !get().paused &&
          session.answerDuel
        ) {
          session.answerDuel(action);
          return;
        }
        const { game, busy } = get();
        if (!game || session.kind !== "local" || busy || get().paused) return;
        return run({ kind: "action", local: session, seat: game.seat, action });
      },
      movePileCard(zone, id, target) {
        const { game, busy } = get();

        if (session.kind !== "local" || !game || busy || get().paused) return;
        const { match, state, record } = session;
        const command: PileCommand = {
          kind: "moveCard",
          zone,
          id,
          target,
          seat: game.seat,
        };
        const result = match.movePileCard(state, command);
        if (!result.ok) return;
        session = {
          kind: "local",
          match,
          state: result.state,
          record: {
            ...record,
            commands: [...record.commands, structuredClone(command)],
          },
        };
        set({
          game: view(game.mode, match, result.state),
          error: undefined,
          failure: undefined,
        });
      },
      leave() {
        remote = undefined;
        const previous = session;
        session = { kind: "idle" };
        closeBots?.();
        closeBots = undefined;
        if (previous.kind === "replay") previous.close();
        if (previous.kind === "executing") {
          previous.cancel.abort();
          previous.unblock?.();
        }
        set({
          failure: undefined,
          perspectives: undefined,
          sendAction: undefined,
          messages: [],
          sendChat: undefined,
          decisionId: undefined,
          game: undefined,
          observation: undefined,
          statistics: undefined,
          events: [],
          restoredEventCount: 0,
          error: undefined,
          busy: false,
          paused: false,
          playback: undefined,
        });
      },
    };
  });

  function onCheckpoint(publish: (snapshot: Snapshot) => void) {
    return matchStore.subscribe((current, previous) => {
      if (
        !current.game ||
        current.busy ||
        current.paused ||
        current.playback ||
        current.error
      )
        return;
      if (!previous.busy && previous.game === current.game) return;
      const snapshot = current.snapshot();
      if (!snapshot) return;
      publish(snapshot);
    });
  }

  return { matchStore, connectRoom, onCheckpoint, receiveChat };
}
export const { matchStore, connectRoom, onCheckpoint, receiveChat } =
  createSession();
export function sessionActions() {
  const { watch, restore, snapshot, start, leave } = matchStore.getState();
  return {
    watch,
    restore,
    snapshot,
    start,
    leave,
    interruptedSnapshot() {
      const state = matchStore.getState();
      if (state.game && !state.game.result && !state.playback && !state.error)
        return state.snapshot();
    },
  };
}
