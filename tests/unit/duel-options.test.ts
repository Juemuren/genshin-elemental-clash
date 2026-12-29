import { expect, test } from "vitest";
import { duelOptions, duelSchedule } from "../../scripts/duel-options";

test("单挑评测按角色和座位配对，MCTS 保持原有默认分组", () => {
  expect(duelSchedule("琴，迪卢克", undefined, "42")).toEqual({
    characters: ["琴", "迪卢克"],
    totalGames: 4,
    seed: 42,
    seedCount: 1,
  });
  expect(duelOptions([], {})).toMatchObject({
    characters: ["琴", "迪卢克"],
    totalGames: 100,
    seed: 100,
    seedCount: 25,
  });
});
test.each([
  ["琴,琴", "4", "42"],
  ["琴,迪卢克", "2", "42"],
  ["琴", "4", "4294967295"],
  ["琴", "0", "0"],
])("拒绝不完整或重复的赛程 %s %s %s", (characters, games, seed) => {
  expect(() => duelSchedule(characters, games, seed)).toThrow();
});
