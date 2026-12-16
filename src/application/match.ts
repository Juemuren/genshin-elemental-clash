import { create } from "zustand";
import type { BotController } from "../controllers";
import type { SettledState as State } from "../engine/control";
import type { Action, GameEvent, GameMessage } from "../engine/types";
import type { MatchCommand, PileCommand } from "./commands";
import {
  type MatchConfig,
  type MatchRecord,
  replay,
  type Snapshot,
  snapshotVersion,
} from "./record";
import { controllers } from "./room";
import { createMatch, type Step } from "./session";
import { view } from "./view";

type RunningMatch = ReturnType<typeof createMatch>;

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
  const bots = config.setup.座位.map(
    (_, seat) =>
      overrides?.[seat] ?? controllers[config.bots?.[seat] ?? "idleBot"],
  );
  return createMatch(config.mode, config.setup, bots);
}

interface Match {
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
  busy: boolean;
  snapshot: () => Snapshot | undefined;
  start: (
    config: Omit<MatchConfig, "seed"> & { seed?: number },
    overrides?: Readonly<Record<number, BotController>>,
  ) => Promise<void>;
  submit: (action: Action) => void;
  movePileCard: (
    zone: PileCommand["zone"],
    id: number,
    target: PileCommand["target"],
  ) => void;
  leave: () => void;
}

export const useMatch = create<Match>((set, get) => {
  let record: MatchRecord | undefined;
  let state: State | undefined;
  let running: RunningMatch | undefined;
  let checkpoint: Snapshot | undefined;
  let unblock: (() => void) | undefined;
  let playFrame: ((index: number) => Promise<void>) | undefined;

  async function run(
    current: MatchRecord,
    match: RunningMatch,
    action?: Action,
    resume?: State,
  ) {
    const { mode, seed } = current.config;
    const pending: MatchCommand[] = [];
    const { game, events } = get();
    const previous = running;
    running = match;
    const prior = action || resume ? events : [];
    checkpoint = undefined;
    const isActive = () => running === match;
    function publish(step: Step) {
      checkpoint = {
        version: snapshotVersion,
        state: step.state,
        events: [...prior, ...step.events],
        record: {
          config: current.config,
          commands: [...current.commands, ...pending],
        },
      };
      set({
        game: view(mode, match, step.state),
        restoredEventCount: action || resume ? get().restoredEventCount : 0,
        events: [...prior, ...step.events],
      });
    }
    const progress = {
      isActive,
      waitWhilePaused: () =>
        get().paused
          ? new Promise<void>((resolve) => {
              unblock = resolve;
            })
          : undefined,
      publish,
      record: (command: MatchCommand) => pending.push(structuredClone(command)),
    };
    set({ busy: true, error: undefined });
    try {
      let step: Step;
      if (action) {
        if (!state || !game) return;
        const result = await match.dispatch(state, action, game.seat, progress);
        if (!result.ok) {
          if (isActive()) set({ busy: false, error: result.error });
          return;
        }
        step = result;
      } else {
        step = resume
          ? await match.resume(resume, progress)
          : await match.start(seed, progress);
      }
      if (!isActive()) return;
      publish(step);
      if (!isActive()) return;
      checkpoint = undefined;
      state = step.state;
      record = {
        config: current.config,
        commands: [...current.commands, ...pending],
      };
      set({ busy: false });
    } catch {
      if (!isActive()) return;
      checkpoint = undefined;
      running = previous;
      set({ game, events, busy: false, error: { kind: "illegalAction" } });
    }
  }

  return {
    events: [],
    restoredEventCount: 0,
    busy: false,

    paused: false,
    pause(value) {
      if (get().playback) return;
      set({ paused: value });
      if (!value) {
        unblock?.();
        unblock = undefined;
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
      let pending = Promise.resolve();
      // 拖动时串行推进同一个迭代器，只有最后一次定位可以更新画面。
      function seek(index: number) {
        if (!Number.isInteger(index) || index < 0 || index > total)
          return Promise.resolve();
        const request = ++revision;
        const active = () => playFrame === seek && revision === request;
        pending = pending
          .then(async () => {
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
          })
          .catch(() => {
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
          });
        return pending;
      }
      playFrame = seek;
      set({ playback: { index: 0, total } });
      await seek(0);
    },
    async seek(index) {
      await playFrame?.(index);
    },
    snapshot() {
      if (get().playback) return;
      if (get().busy && get().paused) return structuredClone(checkpoint);
      if (!state || !record || get().busy) return;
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
      const match = openMatch(config);
      const game = view(config.mode, match, saved.state);

      running = match;
      state = saved.state;
      record = saved.record;
      set({
        game,
        events: saved.events,
        restoredEventCount: saved.events.length,
        error: undefined,
      });
      if (game.waitingFor !== undefined)
        void run(record, match, undefined, state);
    },
    async start(input, overrides) {
      if (get().busy || get().playback || get().paused) return;
      try {
        const config = structuredClone({
          ...input,
          seed: input.seed ?? crypto.getRandomValues(new Uint32Array(1))[0],
        });
        return run({ config, commands: [] }, openMatch(config, overrides));
      } catch {
        set({ error: { kind: "illegalAction" } });
        return;
      }
    },
    async submit(action) {
      const { sendAction } = get();
      if (sendAction) {
        if (!get().busy && get().game?.offers.length) sendAction(action);
        return;
      }
      const { game, busy } = get();
      if (
        !game ||
        !running ||
        !record ||
        busy ||
        get().playback ||
        get().paused
      )
        return;
      return run(record, running, action);
    },
    movePileCard(zone, id, target) {
      const { game, busy } = get();

      if (
        !state ||
        !running ||
        !record ||
        !game ||
        busy ||
        get().playback ||
        get().paused
      )
        return;
      const command: PileCommand = {
        kind: "moveCard",
        zone,
        id,
        target,
        seat: game.seat,
      };
      const result = running.movePileCard(state, command);
      if (!result.ok) return;
      state = result.state;
      record = {
        ...record,
        commands: [...record.commands, structuredClone(command)],
      };
      set({ game: view(game.mode, running, state), error: undefined });
    },
    leave() {
      state = undefined;
      running = undefined;
      playFrame = undefined;
      checkpoint = undefined;
      unblock?.();
      unblock = undefined;
      record = undefined;
      set({
        sendAction: undefined,
        decisionId: undefined,
        game: undefined,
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
