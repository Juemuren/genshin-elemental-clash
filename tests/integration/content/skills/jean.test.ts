import { describe, expect, test } from "vitest";
import { card, playing, send } from "../../../fixtures/training";

describe("jean", () => {
  test("风花在花色或点数相同时摸牌", () => {
    const state = playing("jean");
    state.fighters[0].hp = 3;
    state.fighters[0].hand = [card("普通攻击"), card("普通攻击", 1001)];
    const first = send(state, { kind: "play", card: 1000, target: 1 });
    const second = send(first, { kind: "play", card: 1001, target: 1 });
    expect(second.decision?.activationSkill).toBe("windflower");
    expect(second.fighters[0].hand).toHaveLength(0);
    for (const option of ["pass", "activate"]) {
      const result = send(second, { kind: "answer", option, cards: [] });
      expect(result.fighters[0].hand).toHaveLength(
        option === "activate" ? 1 : 0,
      );
      expect(result.fighters[1].hp).toBe(98);
      expect(result.decision).toBeUndefined();
    }
  });

  test("公英消耗限定积分并在受伤时治疗", () => {
    const state = playing("jean");
    state.fighters[0].hp = 3;
    const next = send(state, { kind: "skill", skill: "dandelion", cards: [] });
    expect(next.fighters[0]).toMatchObject({ hp: 4, limited: 0 });
  });
});
