import type { SettledState as State } from "@gec/engine/control";
import type { Action } from "@gec/engine/types";
export type PileCommand = {
  kind: "moveCard";
  seat: number;
  zone: "deck" | "discard";
  id: number;
  target: "hand" | { kind: "insert" | "swap"; index: number };
};
export type MatchCommand =
  | PileCommand
  | { kind: "action"; seat: number; action: Action };

export function moveCard(
  state: State,
  { seat, zone, id, target }: PileCommand,
) {
  if (
    state.result ||
    state.decision?.preview?.length ||
    (zone !== "deck" && zone !== "discard")
  )
    return;
  if (target !== "hand" && target.kind !== "swap" && target.kind !== "insert")
    return;
  const pile = [...state[zone]];
  const index = pile.findIndex((card) => card.id === id);
  if (index < 0) return;
  const card = pile[index];
  const fighters = [...state.fighters];
  if (target === "hand") {
    pile.splice(index, 1);
    const player = fighters[seat];
    fighters[seat] = { ...player, hand: [...player.hand, card] };
  } else {
    const to = target.index;
    if (!Number.isInteger(to) || to < 0 || to >= pile.length || to === index)
      return;
    if (target.kind === "swap") [pile[index], pile[to]] = [pile[to], card];
    else {
      pile.splice(index, 1);
      pile.splice(to, 0, card);
    }
  }

  return { ...state, [zone]: pile, fighters };
}
