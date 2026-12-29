import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

import { duelOptions } from "./duel-options.ts";

type Runtime = typeof import("@gec/web/evaluation");
type Step = Parameters<
  NonNullable<Parameters<Runtime["evaluate"]>[0]["onProgress"]>
>[0];
type Progress = { character: string; seed: number; candidateSeat: number } & (
  | { event: "starting" | "completed" }
  | ({ event: "playing" } & Step)
);

const worker = process.argv[2] === "--worker" && !!process.send;
const args = process.argv.slice(worker ? 5 : 2);
const config = duelOptions(args, process.env);
if (!config) process.exit(0);
const {
  characters,
  totalGames,
  seed,
  seedCount,
  targetWinRate,
  budget,
  lightweight,
  progress,
  details,
  seconds,
  output,
  maxDecisions,
} = config;
const requiredWinRate = 0.75;
const seats = [0, 1];

function supervise() {
  const timeout = seconds * 1000;
  mkdirSync(output, { recursive: true });
  const directory = mkdtempSync(join(output, "run-"));
  const started = Date.now();

  let completed = 0;
  console.info(`单挑 ${totalGames} 局 · 限时 ${seconds}s · ${directory}`);
  const child = fork(import.meta.filename, [
    "--worker",
    directory,
    String(started + timeout),
    ...args,
  ]);
  child.on("message", (message: Progress) => {
    const gameNumber = completed + 1;
    if (message.event === "completed") completed++;
    const row = {
      gameNumber,
      ...message,
      elapsedMs: Date.now() - started,
      completed,
      totalGames,
    };
    appendFileSync(
      join(directory, "progress.jsonl"),
      `${JSON.stringify(row)}\n`,
    );
    const prefix = `[${gameNumber}/${totalGames}]`;
    if (message.event === "starting") {
      console.info(
        prefix,
        message.character,
        `种子 ${message.seed} · MCTS ${message.candidateSeat === 0 ? "先手" : "后手"}`,
      );
    } else if (message.event === "playing") {
      const round = `第 ${message.round} 轮`;
      if (progress === "round") console.info(prefix, round);
      else
        console.info(
          prefix,
          round,
          `决策 ${message.decisions + 1} · 座位 ${message.seat} · ${message.phase}`,
        );
    }
  });
  const limit = setTimeout(
    () => {
      child.kill("SIGKILL");
      console.error(
        `单挑整轮超时，已完成对局保存在 ${directory}，本轮不计入验收。`,
      );
      process.exitCode = 1;
    },
    Math.max(1, started + timeout - Date.now()),
  );
  child.once("close", (code) => {
    clearTimeout(limit);

    if (code !== 0 || completed !== totalGames) process.exitCode = 1;
  });
}

if (worker) {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  try {
    const runtime = (await server.ssrLoadModule(
      "@gec/web/evaluation",
    )) as Runtime;
    const directory = process.argv[3];
    assert(directory);
    await run(runtime, directory, Number(process.argv[4]));
  } finally {
    await server.close();
  }
} else supervise();

