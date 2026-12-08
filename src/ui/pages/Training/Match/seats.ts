const columns = [0, 1, 2, 1, 2, 3, 2, 3];

export function opponentSeats(count: number, local: number) {
  const top = columns[count - 1];
  const sides = (count - 1 - top) / 2;
  const left = Array.from({ length: sides }, (_, index) => ({
    left: "11%",
    top: sides === 1 ? "44%" : index === 0 ? "59%" : "25%",
  }));
  const upper = Array.from({ length: top }, (_, index) => ({
    left: `${50 + (index - (top - 1) / 2) * 23}%`,
    top: "9px",
  }));
  return [
    ...left,
    ...upper,
    ...left
      .slice()
      .reverse()
      .map((slot) => ({ ...slot, left: "89%" })),
  ].map((position, index) => ({ position, seat: (local + index + 1) % count }));
}
