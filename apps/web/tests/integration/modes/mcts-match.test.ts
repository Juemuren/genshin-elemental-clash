import { sampleMatch } from "@gec/content/mode-simulation";
import { createBasicBot, createSearchBot } from "@gec/controllers";
import { expect, test } from "vitest";
import { evaluate } from "../../fixtures/evaluation";

test("单挑 MCTS 与基础人机使用相同角色、轮换座位并按终局计分", async () => {
  const searches: number[] = [];
  const { games, wins, draws, losses } = await evaluate({
    mode: "单挑模式",
    setup: {
      座位: [
        { character: "琴", local: true },
        { character: "琴", local: false },
      ],
    },
    maxDecisions: 20000,
    seeds: [42],
    seats: [0, 1],
    candidate: () => {
      const index = searches.push(0) - 1;
      return createSearchBot(
        sampleMatch,
        { iterations: 4, depth: 3 },
        (decision) => {
          if (decision.kind === "search")
            searches[index] = (searches[index] ?? 0) + 1;
        },
      );
    },
    opponent: () => createBasicBot(sampleMatch),
  });
  expect(games.map((game) => game.candidateSeat)).toEqual([0, 1]);
  expect(searches).toHaveLength(2);
  for (const count of searches) expect(count).toBeGreaterThan(0);
  expect(wins + draws + losses).toBe(2);
}, 30000);
