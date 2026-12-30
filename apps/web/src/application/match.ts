import { createBasicBot } from "@gec/ai";
import { sampleMatch } from "@gec/content/mode-simulation";
import type { BotController } from "@gec/controllers";
import type { SettledState as State } from "@gec/engine/control";
import type { Action, GameEvent, GameMessage } from "@gec/engine/types";
import { create } from "zustand";
import { nextSeed } from "../infrastructure/services";
import { serialTasks } from "../infrastructure/tasks";
import { llmRuntime } from "./ai/llm-runtime";
import type { LlmStatistics } from "./ai/llm-statistics";
import { planningStatistics } from "./ai/planning-statistics";
import {
  searchController,
  searchSettings,
  supportsSearch,
} from "./ai/search-runtime";
import type { MatchCommand, PileCommand } from "./commands";
import {
  type MatchConfig,
  type MatchRecord,
  replay,
  type Snapshot,
  snapshotVersion,
} from "./record";
import { controllers } from "./room";
import { createMatch, decisionPaused, type Step } from "./session";
import { ControllerFailure, withThinkingTime } from "./thinking-time";
import {
  controlledSeats,
  type Perspective,
  selectPerspective,
  view,
} from "./view";

type RunningMatch = ReturnType<typeof openMatch>;

function openMatch(
  config: MatchConfig,
  overrides?: Readonly<Record<number, BotController>>,
) {
  if (
    !Number.isInteger(config.seed) ||
    config.seed < 0 ||
    config.seed > 0xffffffff
  )
    throw new Error("随机种子无效");
  const statistics: LlmStatistics = { seats: [], rows: [] };
  const resources = new Map<number, () => void>();
  const disposers: (() => void)[] = [];
  const bots = config.setup.座位.map((_, seat) => {
    const type = config.bots?.[seat] ?? "idleBot";
    const override = overrides?.[seat];
    if (type === "basicBot" || type === "mctsBot") {
      if (override) return override;
      const stats = import.meta.env.DEV ? planningStatistics() : undefined;
      const settings = searchSettings.getState();
      const search =
        type === "mctsBot" && settings.enabled && supportsSearch(config.mode)
          ? searchController(settings.profile, stats?.observe)
          : undefined;
      if (search) resources.set(seat, search.close);
      const bot = search?.decide ?? createBasicBot(sampleMatch, stats?.observe);
      if (stats)
        disposers.push(() =>
          console.info(
            "[人机推演]",
            seat,
            search ? "MCTS" : "基础",
            stats.summary(),
          ),
        );
      return withThinkingTime(stats?.measure(bot) ?? bot, 1000, 1500);
    }
    const controller = override ?? controllers[type];
    if (controller !== llmRuntime.decide) return controller;
    statistics.seats.push(seat);
    const tracked = llmRuntime.controllerFor(statistics.rows, (sender, text) =>
      (useMatch.getState().sendChat ?? receiveChat)(sender, text),
    );
    resources.set(seat, tracked.close);
    return tracked;
  });
  function releaseBots() {
    for (const close of resources.values()) close();
  }
  return {
    releaseBots,
    releaseSeat(seat: number) {
      resources.get(seat)?.();
    },
    closeBots() {
      releaseBots();
      resources.clear();
      for (const close of disposers) close();
      disposers.length = 0;
    },
    ...createMatch(config.mode, config.setup, bots),
    statistics: statistics.seats.length ? statistics : undefined,
  };
}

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

type Game = ReturnType<typeof view>;

export function perspectives(
  perspective: Perspective,
  read: (seat: number) => Game,
) {
  const game = read(perspective.viewingSeat);
  if (
    game.result ||
    perspective.kind === "acting" ||
    perspective.controlledSeats.length < 2
  )
    return { game, perspectives: undefined };
  const seats = perspective.controlledSeats;
  return {
    game,
    perspectives: {
      seats,
      read: (seat: number) => (seats.includes(seat) ? read(seat) : undefined),
    },
  };
}

export function receiveChat(seat: number, text: string) {
  const expires = Date.now() + 5000;
  useMatch.setState(({ messages }) => ({
    messages: [
      ...messages.slice(-99),
      { id: (messages.at(-1)?.id ?? 0) + 1, seat, text, expires },
    ],
  }));
}

