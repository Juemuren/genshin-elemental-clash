import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { sampleMatch } from "@gec/content/mode-simulation";
import { createBasicBot, createSearchBot, decideBasic } from "@gec/controllers";
import { requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { planningStatistics } from "../../../application/ai/planning-statistics";
import { evaluate, summarizeGames } from "../../fixtures/evaluation";

const benchmark = import.meta.env.MODE === "duel";
const lightweight = benchmark && process.env.DUEL_OPPONENT === "light";
const requiredWinRate = 0.75;
const budget = benchmark
  ? {
      iterations: Number(process.env.DUEL_ITERATIONS ?? 12),
      depth: Number(process.env.DUEL_DEPTH ?? 5),
    }
  : { iterations: 4, depth: 3 };
const seeds = benchmark ? Array.from({ length: 25 }, (_, i) => i + 100) : [42];
const started = Date.now();
const deadline = Number(process.env.DUEL_DEADLINE ?? started + 3600000);
const directory = process.env.DUEL_DIRECTORY;
const totalGames = seeds.length * 4;
let completed = 0;

function logProgress(event: object) {
  const row = JSON.stringify({
    elapsedMs: Date.now() - started,
    completed,
    totalGames,
    ...event,
  });
  if (directory) appendFileSync(join(directory, "progress.jsonl"), `${row}\n`);
  console.info(row);
}

function counters() {
  return {
    search: 0,
    forced: 0,
    answer: 0,
    unavailable: 0,
    timeout: 0,
    iterations: 0,
    skippedIterations: 0,
    different: 0,
  };
}

function metrics() {
  return { total: counters(), turn: counters(), response: counters() };
}

async function match(
  character: string,
  metricsByTiming: ReturnType<typeof metrics>,
) {
  // 每组只接受一个角色名，按种子重开同一副起手牌并交换策略。
  const characters = [character, character] as const;

  const stats: ReturnType<typeof counters>[] = [];
  const searchStats = planningStatistics();
  const basicStats = planningStatistics();
  let nextProgress = 0;
  const { games, ...report } = await evaluate({
    onProgress: benchmark
      ? (step) => {
          const now = Date.now();
          if (now >= deadline)
            throw new Error("单挑整轮评测超时，本轮不计入验收");
          if (step.decisions && now < nextProgress) return;
          nextProgress = now + 10000;
          logProgress({ event: "playing", character, ...step });
        }
      : undefined,
    onGame: benchmark
      ? (game) => {
          if (directory) {
            const record = JSON.stringify({
              character,
              budget,
              lightweight,
              ...game,
            });
            appendFileSync(join(directory, "games.jsonl"), `${record}\n`);
          }
          completed++;
          logProgress({
            event: "completed",
            character,
            seed: game.seed,
            candidateSeat: game.candidateSeat,
          });
        }
      : undefined,
    mode: "单挑模式",
    setup: {
      座位: characters.map((character, i) => ({ character, local: i === 0 })),
    },
    // 双方可反复回血、补充护盾和重洗弃牌，长局保留到引擎实际结算。
    maxDecisions: 20000,
    seeds,
    seats: [0, 1],
    candidate: () => {
      const counts = counters();
      stats.push(counts);
      return searchStats.measure(
        createSearchBot(
          sampleMatch,
          budget,
          (decision, timing) => {
            for (const row of [
              counts,
              metricsByTiming.total,
              metricsByTiming[timing],
            ]) {
              row[decision.kind]++;
              if (decision.kind === "search") {
                row.iterations += decision.iterations;
                if (decision.incomplete) {
                  expect(decision.iterations).toBeGreaterThan(0);
                  expect(decision.iterations).toBeLessThan(budget.iterations);
                  row.skippedIterations +=
                    budget.iterations - decision.iterations;
                }
                if (decision.different) row.different++;
              }
            }
          },
          searchStats.observe,
        ),
      );
    },
    opponent: () =>
      lightweight
        ? decideBasic
        : basicStats.measure(createBasicBot(sampleMatch, basicStats.observe)),
  });
  expect(games).toHaveLength(seeds.length * 2);
  expect(report.wins + report.draws + report.losses).toBe(games.length);
  const rows = games.map((game, index) => {
    const counts = requireAt(stats, index, "搜索统计");
    const { search, forced, answer, unavailable, timeout } = counts;
    expect(search + forced + answer + unavailable + timeout).toBe(
      game.turn.length + game.response.length,
    );
    expect(search).toBeGreaterThan(0);
    expect(counts.iterations + counts.skippedIterations).toBe(
      search * budget.iterations,
    );
    return {
      ...game,
      character,
      ...counts,
    };
  });
  if (benchmark) {
    const pairs = { bothWins: 0, split: 0, bothLosses: 0, withDraw: 0 };
    for (const seed of seeds) {
      const pair = rows.filter((game) => game.seed === seed);
      expect(pair.map((game) => game.candidateSeat)).toEqual([0, 1]);
      const { wins, draws } = summarizeGames(pair);
      if (draws) pairs.withDraw++;
      else if (wins === 2) pairs.bothWins++;
      else if (wins === 0) pairs.bothLosses++;
      else pairs.split++;
    }
    const details = process.env.DUEL_DETAILS === "1";
    console.info(
      JSON.stringify({
        characters,
        search: searchStats.summary(),
        basic: lightweight ? undefined : basicStats.summary(),
        budget,
        ...report,
        pairs,
        first: score(rows.filter((game) => game.candidateSeat === 0)),
        second: score(rows.filter((game) => game.candidateSeat === 1)),
        rows: details
          ? rows.map(({ turn, response, ...row }) => ({
              ...row,
              turn: turn.length,
              response: response.length,
            }))
          : undefined,
      }),
    );
  }
  return rows;
}

function score(games: Parameters<typeof summarizeGames>[0]) {
  const { count, wins, losses, draws, winRate } = summarizeGames(games);
  return { count, wins, losses, draws, winRate };
}

test(
  "单挑 MCTS 与基础人机使用相同角色、轮换座位并按终局计分",
  async () => {
    const decisions = metrics();
    const rows = await match("琴", decisions);
    if (benchmark) rows.push(...(await match("迪卢克", decisions)));
    const overall = summarizeGames(rows);
    for (const timing of ["total", "turn", "response"] as const) {
      const { search, forced, answer, unavailable, timeout } =
        decisions[timing];
      expect(search + forced + answer + unavailable + timeout).toBe(
        overall[timing].count,
      );
    }
    if (!benchmark) return;
    expect(completed).toBe(totalGames);
    if (Date.now() >= deadline)
      throw new Error("单挑整轮评测超时，本轮不计入验收");
    console.info(
      JSON.stringify({
        budget,
        seeds,
        ...overall,
        requiredWinRate,
        opponent: lightweight ? "light" : "basic",
        accepted: !lightweight && overall.winRate >= requiredWinRate,
        decisions,
        first: score(rows.filter((g) => g.candidateSeat === 0)),
        second: score(rows.filter((g) => g.candidateSeat === 1)),
        byCharacter: Object.fromEntries(
          [...new Set(rows.map((r) => r.character))].map((name) => [
            name,
            score(rows.filter((r) => r.character === name)),
          ]),
        ),
      }),
    );
  },
  benchmark ? Math.max(1, deadline - started) : 30000,
);
