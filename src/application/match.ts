import { create } from "zustand";
import type { BotController } from "../controllers";
import type { Action, GameEvent, GameMessage, State } from "../engine/types";
import type { MatchCommand, PileCommand } from "./commands";
import type { MatchConfig, MatchRecord, Snapshot } from "./record";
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
  restore: (snapshot: Snapshot) => void;
  game?: ReturnType<typeof view>;
  events: GameEvent[];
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

  async function run(
    current: MatchRecord,
    match: RunningMatch,
    action?: Action,
  ) {
    const { mode, seed } = current.config;
    const pending: MatchCommand[] = [];
    const { game, events } = get();
    const previous = running;
    running = match;
    const prior = action ? events : [];
    const isActive = () => running === match;
    function publish(step: Step) {
      set({
        game: view(mode, match, step.state),
        events: [...prior, ...step.events],
      });
    }
    const progress = {
      isActive,
      publish,
      record: (command: MatchCommand) => pending.push(structuredClone(command)),
    };
    set({ busy: true, error: undefined });
    try {
      let step: Step;
      if (action) {
        if (!state || !game) return;
        const result = await match.dispatchAsync(
          state,
          action,
          game.seat,
          progress,
        );
        if (!result.ok) {
          if (isActive()) set({ busy: false, error: result.error });
          return;
        }
        step = result;
      } else {
        step = await match.startAsync(seed, progress);
      }
      if (!isActive()) return;
      publish(step);
      if (!isActive()) return;
      state = step.state;
      record = {
        config: current.config,
        commands: [...current.commands, ...pending],
      };
      set({ busy: false });
    } catch {
      if (!isActive()) return;
      running = previous;
      set({ game, events, busy: false, error: { kind: "illegalAction" } });
    }
  }

  return {
    events: [],
    busy: false,

    snapshot() {
      if (!state || !record || get().busy) return;
      return structuredClone({
        version: 1 as const,
        state,
        record,
        events: get().events,
      });
    },
    // 只接收应用内部生成的稳定快照。外部文件需要先经过导入校验。
    restore(snapshot) {
      if (get().busy) return;
      if (snapshot.version !== 1) throw new Error("不支持的快照版本");
      const saved = structuredClone(snapshot);
      const config = saved.record.config;
      const match = openMatch(config);
      const game = view(config.mode, match, saved.state);
      if (game.waitingFor !== undefined)
        throw new Error("快照仍在等待人机操作");
      running = match;
      state = saved.state;
      record = saved.record;
      set({ game, events: saved.events, error: undefined });
    },
    async start(input, overrides) {
      if (get().busy) return;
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
      const { game, busy } = get();
      if (!game || !running || !record || busy) return;
      return run(record, running, action);
    },
    movePileCard(zone, id, target) {
      const { game, busy } = get();

      if (!state || !running || !record || !game || busy) return;
      const command: PileCommand = {
        kind: "moveCard",
        zone,
        id,
        target,
        seat: game.seat,
      };
      const result = running.execute(state, command);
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
      record = undefined;
      set({ game: undefined, events: [], error: undefined, busy: false });
    },
  };
});
