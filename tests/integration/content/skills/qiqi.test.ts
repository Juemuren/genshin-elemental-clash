import { describe, expect, test } from "vitest";
import { card, playing, send } from "../../../fixtures/training";

describe("qiqi", () => {
  test("冰印触发冻结，回合结束结算无附着冰伤", () => {
    const state = playing("qiqi");
    state.fighters[1].aura = "hydro";
    state.fighters[0].hand = [card("block")];
    state.deck.unshift(card("attack", 2000));
    const ice = send(state, { kind: "skill", skill: "ice", cards: [1000] });
    const hit = send(ice, { kind: "answer", option: "1", cards: [] });
    expect(hit.fighters[1]).toMatchObject({ hp: 99, statuses: ["freeze"] });
    const next = send(hit, { kind: "end" });
    expect(next.fighters[1]).toMatchObject({ hp: 98, statuses: [] });
    expect(next.fighters[1].aura).toBeUndefined();
  });

  test("七七濒死产生尸牌，重复点数时阵亡", () => {
    const state = playing("qiqi");
    state.fighters[0].hp = 1;
    state.fighters[0].hand = [card("elemental")];
    state.fighters[1].aura = "electro";
    state.deck.unshift(card("attack", 2000));
    const survived = send(state, { kind: "play", card: 1000, target: 1 });
    expect(survived.fighters[0]).toMatchObject({
      hp: 1,
      piles: { corpses: [card("attack", 2000)] },
    });
    survived.fighters[0].hand = [card("elemental")];
    survived.fighters[1].aura = "electro";
    survived.deck.unshift(card("attack", 2001));
    expect(send(survived, { kind: "play", card: 1000, target: 1 }).result).toBe(
      "defeat",
    );
  });
});
