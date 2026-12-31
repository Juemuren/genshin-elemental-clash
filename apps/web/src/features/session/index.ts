import { useStore } from "zustand";
import { type Match, matchStore } from "./store";

export function useMatch(): Readonly<Match>;
export function useMatch<T>(select: (state: Readonly<Match>) => T): T;
export function useMatch<T>(select?: (state: Readonly<Match>) => T) {
  return useStore<typeof matchStore, T | Match>(
    matchStore,
    select ?? ((state) => state),
  );
}

export { tableControls } from "./controls";
export { type Match, onCheckpoint, receiveChat, sessionActions } from "./store";
