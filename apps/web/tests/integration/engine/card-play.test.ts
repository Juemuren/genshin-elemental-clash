import { fighterAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card, playing } from "../../fixtures/training";
import { dispatch, legalActions } from "../../fixtures/training-session";

test("合法出牌包含目标，省略目标或选择非法角色不会结算", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [
    card("普通攻击"),
    card("甜甜花酿鸡", 1001),
  ];

  const plays = legalActions(state).flatMap(({ action }) =>
    action.kind === "play" ? [action] : [],
  );
  expect(plays).toEqual([
    { kind: "play", card: 1000, target: 1 },
    { kind: "play", card: 1001, target: 0 },
  ]);

  const snapshot = structuredClone(state);
  const invalid = [
    { kind: "play", card: 1000 },
    { kind: "play", card: 1000, target: 0 },
    { kind: "play", card: 1001, target: 1 },
  ];
  for (const action of invalid) {
    expect(await dispatch(state, action)).toMatchObject({
      ok: false,
      events: [],
    });
    expect(state).toEqual(snapshot);
  }
});

test("确认对自身使用恢复牌后才支付 AP、弃置卡牌并回复 HP", async () => {
  const state = await playing();
  const recovery = card("甜甜花酿鸡");
  fighterAt(state.fighters, 0).hp = 4;
  fighterAt(state.fighters, 0).hand = [recovery];
  fighterAt(state.fighters, 1).hp = 90;

  const result = await dispatch(state, {
    kind: "play",
    card: recovery.id,
    target: 0,
  });
  expect(result.ok).toBe(true);
  expect(result.state.fighters[0]).toMatchObject({ hp: 5, ap: 5, hand: [] });
  expect(fighterAt(result.state.fighters, 1).hp).toBe(90);
  expect(result.state.discard).toContainEqual(recovery);
});
