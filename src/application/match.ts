import { create } from "zustand";
import type { 模式开局 } from "../../data/types/modes";
import { type BotController, idle } from "../controllers";
import type { Action, GameEvent, GameMessage, State } from "../engine/types";
import { createMatch, type Step } from "./session";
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

  async function run(mode: string, match: RunningMatch, action?: Action) {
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
    const progress = { isActive, publish };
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
        step = await match.startAsync(
          crypto.getRandomValues(new Uint32Array(1))[0],
          progress,
        );
      }
      if (!isActive()) return;
      publish(step);
      if (!isActive()) return;
      state = step.state;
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
    async start(mode, setup, bots) {
      if (get().busy) return;
      try {
        const controllers = setup.座位.map((_, seat) => bots?.[seat] ?? idle);
        return run(mode, createMatch(mode, setup, controllers));
      } catch {
        set({ error: { kind: "illegalAction" } });
        return;
      }
    },
    async submit(action) {
      const { game, busy } = get();
      if (!game || !running || busy) return;
      return run(game.mode, running, action);
    },
    leave() {
      state = undefined;
      running = undefined;
      set({ game: undefined, events: [], error: undefined, busy: false });
    },
  };
});
