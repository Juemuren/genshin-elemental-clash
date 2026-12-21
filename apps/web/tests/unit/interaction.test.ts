import type { Offer } from "@gec/engine/types";
import { expect, test } from "vitest";
import { decisionIntent } from "../../application/interaction";
import {
  accepts,
  distributionPlans,
  placeGroup,
} from "../../ui/pages/Match/Distribution/model";
import {
  initial,
  interactionView,
  transition,
} from "../../ui/pages/Match/interaction";

function skill(count: number, as?: string): Offer {
  return {
    key: as ?? String(count),
    label: { kind: "skillCardCount", skill: "测试", count },
    action: { kind: "skill", skill: "测试", cards: [], 当作: as },
    selection: { cards: [1, 2, 3, 4], count },
  };
}
test("整组分配拒绝失效的区域，原分组保持不变", () => {
  const plans = distributionPlans([
    {
      ...skill(2),
      selection: {
        cards: [1, 2],
        count: 2,
        distribution: {
          source: "top",
          groupBy: "颜色",
          lanes: [
            { zone: "手牌区", count: 1 },
            { zone: "手牌区", count: 1 },
          ],
        },
      },
    },
  ]);
  const [plan] = plans;
  if (!plan) throw new Error("缺少分配方案");
  const groups = [[1], [2]];
  expect(accepts(plan, groups)).toBe(true);
  expect(accepts(plan, [[1]])).toBe(false);
  expect(accepts(plan, [...groups, []])).toBe(false);
  expect(placeGroup(plans, groups, 1, 2)).toEqual([[1], [2]]);
});
const start = initial({ kind: "actions" });
const active = transition(start, { type: "skill", skill: "测试" });
const pick = (id: number) =>
  ({ type: "toggle", id, replace: false, resetTargets: false }) as const;

test("按合法张数确认，不能把不连续的张数当作范围", () => {
  const input = { offers: [skill(1), skill(3)] };
  const first = transition(active, pick(1));
  const second = transition(first, pick(2));
  const third = transition(second, pick(3));
  const resolve = (state: typeof active) =>
    interactionView(input, state, false).confirmation;
  expect(resolve(first)).toMatchObject({
    kind: "ready",
    action: { cards: [1] },
  });
  expect(resolve(second).kind).toBe("pending");
  expect(resolve(third)).toMatchObject({
    kind: "ready",
    action: { cards: [1, 2, 3] },
  });
  expect(resolve(transition(third, pick(1))).kind).toBe("pending");
});
test("转化结果有歧义时必须选择，改选材料清除旧决定", () => {
  const input = { offers: [skill(1, "甲"), skill(1, "乙")] };
  const resolve = (state: typeof active) =>
    interactionView(input, state, false).confirmation;
  const selected = transition(active, pick(1));
  expect(resolve(selected).kind).toBe("ambiguous");
  const chosen = transition(selected, { type: "choice", key: "乙" });
  expect(resolve(chosen)).toMatchObject({
    kind: "ready",
    action: { 当作: "乙", cards: [1] },
  });
  expect(resolve(transition(transition(chosen, pick(1)), pick(2))).kind).toBe(
    "ambiguous",
  );
});
test("弃牌期间取消技能后恢复弃牌，不继承技能材料", () => {
  const discard: Offer = {
    key: "discard",
    label: { kind: "confirmDiscard" },
    selection: { count: 1, cards: [2] },
    action: { kind: "discard", cards: [] },
  };
  const input = { offers: [skill(1), discard] };
  const state = transition(transition(active, pick(1)), {
    type: "reset",
    intent: decisionIntent(input),
  });
  const view = interactionView(input, state, false);
  expect(view.selectable?.selection.cards).toEqual([2]);
  expect(view.confirmation.kind).toBe("pending");
});

test("不同材料池命中同一动作时无需重复选择", () => {
  const input = {
    offers: [
      skill(1),
      { ...skill(1), key: "other", selection: { count: 1, cards: [1, 2] } },
    ],
  };
  const view = interactionView(input, transition(active, pick(1)), false);
  expect(view.confirmation.kind).toBe("ready");
  expect(view.choices).toHaveLength(0);
});
