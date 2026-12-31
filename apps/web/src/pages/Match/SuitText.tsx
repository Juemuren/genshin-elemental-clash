import {
  inlineSuitStyle,
  suitPattern,
} from "../../game/presentation/suit-appearance";

export function SuitText({ children }: { children: string }) {
  const parts = [];
  let start = 0;
  for (const match of children.matchAll(suitPattern)) {
    const symbol = match[0];
    parts.push(
      children.slice(start, match.index),
      <span key={match.index} style={inlineSuitStyle(symbol)}>
        {symbol}
      </span>,
    );
    start = match.index + symbol.length;
  }
  return [...parts, children.slice(start)];
}
