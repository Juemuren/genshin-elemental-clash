import type { Suit } from "../../content/cards";

const black = { color: "#000000" };
const red = { color: "#bf1632" };

const suits = {
  club: { symbol: "♣", style: black },
  spade: { symbol: "♠", style: black },
  diamond: { symbol: "♦", style: red },
  heart: { symbol: "♥", style: red },
} satisfies Record<Suit, { symbol: string; style: { color: string } }>;

export function suitAppearance(id: string) {
  return suits[id as Suit] ?? { symbol: id, style: undefined };
}

const inlineStyles = new Map(
  Object.values(suits).map(({ symbol, style }) => [symbol, style]),
);
export const suitPattern = new RegExp(
  `[${[...inlineStyles.keys()].join("")}]`,
  "g",
);
export const inlineSuitStyle = (symbol: string) => inlineStyles.get(symbol);
