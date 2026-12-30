import { expect, test } from "vitest";
import { selectionGroups } from "../../src/ai/selection";

function unused(): never {
  throw new Error("固定牌组无需估值");
}

test("分配覆盖三张牌的全部排列，保留同组限制和八组上限", () => {
  const cards = [1, 2, 3];
  const free = (ids: number[]) => [
    ...selectionGroups(
      {
        cards: ids,
        count: ids.length,
        distribution: {
          source: "top",
          lanes: [{ zone: "牌堆", count: ids.length }],
        },
      },
      unused,
    ),
  ];
  expect(
    free(cards)
      .map((group) => group.join(""))
      .sort(),
  ).toEqual(["123", "132", "213", "231", "312", "321"]);
  expect(free([1, 2, 3, 4])).toHaveLength(8);
  const grouped = selectionGroups(
    {
      cards: [1, 2, 3, 4],
      count: 4,
      distribution: {
        source: "shown",
        groupBy: "颜色",
        lanes: [
          { zone: "手牌区", count: 2 },
          { zone: "手牌区", count: 2 },
        ],
      },
    },
    unused,
  );
  expect([...grouped].map((group) => group.join("")).sort()).toEqual([
    "1234",
    "1243",
    "2134",
    "2143",
  ]);
  expect(cards).toEqual([1, 2, 3]);
});

test("转化材料保留不同首牌，普通选牌按集合去重", () => {
  const selection = { cards: [3, 1, 2], count: 3 };
  expect([...selectionGroups(selection, unused, true)]).toEqual([
    [3, 1, 2],
    [1, 3, 2],
    [2, 3, 1],
  ]);
  expect([...selectionGroups(selection, unused)]).toEqual([[3, 1, 2]]);
  expect([...selectionGroups({ ...selection, count: 4 }, unused)]).toEqual([]);
});
