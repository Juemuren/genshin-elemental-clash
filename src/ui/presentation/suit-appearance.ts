import type { CSSProperties } from "react";
import type { Suit } from "../../content/cards";

const redSuitColor = "var(--suit-red)";

const suits = {
  club: { symbol: "♣", color: "inherit" },
  spade: { symbol: "♠", color: "inherit" },
  diamond: { symbol: "♦", color: redSuitColor },
  heart: { symbol: "♥", color: redSuitColor },
} satisfies Record<Suit, { symbol: string; color: string }>;

export function suitAppearance(id: string) {
  const suit = suits[id as Suit];
  return {
    symbol: suit?.symbol ?? id,
    style: { "--suit-color": suit?.color } as CSSProperties,
  };
}
