import { describe, expect, test } from "vitest";
import {
  cost,
  playerView,
  startTraining,
} from "../../../../src/content/training";
import { card, playing, send } from "../../../fixtures/training";

describe("diluc", () => {
  const attackCosts = [
    { hp: 2, price: 0 },
    { hp: 3, price: 1 },
  ];

  test.each(attackCosts)(
    "逆焰在 $hp HP 时使攻击费用为 $price",
    ({ hp, price }) => {
      const state = playing();
      const attack = card("attack");
      const [diluc] = state.fighters;
      diluc.hp = hp;
      diluc.ap = price;
      diluc.hand = [attack];

      expect(cost(diluc, attack)).toBe(price);
      const hit = send(state, { kind: "play", card: attack.id, target: 1 });
      expect(hit.fighters[0].ap).toBe(0);
      expect(hit.fighters[1].hp).toBe(99);
    },
  );

  test("黎明按指定顺序获取牌与置底", () => {
    const start = startTraining("diluc", 23).state;
    const preview = send(start, { kind: "dawn", count: 2 });
    const ids = playerView(preview)
      .preview.map((card) => card.id)
      .reverse();
    const next = send(JSON.parse(JSON.stringify(preview)), {
      kind: "answer",
      option: "confirm",
      cards: ids,
    });
    expect(next.fighters[0].hand.slice(-2).map((card) => card.id)).toEqual(
      ids.slice(0, 2),
    );
    expect(next.deck.slice(-2).map((card) => card.id)).toEqual(ids.slice(2));
  });
});
