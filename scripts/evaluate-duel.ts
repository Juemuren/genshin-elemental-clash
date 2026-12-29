import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";

type Runtime = typeof import("@gec/web/evaluation");
type Step = Parameters<
  NonNullable<Parameters<Runtime["evaluate"]>[0]["onProgress"]>
>[0];
type Progress = { character: string; seed: number; candidateSeat: number } & (
  | { event: "starting" | "completed" }
  | ({ event: "playing" } & Step)
);
const characters = ["琴", "迪卢克"];
const seeds = Array.from({ length: 25 }, (_, i) => 100 + i);
const seats = [0, 1];
const totalGames = characters.length * seeds.length * seats.length;
const lightweight = process.env.DUEL_OPPONENT === "light";
const requiredWinRate = 0.75;
const budget = {
  iterations: Number(process.env.DUEL_ITERATIONS ?? 12),
  depth: Number(process.env.DUEL_DEPTH ?? 5),
};

function supervise() {
  const seconds = Number(process.env.DUEL_TIMEOUT_SECONDS ?? 3600);
  const timeout = seconds * 1000;
  if (!Number.isSafeInteger(seconds) || seconds < 1 || timeout > 2_147_483_647)
    throw new Error("DUEL_TIMEOUT_SECONDS 必须是 1 到 2147483 之间的整数");
  mkdirSync("test-results/duel", { recursive: true });
  const directory = mkdtempSync(join("test-results", "duel", "run-"));
  const started = Date.now();
  let updated = started;
  let completed = 0;
  let current: Progress | undefined;
  function report() {
    const now = Date.now();
    const elapsedMs = now - started;
    const waitingMs = now - updated;
    const gameNumber =
      current && current.event !== "completed" ? completed + 1 : completed;
    const row = {
      gameNumber,
      event: "loading",
      ...current,
      elapsedMs,
      waitingMs,
      completed,
      totalGames,
    };
    appendFileSync(
      join(directory, "progress.jsonl"),
      `${JSON.stringify(row)}\n`,
    );
    const prefix = `[${Math.floor(elapsedMs / 1000)}s] 已完成 ${completed}/${totalGames}`;
    if (!current) return console.info(prefix, "正在加载评测模块");
    const done = current.event === "completed";
    const label = `第 ${gameNumber}/${totalGames} 局 · ${current.character} · 种子 ${current.seed} · MCTS 座位 ${current.candidateSeat}`;
    const status = done ? "已结算" : "准备中";
    const detail =
      current.event === "playing"
        ? `第 ${current.round} 轮 · 第 ${current.decisions + 1} 次决策 · 座位 ${current.seat} · ${current.phase} · 等待 ${Math.floor(waitingMs / 1000)}s`
        : status;
    console.info(prefix, label, "·", detail);
  }
  console.info(`单挑整轮时限 ${seconds} 秒，记录目录 ${directory}`);
  report();
  const child = fork(import.meta.filename, [
    "--worker",
    directory,
    String(started + timeout),
  ]);
  child.on("message", (message: Progress) => {
    current = message;
    updated = Date.now();
    if (message.event === "completed") completed++;
    if (message.event !== "playing" || message.decisions === 0) report();
  });
  // 子进程同步搜索时，父进程仍能显示最后一次决策并执行整轮硬时限。
  const heartbeat = setInterval(report, 5000);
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
    clearInterval(heartbeat);
    if (code !== 0 || completed !== totalGames) process.exitCode = 1;
  });
}

if (process.argv[2] === "--worker" && process.send) {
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
  function notify(message: Progress) {
    if (Date.now() >= deadline)
      throw new Error("单挑整轮评测超时，本轮不计入验收");
    process.send?.(message);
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

    const { games, ...report } = await evaluate({
      onStart: (seed, candidateSeat) =>
        notify({ event: "starting", character, seed, candidateSeat }),
      onProgress: (step) => notify({ event: "playing", character, ...step }),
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
      maxDecisions: 20000,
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
}
