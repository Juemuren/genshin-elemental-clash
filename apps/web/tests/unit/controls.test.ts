import type { Offer } from "@gec/engine/types";
import { expect, test } from "vitest";
import { pulse, readPad } from "../../src/ui/hooks/controls";
import {
  adjacent,
  insertCard,
  locate,
  orderedRegions,
  switchRegion,
} from "../../src/ui/hooks/regions";
import { restoreDraft } from "../../src/ui/pages/Match/hooks";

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

test("区域顺序跳过空组，焦点跟随对象，失效时只定位相邻项", () => {
  const groups = orderedRegions("lobby", [
    { name: "header", items: [0] },
    { name: "seats", items: [1, 2] },
    { name: "setup", items: [] },
    { name: "modes", items: [3] },
  ]);
  expect(groups.map((group) => group.name)).toEqual([
    "modes",
    "seats",
    "header",
  ]);
  expect(adjacent(groups, groups[0], -1)).toBe(groups.at(-1));
  expect(adjacent([], undefined, 1)).toBeUndefined();
  const position = { id: 2, index: 1 };
  expect(locate([2, 1], position)).toEqual({ id: 2, index: 0, stale: false });
  expect(locate([1], position)).toEqual({ id: 1, index: 0, stale: true });
  expect(locate([], position).id).toBeUndefined();
});
test("插入预览可撤回，来源或落点失效时保留原顺序", () => {
  const ids = [7, 8, 9];
  expect(insertCard(ids, 7, 2)).toEqual([8, 9, 7]);
  expect(ids).toEqual([7, 8, 9]);
  expect(insertCard(ids, 6, 1)).toEqual(ids);
  expect(insertCard(ids, 8, 3)).toEqual(ids);
});
test("重连后方向和新按键都要等全部松开", () => {
  const read = pulse();
  expect(read(new Set(["left"]), 0)).toEqual([]);
  expect(read(new Set(["left", "accept"]), 600)).toEqual([]);
  expect(read(new Set(["left"]), 1200)).toEqual([]);
  read(new Set(), 1300);
  expect(read(new Set(["accept"]), 1400)).toEqual(["accept"]);
  expect(read(new Set(["accept"]), 2000)).toEqual([]);
});

test("切出业务光标后，折返和退出恢复原位，绕回才前进", () => {
  const groups = [{ name: "filters" }, { name: "header" }];
  expect(switchRegion(groups, undefined, "next", true)).toEqual({
    kind: "region",
    group: groups[0],
    exit: "next",
  });
  expect(switchRegion(groups, groups[0], "prev", true, "next")).toEqual({
    kind: "scene",
    advance: false,
  });
  expect(switchRegion(groups, groups[1], "back", true, "next")).toEqual({
    kind: "scene",
    advance: false,
  });
  expect(switchRegion(groups, groups[1], "next", true, "next")).toEqual({
    kind: "scene",
    advance: true,
  });
  expect(switchRegion(groups, groups[1], "next", false)).toMatchObject({
    kind: "region",
    group: groups[0],
  });
});
