import type { Suit } from "@gec/content/cards";
import symbols from "../../shared/symbols.json";

const black = { color: "#000000" };
const red = { color: "#bf1632" };

const suits = {
  club: { symbol: symbols.suits.club, style: black },
  spade: { symbol: symbols.suits.spade, style: black },
  diamond: { symbol: symbols.suits.diamond, style: red },
  heart: { symbol: symbols.suits.heart, style: red },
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
