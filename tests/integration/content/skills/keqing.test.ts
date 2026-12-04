import { describe, expect, test } from "vitest";
import { dispatch } from "../../../../src/content/training";
import { card, playing, send } from "../../../fixtures/training";

describe("keqing", () => {
  test("刻晴的瞬影每回合一次，云来按 AP 次数判定", () => {
    const state = playing("keqing");
    state.fighters[0].ap = 2;
    state.fighters[0].hand = [
      card("甜甜花酿鸡"),
      card("格挡", 1001),
      card("格挡", 1002),
    ];
    state.deck.unshift(
      card("普通攻击", 2000),
      card("甜甜花酿鸡", 2001, "heart"),
    );
    state.fighters[1].hand = [card("普通攻击", 2002)];
    const shifted = send(state, {
      kind: "skill",
      skill: "shift",
      cards: [1000],
    });
    expect(
      dispatch(shifted, { kind: "skill", skill: "shift", cards: [1001] }).ok,
    ).toBe(false);
    const cloud = send(shifted, {
      kind: "skill",
      skill: "cloud",
      cards: [1001, 1002],
    });
    expect(cloud.fighters[0]).toMatchObject({ ap: 0, limited: 0 });
    expect(cloud.fighters[1]).toMatchObject({
      hp: 99,
      aura: "electro",
      hand: [],
    });
  });
});
