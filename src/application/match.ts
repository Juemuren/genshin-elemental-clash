import { Effect } from "effect";
import { create } from "zustand";
import type { PlayerCharacter } from "../content/characters";
import {
  type Action,
  dispatchAsync,
  playerView,
  startTrainingAsync,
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
  let state:
    | Awaited<ReturnType<typeof startTrainingAsync>>["state"]
    | undefined;
  let generation = 0;
  let busy = false;
  return {
    events: [],
    async start(character) {
      const match = ++generation;
      state = undefined;
      busy = true;
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      try {
        const started = await Effect.runPromise(
          Effect.promise(() => startTrainingAsync(character, seed)),
        );
        if (match !== generation) return;
        state = started.state;
        set({
          game: playerView(state),
          events: started.events,
          error: undefined,
        });
      } catch {
        if (match === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (match === generation) busy = false;
      }
    },
    async submit(action) {
      const current = state;
      if (!current || busy) return;
      const match = generation;
      busy = true;
      try {
        const result = await Effect.runPromise(
          Effect.promise(() => dispatchAsync(current, action)),
        );
        if (match !== generation) return;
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
      } catch {
        if (match === generation) set({ error: { kind: "illegalAction" } });
      } finally {
        if (match === generation) busy = false;
      }
    },
    leave() {
      generation++;
      busy = false;
      state = undefined;
      set({ game: undefined, events: [], error: undefined });
    },
  };
});
