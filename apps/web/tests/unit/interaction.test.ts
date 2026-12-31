import type { Offer } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  accepts,
  distributionPlans,
  placeGroup,
} from "../../src/pages/Match/Distribution/model";
import { decisionIntent } from "../../src/pages/Match/interaction/intent";
import {
  initial,
  interactionView,
  transition,
} from "../../src/pages/Match/interaction/model";

test("响应仅高亮原牌，发动斗士后切换到材料，取消后恢复", () => {
  const face = { id: 1, suit: "heart" as const, rank: 5, kind: "元素攻击" };
  const input = {
    decision: { kind: "playResponse" as const },
    offers: [
      {
        key: "1",
        label: { kind: "card", face },
        responseCard: 1,
        action: { kind: "answer", option: "1", cards: [] },
      },
      {
        key: "当作:0",
        label: { kind: "playCard", face: { ...face, kind: "普通攻击" } },
        activationSkill: "斗士",
        selection: { cards: [1, 2], count: 1 },
        action: { kind: "answer", option: "当作:0", cards: [] },
      },
    ] satisfies Offer[],
  };
  const intent = decisionIntent(input);
  const start = initial(intent);
  const pick = {
    type: "toggle",
    id: 1,
    replace: true,
    resetTargets: true,
  } as const;
  const normal = interactionView(input, start, false);
  expect(normal.available).toEqual(["斗士"]);
  expect(normal.selectable?.selection.cards).toEqual([1]);
  expect(
    interactionView(input, transition(start, pick), false).confirmation,
  ).toMatchObject({ kind: "ready", action: { option: "1" } });
  const active = transition(start, { type: "skill", skill: "斗士" });
  expect(
    interactionView(input, active, false).selectable?.selection.cards,
  ).toEqual([1, 2]);
  expect(
    interactionView(input, transition(active, pick), false).confirmation,
  ).toMatchObject({ kind: "ready", action: { option: "当作:0", cards: [1] } });
  expect(transition(active, { type: "reset", intent })).toEqual(start);
});

function skill(count: number, as?: string): Offer {
  return {
    key: as ?? String(count),
    label: { kind: "skillCardCount", skill: "测试", count },
    action: as
      ? { kind: "skill", skill: "测试", cards: [], 当作: as, targets: [1] }
      : { kind: "skill", skill: "测试", cards: [] },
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
    interactionView(input, state, true).confirmation;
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
