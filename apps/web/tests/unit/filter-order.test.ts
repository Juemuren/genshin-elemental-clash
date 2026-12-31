import { expect, test } from "vitest";
import { groupedOptions } from "../../src/game/presentation/filter-order";

test("按声明顺序排列可用分组和子项，保留未声明的候选项", () => {
  const order = { 甲: ["一", "二", "三"], 乙: ["四"], 丙: ["五"] };
  const options = groupedOptions(
    order,
    [
      ["丁", "七"],
      ["乙", "四"],
      ["甲", "六"],
      ["甲", "三"],
      ["甲", "一"],
      ["甲", "三"],
    ],
    (key) => key,
  );
  expect(options.map(([key]) => key)).toEqual([
    "甲",
    "一",
    "三",
    "六",
    "乙",
    "四",
    "丁",
    "七",
  ]);
});
