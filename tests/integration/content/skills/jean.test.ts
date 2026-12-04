import { describe, expect, test } from "vitest";
import { card, playing, send } from "../../../fixtures/training";

describe("jean", () => {
  test("风花在花色或点数相同时摸牌", () => {
    const state = playing("jean");
    state.fighters[0].hp = 3;
    state.fighters[0].hand = [card("attack"), card("attack", 1001)];
    const first = send(state, { kind: "play", card: 1000, target: 1 });
    const second = send(first, { kind: "play", card: 1001, target: 1 });
    expect(second.fighters[0].hand).toHaveLength(1);
  });

  test("公英消耗限定积分并在受伤时治疗", () => {
    const state = playing("jean");
    state.fighters[0].hp = 3;
    const next = send(state, { kind: "skill", skill: "dandelion", cards: [] });
    expect(next.fighters[0]).toMatchObject({ hp: 4, limited: 0 });
  });
});
