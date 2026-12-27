const columns = [0, 1, 2, 1, 2, 3, 2, 3];

export function opponentSeats(count: number, local: number) {
  const top = columns[count - 1];
  if (top === undefined) throw new Error(`不支持的座位数：${count}`);
  const sides = (count - 1 - top) / 2;
  const sideHeights = sides === 1 ? ["38%"] : ["8%", "59%"];
  const left = Array.from({ length: sides }, (_, index) => ({
    left: "9%",
    top: sideHeights[index],
  }));
  const upper = Array.from({ length: top }, (_, index) => ({
    left: `${50 + (index - (top - 1) / 2) * 21}%`,
    top: "9px",
  }));
  function sideAt(index: number) {
    if (index < sides) return "right";
    if (index >= sides + upper.length) return "left";
    return undefined;
  }
  return [
    ...left.map((slot) => ({ ...slot, left: "91%" })).reverse(),
    ...upper.reverse(),
    ...left,
  ].map((position, index) => ({
    position,
    side: sideAt(index),
    tight: count === 8 && (index === sides - 1 || index === sides + top),
    seat: (local + index + 1) % count,
  }));
}
