import type { Perspective, view } from "./execution/view";
export type Game = ReturnType<typeof view>;

export function perspectives(
  perspective: Perspective,
  read: (seat: number) => Game,
) {
  const game = read(perspective.viewingSeat);
  if (
    game.result ||
    perspective.kind === "acting" ||
    perspective.controlledSeats.length < 2
  )
    return { game, perspectives: undefined };
  const seats = perspective.controlledSeats;
  return {
    game,
    perspectives: {
      seats,
      read: (seat: number) => (seats.includes(seat) ? read(seat) : undefined),
    },
  };
}
