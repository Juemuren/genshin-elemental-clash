import { expect, test, vi } from "vitest";
import { llmOptions } from "../../scripts/llm-options";
import { mctsOptions } from "../../scripts/mcts-options";

test("两种评测的帮助表包含环境变量和反向开关，不显示环境中的实际值", () => {
  const table = vi.spyOn(console, "table").mockImplementation(() => {});
  const info = vi.spyOn(console, "info").mockImplementation(() => {});
  try {
    expect(
      llmOptions([], {
        LLM_HELP: "true",
        LLM_MODEL: "private-model",
        LLM_API_KEY: "private-key",
      }),
    ).toBeUndefined();
    expect(mctsOptions(["-h"], {})).toBeUndefined();
    expect(table.mock.calls[0]?.[0]).toMatchObject({
      "--opponent": { 默认值: "basic" },
      "--model": { 默认值: "—" },
      "--style": { 默认值: "—" },
      "--games": { 默认值: "—" },
      "--effort": { 默认值: "default" },
    });
    expect(table.mock.calls[1]?.[0]).toMatchObject({
      "--games": { 默认值: 100 },
      "--[no-]details": { 默认值: false },
    });
    for (const [index, prefix] of ["LLM", "MCTS"].entries()) {
      const rows = table.mock.calls[index]?.[0] as Record<
        string,
        { 说明: string }
      >;
      expect(rows).toMatchObject({
        "--opponent": {
          环境变量: `${prefix}_OPPONENT`,
          默认值: "basic",
          说明: "对手策略",
        },
        "--[no-]details": { 环境变量: `${prefix}_DETAILS` },
        "-h, --[no-]help": { 环境变量: `${prefix}_HELP` },
      });
      expect(Object.values(rows)).not.toContainEqual(
        expect.objectContaining({ 说明: expect.stringContaining("默认") }),
      );
      for (const { 说明 } of Object.values(rows)) {
        expect(说明.replace(/[^\x20-\x7e]/g, "xx").length).toBeLessThanOrEqual(
          16,
        );
      }
      expect(JSON.stringify(rows)).not.toContain("private-");
    }
  } finally {
    table.mockRestore();
    info.mockRestore();
  }
});

test("单挑评测按角色和座位配对，MCTS 保持原有默认分组", () => {
  expect(llmOptions(["--character", "琴，迪卢克"])).toMatchObject({
    characters: ["琴", "迪卢克"],
    totalGames: 4,
    seed: 42,
    seedCount: 1,
  });
  expect(mctsOptions([], {})).toMatchObject({
    characters: ["琴", "迪卢克"],
    totalGames: 100,
    seed: 100,
    seedCount: 25,
    output: "test-results/mcts",
  });
});
test("MCTS 评测使用专属环境变量，命令行优先", () => {
  expect(
    mctsOptions(["--depth", "3", "--no-details"], {
      MCTS_DEPTH: "2",
      MCTS_ITERATIONS: "4",
      MCTS_DETAILS: "1",
      MCTS_GAMES: "8",
    }),
  ).toMatchObject({
    details: false,
    budget: { depth: 3, iterations: 4 },
    totalGames: 8,
  });
});

test.each([
  ["琴,琴", "4", "42"],
  ["琴,迪卢克", "2", "42"],
  ["琴", "4", "4294967295"],
  ["琴", "0", "0"],
])("拒绝不完整或重复的赛程 %s %s %s", (characters, games, seed) => {
  expect(() =>
    mctsOptions(
      ["--character", characters, "--games", games, "--seed", seed],
      {},
    ),
  ).toThrow();
});

test("胜率接受两个端点，拒绝越界值和非数字", () => {
  for (const rate of [0, 1]) {
    expect(mctsOptions(["--win-rate", String(rate)], {})?.targetWinRate).toBe(
      rate,
    );
  }
  for (const rate of ["-0.1", "1.01", "NaN"]) {
    expect(() => mctsOptions([], { MCTS_WIN_RATE: rate })).toThrow(
      "--win-rate",
    );
  }
});
