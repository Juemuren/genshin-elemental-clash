import { Effect } from "effect";
import { create } from "zustand";
import type { PlayerCharacter } from "../content/characters";
import {
  type Action,
  dispatch,
  playerView,
  startTraining,
} from "../content/training";
import type { GameEvent, GameMessage } from "../engine/types";

interface Match {
  game?: ReturnType<typeof playerView>;
  events: GameEvent[];
  error?: GameMessage;
  start: (character: PlayerCharacter) => void;
  submit: (action: Action) => void;
  leave: () => void;
}

export const useMatch = create<Match>((set) => {
  let state: ReturnType<typeof startTraining>["state"] | undefined;
  return {
    events: [],
    start(character) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const started = Effect.runSync(
        Effect.sync(() => startTraining(character, seed)),
      );
      state = started.state;
      set({
        game: playerView(state),
        events: started.events,
        error: undefined,
      });
    },
    submit(action) {
      const current = state;
      if (!current) return;
      const result = Effect.runSync(
        Effect.sync(() => dispatch(current, action)),
      );
      if (!result.ok) {
        set({ error: result.error });
        return;
      }
      state = result.state;
      set((previous) => ({
        game: playerView(result.state),
        events: [...previous.events, ...result.events],
        error: undefined,
      }));
    },
    leave() {
      state = undefined;
      set({ game: undefined, events: [], error: undefined });
    },
  };
});
