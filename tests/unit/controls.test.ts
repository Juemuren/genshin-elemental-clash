import { expect, test } from "vitest";
import { pulse, readPad } from "../../apps/web/ui/hooks/controls";
import { restoreDraft } from "../../apps/web/ui/pages/Match/hooks";
import type { Offer } from "../../packages/engine/types";

test("接入时忽略按住的键，只有方向允许重复", () => {
  const update = pulse();
  expect(update(new Set(["pick"]), 0)).toEqual([]);
  expect(update(new Set(["pick"]), 500)).toEqual([]);
  update(new Set(), 501);
  expect(update(new Set(["pick", "right"]), 520)).toEqual(["pick", "right"]);
  expect(update(new Set(["pick", "right"]), 800)).toEqual([]);
  expect(update(new Set(["pick", "right"]), 950)).toEqual(["right"]);
  expect(readPad({ axes: [0.4, 0.2], buttons: [] })).toEqual(new Set());
  expect(readPad({ axes: [-0.8, 0.6], buttons: [] })).toEqual(
    new Set(["left"]),
  );
});
test("相同决策重新绑定候选，去掉已失效的材料", () => {
  const offer: Offer = {
    key: "cost",
    label: { kind: "skillCardCount", skill: "测试", count: 2 },
    action: { kind: "skill", skill: "测试", cards: [] },
    selection: { cards: [1, 2, 3], count: 2 },
  };
  const draft = restoreDraft(
    { offers: [offer] },
    [
      { type: "skill", skill: "测试" },
      { type: "toggle", id: 1, replace: false, resetTargets: false },
      { type: "toggle", id: 2, replace: false, resetTargets: false },
    ],
    false,
  );
  expect(draft.state).toMatchObject({ picked: [1, 2] });
  expect(
    restoreDraft(
      { offers: [{ ...offer, selection: { cards: [2, 3], count: 2 } }] },
      draft.history,
      false,
    ).state,
  ).toMatchObject({ picked: [2] });
  expect(
    restoreDraft({ offers: [], waitingFor: 1 }, draft.history, false).state
      .kind,
  ).toBe("waiting");
});
