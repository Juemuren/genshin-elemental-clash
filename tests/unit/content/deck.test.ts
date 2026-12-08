import { describe, expect, test } from "vitest";
import { cardTemplates } from "../../../data/templates";
import { createDeck } from "../../../src/content/cards";

describe("基础牌组", () => {
  test("基本牌采用图鉴数量，实体编号互不重复", () => {
    const deck = createDeck();
    expect(new Set(deck.map((card) => card.id)).size).toBe(deck.length);
    expect(deck.map((card) => card.id)).toEqual(
      Array.from({ length: deck.length }, (_, index) => index + 1),
    );
    expect(
      deck
        .filter((card) => cardTemplates.get(card.kind)?.类型 === "基本牌")
        .reduce<Record<string, number>>((counts, card) => {
          counts[card.kind] = (counts[card.kind] ?? 0) + 1;
          return counts;
        }, {}),
    ).toEqual({
      普通攻击: 18,
      元素攻击: 10,
      格挡: 14,
      闪避: 12,
      北地烟熏鸡: 8,
      甜甜花酿鸡: 12,
    });
  });

  test("格挡只包含图鉴列出的牌面", () => {
    expect(
      createDeck()
        .filter((card) => card.kind === "格挡")
        .map(({ suit, rank }) => [suit, rank]),
    ).toEqual([
      ["club", 2],
      ["club", 3],
      ["club", 13],
      ["spade", 2],
      ["spade", 3],
      ["spade", 13],
      ["diamond", 2],
      ["diamond", 3],
      ["diamond", 4],
      ["diamond", 10],
      ["heart", 2],
      ["heart", 3],
      ["heart", 4],
      ["heart", 10],
    ]);
  });
});
