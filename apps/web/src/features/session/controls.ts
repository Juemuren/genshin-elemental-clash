import type { Match } from "./store";
export function editableGame({
  game,
  busy,
  paused,
  playback,
  observation,
}: Readonly<Match>) {
  if (
    busy ||
    paused ||
    playback ||
    observation ||
    !game?.editablePiles ||
    game.result ||
    game.preview.length
  )
    return;
  return game;
}

export function pileMove(
  game: Match["game"],
  current: () => Match,
): Match["movePileCard"] | undefined {
  if (!game) return;
  return (...args) => {
    const state = current();
    if (editableGame(state) === game) state.movePileCard(...args);
  };
}

type Table = Pick<
  Match,
  | "game"
  | "observation"
  | "playback"
  | "paused"
  | "busy"
  | "sendAction"
  | "decisionId"
  | "perspectives"
>;

function inputLocked(state: Table) {
  const game = state.game;
  return (
    state.paused ||
    (state.busy &&
      !state.observation &&
      game?.waitingFor === undefined &&
      !(game?.duel && game.decision && !state.sendAction))
  );
}

export function tableControls(state: Table, current: () => Match) {
  const { game, playback, observation, decisionId } = state;
  if (playback)
    return {
      kind: "replay" as const,
      playback,
      async seek(index: number) {
        const next = current();
        if (next.playback === playback) await next.seek(index);
      },
    };
  const locked = inputLocked(state);
  if (observation) {
    function observer() {
      const next = current();
      if (
        next.game === game &&
        next.observation === observation &&
        !next.paused
      )
        return next;
    }
    return {
      kind: "observe" as const,
      locked,
      observation,
      seats: game?.fighters.map((_, i) => i) ?? [],
      observe: (seat?: number) => observer()?.observe(seat),
      setSpeed: (speed: number) => observer()?.setSpeed(speed),
      freeze: (value: boolean) => observer()?.freeze(value),
      takeover:
        observation.frozen &&
        !locked &&
        game &&
        !game.fighters[game.seat]?.fighter.dead
          ? () => observer()?.takeover()
          : undefined,
    };
  }
  function live() {
    const next = current();
    if (
      game &&
      next.game === game &&
      next.decisionId === decisionId &&
      !next.observation &&
      !next.playback &&
      !inputLocked(next)
    )
      return next;
  }
  return {
    kind: "live" as const,
    locked,
    perspectives: state.perspectives && {
      seats: state.perspectives.seats,
      switchSeat: (seat: number) => live()?.switchSeat(seat),
    },
    submit:
      locked || !game?.offers.length
        ? undefined
        : async (action: Parameters<Match["submit"]>[0]) => {
            await live()?.submit(action);
          },
  };
}
