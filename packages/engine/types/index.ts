import type { Decision, Seat, State } from "./game";

export * from "./game";
export type {
  CharacterRef,
  EventMessage,
  FinishReason,
  GameMessage,
} from "./game-message";

export function fighterAt<T>(fighters: readonly T[], seat: Seat): T {
  const fighter = fighters[seat];
  if (fighter === undefined) throw new Error(`座位不存在：${seat}`);
  return fighter;
}

export function requireAt<T>(
  items: readonly T[],
  index: number,
  context: string,
): T {
  const item = items[index];
  if (item === undefined) throw new Error(`${context}缺少第 ${index + 1} 项`);
  return item;
}

type DuelState = {
  readonly fighters: readonly { readonly hand: readonly { id: number }[] }[];
};
export function decisionFor(
  state: DuelState & Pick<State, "decision">,
  seat: Seat,
): Decision | undefined {
  const decision = state.decision;
  if (!decision || decision.seat === seat) return decision;
  const { handler } = decision;
  if (
    handler.kind !== "duel" ||
    handler.chosen ||
    !handler.seats.includes(seat)
  )
    return;
  return { ...decision, seat, options: duelOptions(state, seat) };
}
export function duelOptions(state: DuelState, seat: Seat): Decision["options"] {
  return [
    {
      id: "confirm",
      label: { kind: "confirmCardSelection" },
      selection: {
        count: 1,
        cards: fighterAt(state.fighters, seat).hand.map((c) => c.id),
      },
    },
  ];
}
