import { useStore } from "zustand";
import { type Match, matchStore } from "../../application/match/store";

export function useMatch(): Match;
export function useMatch<T>(select: (state: Match) => T): T;
export function useMatch<T>(select?: (state: Match) => T) {
  return useStore<typeof matchStore, T | Match>(
    matchStore,
    select ?? ((state) => state),
  );
}
