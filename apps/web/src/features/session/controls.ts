import type { Match } from "./store";
export function tableControls(state: Readonly<Match>) {
  if (state.playback)
    return {
      kind: "replay" as const,
      playback: state.playback,
      seek: state.seek,
    };
  const game = state.game;
  const locked =
    state.paused ||
    (state.busy &&
      !state.observation &&
      game?.waitingFor === undefined &&
      !(game?.duel && game.decision && !state.sendAction));
  if (state.observation)
    return { kind: "observe" as const, locked, observation: state.observation };
  return {
    kind: "live" as const,
    locked,
    submit: locked || !game?.offers.length ? undefined : state.submit,
    movePileCard: game?.editablePiles ? state.movePileCard : undefined,
  };
}
