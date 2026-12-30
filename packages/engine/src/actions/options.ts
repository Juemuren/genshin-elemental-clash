import type { AnswerOption, AnswerOptions, Card, Selection } from "../types";
export const pass = { id: "pass", label: { kind: "pass" } } as const;
export function withPass(
  [first, ...rest]: readonly AnswerOption[],
  fallback: AnswerOption = pass,
): AnswerOptions {
  return first ? [first, ...rest, fallback] : [fallback];
}

export function selectCards(cards: readonly Card[], count: number): Selection {
  return { cards: cards.map((card) => card.id), count };
}
