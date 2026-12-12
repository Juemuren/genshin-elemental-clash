import { create } from "zustand";
import type { 模式开局 } from "../../data/types/modes";
import type { BotController } from "../controllers";
import type { Action, GameEvent, GameMessage, State } from "../engine/types";
import { createMatch } from "./session";
import { view } from "./view";

type RunningMatch = ReturnType<typeof createMatch>;

interface Match {
  game?: ReturnType<typeof view>;
  events: GameEvent[];
  error?: GameMessage;
  busy: boolean;
  start: (
    mode: string,
    setup: 模式开局,
    bots?: Readonly<Record<number, BotController>>,
  ) => void;
  submit: (action: Action) => void;
  leave: () => void;
}

export const useMatch = create<Match>((set, get) => {
  let state: State | undefined;
  let running: RunningMatch | undefined;
  let generation = 0;
  return {
    events: [],
    busy: false,
    async start(mode, setup, bots) {
      if (get().busy) return;
      const revision = ++generation;
      set({ busy: true, error: undefined });
      try {
        const match = createMatch(mode, setup, bots);
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        const started = await match.startAsync(seed);
        if (revision !== generation) return;
        state = started.state;
        running = match;
        set({
          game: view(mode, match, state),
          events: started.events,
        });
      } catch {
        if (revision === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (revision === generation) set({ busy: false });
      }
    },
    async submit(action) {
      const game = get().game;
      const match = running;
      if (!state || !game || !match || get().busy) return;
      const revision = generation;
      set({ busy: true });
      try {
        const result = await match.dispatchAsync(state, action, game.seat);
        if (revision !== generation) return;
        if (!result.ok) {
          set({ error: result.error });
          return;
        }
        state = result.state;
        set((previous) => ({
          game: view(game.mode, match, result.state),
          events: [...previous.events, ...result.events],
          error: undefined,
        }));
      } catch {
        if (revision === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (revision === generation) set({ busy: false });
      }
    },
    leave() {
      generation++;
      state = undefined;
      running = undefined;
      set({ game: undefined, events: [], error: undefined, busy: false });
    },
  };
});
