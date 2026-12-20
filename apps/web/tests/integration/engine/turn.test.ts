import { describe, expect, test } from "vitest";
import { playing, send } from "../../fixtures/training";
import { dispatch } from "../../fixtures/training-session";

describe("回合结算", () => {
  test("弃牌校验数量和唯一性", async () => {
    const state = await playing();
    state.fighters[0].hp = 1;
    state.fighters[0].ap = 0;
    const discard = await send(state, { kind: "end" });
    const ids = discard.fighters[0].hand.map((card) => card.id);
    for (const cards of [ids.slice(0, 2), [ids[0], ids[0], ids[0]]]) {
      expect((await dispatch(discard, { kind: "discard", cards })).ok).toBe(
        false,
      );
    }
    const next = await dispatch(discard, {
      kind: "discard",
      cards: ids.slice(0, 3),
    });
    expect(next.state.fighters[0].hand).toHaveLength(1);
    expect(
      next.events.filter((e) => e.message.kind === "discarded"),
    ).toMatchObject([
      {
        seats: [0],
        message: { character: discard.fighters[0].character, count: 3 },
        cards: discard.fighters[0].hand.slice(0, 3),
      },
    ]);
  });
});
