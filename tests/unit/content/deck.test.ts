import { describe, expect, test } from "vitest";
import { createDeck } from "../../../src/content/cards";

describe("基础牌组", () => {
  test("基本牌采用图鉴数量，实体编号互不重复", () => {
    const deck = createDeck();
    expect(new Set(deck.map((card) => card.id)).size).toBe(74);
    expect(
      deck.reduce<Record<string, number>>((counts, card) => {
        counts[card.kind] = (counts[card.kind] ?? 0) + 1;
        return counts;
      }, {}),
    ).toEqual({
      attack: 18,
      elemental: 10,
      block: 14,
      dodge: 12,
      smoked: 8,
      sweet: 12,
    });
  });
});