async function run(
  {
    evaluate,
    summarizeGames,
    createBasicBot,
    createSearchBot,
    decideBasic,
    sampleMatch,
    planningStatistics,
  }: Runtime,
  directory: string,
  deadline: number,
) {
  let completed = 0;
  const seeds = Array.from({ length: seedCount }, (_, i) => seed + i);
  function notify(message: Progress) {
    if (Date.now() >= deadline)
      throw new Error("单挑整轮评测超时，本轮不计入验收");
    process.send?.(message);
  }
  function saveReport(report: object) {
    appendFileSync(
      join(directory, "reports.jsonl"),
      `${JSON.stringify(report)}\n`,
    );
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

    let lastRound: number | undefined;
    const { games, ...report } = await evaluate({
      onStart: (seed, candidateSeat) => {
        lastRound = undefined;
        notify({ event: "starting", character, seed, candidateSeat });
      },
      onProgress:
        progress === "game"
          ? undefined
          : (step) => {
              if (progress === "round" && step.round === lastRound) return;
              lastRound = step.round;
              notify({ event: "playing", character, ...step });
            },
      onGame: (game) => {
        const record = JSON.stringify({
          character,
          budget,
          lightweight,
          ...game,
        });
        appendFileSync(join(directory, "games.jsonl"), `${record}\n`);
        completed++;
        notify({
          event: "completed",
          character,
          seed: game.seed,
          candidateSeat: game.candidateSeat,
        });
      },
      mode: "单挑模式",
      setup: {
        座位: characters.map((character, i) => ({ character, local: i === 0 })),
      },
      // 双方可反复回血、补充护盾和重洗弃牌，长局保留到引擎实际结算。
      maxDecisions,
      seeds,
      seats,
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
                    assert(decision.iterations > 0);
                    assert(decision.iterations < budget.iterations);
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
    assert.equal(games.length, seeds.length * seats.length);
    assert.equal(report.wins + report.draws + report.losses, games.length);
    const rows = games.map((game, index) => {
      const counts = stats[index];
      assert(counts, "缺少搜索统计");
      const { search, forced, answer, unavailable, timeout } = counts;
      assert.equal(
        search + forced + answer + unavailable + timeout,
        game.turn.length + game.response.length,
      );
      assert(search > 0);
      assert.equal(
        counts.iterations + counts.skippedIterations,
        search * budget.iterations,
      );
      return {
        ...game,
        character,
        ...counts,
      };
    });
    const pairs = { bothWins: 0, split: 0, bothLosses: 0, withDraw: 0 };
    for (const seed of seeds) {
      const pair = rows.filter((game) => game.seed === seed);
      assert.deepEqual(
        pair.map((game) => game.candidateSeat),
        seats,
      );
      const { wins, draws } = summarizeGames(pair);
      if (draws) pairs.withDraw++;
      else if (wins === 2) pairs.bothWins++;
      else if (wins === 0) pairs.bothLosses++;
      else pairs.split++;
    }

    saveReport({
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
    });
    return rows;
  }

  function score(games: Parameters<typeof summarizeGames>[0]) {
    const { count, wins, losses, draws, winRate } = summarizeGames(games);
    return { count, wins, losses, draws, winRate };
  }

  const rows: Awaited<ReturnType<typeof match>> = [];
  const decisions = metrics();
  for (const character of characters)
    rows.push(...(await match(character, decisions)));
  const overall = summarizeGames(rows);
  for (const timing of ["total", "turn", "response"] as const) {
    const { search, forced, answer, unavailable, timeout } = decisions[timing];
    assert.equal(
      search + forced + answer + unavailable + timeout,
      overall[timing].count,
    );
  }

  assert.equal(completed, totalGames);
  if (Date.now() >= deadline)
    throw new Error("单挑整轮评测超时，本轮不计入验收");
  const targetMet = overall.winRate >= targetWinRate;
  const accepted = !lightweight && overall.winRate >= requiredWinRate;
  saveReport({
    budget,
    seeds,
    ...overall,
    targetWinRate,
    requiredWinRate,
    targetMet,
    maxDecisions,
    opponent: lightweight ? "light" : "basic",
    accepted,
    decisions,
    first: score(rows.filter((g) => g.candidateSeat === 0)),
    second: score(rows.filter((g) => g.candidateSeat === 1)),
    byCharacter: Object.fromEntries(
      [...new Set(rows.map((r) => r.character))].map((name) => [
        name,
        score(rows.filter((r) => r.character === name)),
      ]),
    ),
  });
  const verdict = accepted ? "通过" : "未通过";
  const targetLabel = targetMet ? " · 达到自定目标" : " · 未达到自定目标";
  const target = targetWinRate === requiredWinRate ? "" : targetLabel;
  console.info(
    `MCTS ${overall.wins} 胜 ${overall.draws} 平 ${overall.losses} 负 · 胜率 ${(overall.winRate * 100).toFixed(1)}% · ${lightweight ? "轻量对照" : verdict}${target}`,
  );
}
