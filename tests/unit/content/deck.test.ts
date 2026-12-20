import { expect, test } from "vitest";
import { createDeck } from "../../../packages/content/cards";

test("牌组中每张牌都有唯一的实体编号", () => {
  const deck = createDeck();
  expect(deck.length).toBeGreaterThan(0);
  expect(new Set(deck.map((card) => card.id)).size).toBe(deck.length);
});