interface Match {
  statistics?: LlmStatistics;
  messages: { id: number; seat: number; text: string; expires: number }[];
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
  playback?: { index: number; total: number; failedAt?: number };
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

export const useMatch = create<Match>((set, get) => {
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
      // 接管时释放原座位的模型会话或搜索线程，其他座位继续使用各自的资源。
      const controlled = controlledSeats(match, state);
      for (const seat of controlled)
        if (!localSeats.includes(seat)) match.releaseSeat(seat);
      localSeats = controlled;
      const perspective = selectPerspective(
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
        statistics: match.statistics,
        decisionId:
          saved.record.commands.length -
          (wait?.kind === "duel" && wait.chosen && views.game.decision ? 1 : 0),
        restoredEventCount: input.kind === "start" ? 0 : restoredEventCount,
        events: saved.events,
      };
    }
    const progress = {
      get signal() {
        return task.cancel.signal;
      },
      onDuel(answer?: (action: Action) => void) {
        task.answerDuel = answer;
      },
      isActive,
      waitWhilePaused: () => {
        async function wait() {
          while (get().paused && isActive()) {
            await new Promise<void>((resolve) => {
              task.unblock = resolve;
            });
          }
        }
        return get().paused && isActive() ? wait() : undefined;
      },
      publish(step: Step) {
        if (!isActive()) return;
        const saved = snapshot(step);
        const update = presentation(saved);
        task.checkpoint = saved;
        set(update);
      },
      record: (command: MatchCommand) => pending.push(structuredClone(command)),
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
      const { record } = saved;
      const { mode, setup } = record.config;
      const total = record.commands.length;
      const match = createMatch(mode, setup);
      let frames = replay(record);
      let cursor = -1;
      let events: GameEvent[] = [];
      let revision = 0;
      const tasks = serialTasks();
      // 拖动时串行推进同一个迭代器，只有最后一次定位可以更新画面。
      function seek(index: number) {
        if (!Number.isInteger(index) || index < 0 || index > total)
          return Promise.resolve();
        const request = ++revision;
        const active = () =>
          session.kind === "replay" &&
          session.seek === seek &&
          revision === request;
        return tasks.submit(
          async () => {
            if (!active()) return;
            if (index <= cursor) {
              frames = replay(record);
              cursor = -1;
              events = [];
            }
            while (cursor < index) {
              const frame = await frames.next();
              if (frame.done) throw new Error("回放指令不完整");
              cursor++;
              events.push(...frame.value.events);
              if (!active()) return;
              if (cursor === index) {
                const game = view(mode, match, frame.value.state);
                set({
                  game: { ...game, offers: [], editablePiles: undefined },
                  events: [...events],
                  restoredEventCount: 0,
                  playback: { index, total },
                  error: undefined,
                });
              }
            }
          },
          () => {
            // 抛出异常的生成器已关闭，下次定位需要从开局重新执行。
            const failedAt = cursor + 1;
            frames = replay(record);
            cursor = -1;
            events = [];
            if (active())
              set({
                playback: {
                  index: get().playback?.index ?? 0,
                  total,
                  failedAt,
                },
              });
          },
        );
      }
      if (session.kind === "replay") session.close();
      closeBots?.();
      closeBots = undefined;
      session = { kind: "replay", seek, close: tasks.close };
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
      const saved = structuredClone(snapshot);
      const config = saved.record.config;
      closeBots?.();
      const match = openMatch(config);
      closeBots = match.closeBots;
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
      if (session === local && (game.waitingFor !== undefined || game.duel))
        void run({ kind: "resume", local });
    },
    async start(input, overrides) {
      if (get().busy || get().playback || get().paused) return;
      try {
        const config = structuredClone({
          ...input,
          seed: input.seed ?? nextSeed(),
        });
        return run({
          kind: "start",
          record: { config, commands: [] },
          match: openMatch(config, overrides),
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
      if (session.kind === "executing" && !get().paused && session.answerDuel) {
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
      closeBots?.();
      closeBots = undefined;
      const previous = session;
      session = { kind: "idle" };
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
