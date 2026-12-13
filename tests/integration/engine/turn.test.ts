import { describe, expect, test } from "vitest";
import { dispatch } from "../../../src/application/training";
import { playing, send } from "../../fixtures/training";

describe("回合结算", () => {
  test("弃牌校验数量和唯一性", () => {
    const state = playing();
    state.fighters[0].hp = 1;
    state.fighters[0].ap = 0;
    const discard = send(state, { kind: "end" });
    const ids = discard.fighters[0].hand.map((card) => card.id);
    for (const cards of [ids.slice(0, 2), [ids[0], ids[0], ids[0]]]) {
      expect(dispatch(discard, { kind: "discard", cards }).ok).toBe(false);
    }
    const next = send(discard, { kind: "discard", cards: ids.slice(0, 3) });
    expect(next.fighters[0].hand).toHaveLength(1);
  });
});
