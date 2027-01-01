import type { BotController } from "@gec/controllers";
import type { Action, GameEvent, GameMessage } from "@gec/engine/types";
import { createStore } from "zustand/vanilla";
import type { LlmStatistics } from "../../game/ai/llm-statistics";
import { openMatch } from "../../game/execution/bots";
import type { PileCommand } from "../../game/execution/commands";
import { view } from "../../game/execution/view";
import type { Game } from "../../game/perspective";
import {
  type MatchConfig,
  type Snapshot,
  snapshotVersion,
} from "../../game/record";
import type { BotType } from "../../game/room";
import { nextSeed } from "../../shared/runtime/services";
import { appendMessage, type ChatMessage } from "./chat";
import { checkpoint } from "./checkpoint";
import {
  type Executing,
  executeLocal,
  type Local,
  moveCard,
  pauseTask,
  type Run,
  restoreLocal,
  wakeTask,
} from "./local";
import { roomReceiver } from "./multiplayer/receiver";
import { createPlayer, type Playback } from "./replay/player";

type Session =
  | { kind: "idle" }
  | Local
  | Executing
  | { kind: "remote" }
  | ReturnType<typeof createPlayer>;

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
  let session: Session = { kind: "idle" };
  let closeBots: (() => void) | undefined;
  function reset(next: Session) {
    const previous = session;
    session = next;
    closeBots?.();
    closeBots = undefined;
    if (previous.kind === "replay") previous.close();
    if (previous.kind === "executing") {
      previous.cancel.abort();
      previous.unblock?.();
    }
    matchStore.setState({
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
  }
  function connectRoom(signal: AbortSignal) {
    const source = { kind: "remote" as const };
    reset(source);
    return roomReceiver(signal, {
      current: () => session === source,
      read: matchStore.getState,
      publish: matchStore.setState,
      chat: receiveChat,
      clear: () => reset(signal.aborted ? { kind: "idle" } : source),
    });
  }
  const matchStore = createStore<Match>((set, get) => {
    function run(input: Run) {
      const match = input.kind === "start" ? input.match : input.local.match;
      if (input.kind === "start") {
        closeBots?.();
        closeBots = match.closeBots;
      }
      const previous = session;
      const task: Executing = {
        kind: "executing",
        match,
        cancel: new AbortController(),
      };
      session = task;
      const isActive = () => session === task;
      return executeLocal(input, task, {
        read: get,
        isActive,
        begin: () => set({ busy: true, error: undefined, failure: undefined }),
        publish(frame) {
          if (isActive()) set(frame);
        },
        complete(local, frame) {
          if (!isActive()) return;
          session = local;
          set({ ...frame, busy: false });
        },
        rollback(frame) {
          if (!isActive()) return;
          session = previous;
          set({ ...frame, busy: false });
        },
      });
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
        const task = session;
        pauseTask(task, frozen);
        set({ observation: { ...observation, frozen } });
        if (!frozen && session === task) wakeTask(task);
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
        const task = session;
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
        pauseTask(task, true);
        wakeTask(task);
        set({
          observation: undefined,
          perspectives: undefined,
          game: view(record.config.mode, match, state),
        });
        if (session === local) void run({ kind: "resume", local });
      },
      pause(value) {
        if (get().playback || get().paused === value) return;
        const task = session.kind === "executing" ? session : undefined;
        if (task) pauseTask(task, value);
        set({ paused: value });
        if (!value && task && session === task) wakeTask(task);
      },
      async watch(saved) {
        if (get().busy) return;
        const player = createPlayer(saved, (frame) => {
          if (session === player) set(frame);
        });
        reset(player);
        if (session === player) await player.start();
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
        if (session.kind === "remote") reset({ kind: "idle" });
        closeBots?.();
        const { local, frame, resume } = restoreLocal(snapshot, sendChat);
        closeBots = local.match.closeBots;
        session = local;
        set(frame);
        if (session === local && resume) void run({ kind: "resume", local });
      },
      async start(input, overrides) {
        if (get().busy || get().playback || get().paused) return;
        try {
          if (session.kind === "remote") reset({ kind: "idle" });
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
        const next = moveCard(session, {
          kind: "moveCard",
          zone,
          id,
          target,
          seat: game.seat,
        });
        if (!next) return;
        session = next;
        set({
          game: view(game.mode, next.match, next.state),
          error: undefined,
          failure: undefined,
        });
      },
      leave() {
        reset({ kind: "idle" });
      },
    };
  });

  function onCheckpoint(publish: (snapshot: Snapshot) => void) {
    return matchStore.subscribe((current, previous) => {
      const snapshot = checkpoint(current, previous);
      if (snapshot) publish(snapshot);
    });
  }

  return { matchStore, connectRoom, onCheckpoint, sendChat };
}
export const { matchStore, connectRoom, onCheckpoint, sendChat } =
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
