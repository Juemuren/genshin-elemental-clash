import { useMemo } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { editableGame, pileMove, tableControls } from "./controls";
import { type Match, matchStore, sendChat } from "./store";

export type SceneState = Readonly<Pick<Match, "game" | "playback">>;
export type ObservationControls = Extract<
  ReturnType<typeof tableControls>,
  { kind: "observe" }
>;

export function usePileMove() {
  const game = useStore(matchStore, editableGame);
  return useMemo(() => pileMove(game, matchStore.getState), [game]);
}

export function useTableControls() {
  const table = useStore(
    matchStore,
    useShallow(
      ({
        game,
        observation,
        playback,
        paused,
        busy,
        sendAction,
        decisionId,
        perspectives,
      }) => ({
        game,
        observation,
        playback,
        paused,
        busy,
        sendAction,
        decisionId,
        perspectives,
      }),
    ),
  );
  return useMemo(() => tableControls(table, matchStore.getState), [table]);
}

export function usePlayerStatus() {
  return useStore(
    matchStore,
    useShallow(({ decisionId, events, error }) => ({
      decisionId,
      events,
      error,
    })),
  );
}

export function useSetup() {
  return useStore(
    matchStore,
    useShallow(({ start, busy, error }) => ({ start, busy, error })),
  );
}

export function useSessionShell() {
  return useStore(
    matchStore,
    useShallow(({ game, leave, paused, pause, playback }) => ({
      game,
      leave,
      paused,
      setPaused: pause,
      playback,
    })),
  );
}

export function useTableGame() {
  return useStore(matchStore, (s) => s.game);
}
export function useSessionBusy() {
  return useStore(matchStore, (s) => s.busy);
}
export function useStatistics() {
  return useStore(matchStore, (s) => s.statistics);
}
export function useEventLog() {
  return useStore(
    matchStore,
    useShallow(({ events, restoredEventCount }) => ({
      events,
      restoredEventCount,
    })),
  );
}
export function useChat() {
  const { game, messages } = useStore(
    matchStore,
    useShallow(({ game, messages }) => ({ game, messages })),
  );
  return {
    messages,
    send(text: string) {
      if (game && matchStore.getState().game === game)
        sendChat(game.seat, text);
    },
  };
}
export function useLastMessage(seat: number) {
  return useStore(matchStore, (s) =>
    s.messages.findLast((item) => item.seat === seat),
  );
}
export { onCheckpoint, sessionActions } from "./store";
