import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { duelSchedule } from "./duel-options.ts";

type Runtime = typeof import("@gec/web/llm-evaluation");
type Game = Awaited<ReturnType<Runtime["playLlmGame"]>>;

const flags = {
  source: "mock（默认）、local 或 remote，远程密钥从 LLM_API_KEY 读取",
  model: "服务模型名称，模拟可选 basic（默认）、invalid 或 mixed",
  base: "Chat Completions 基础地址，本地默认 http://127.0.0.1:11434/v1",
  session: "independent（默认）或 continuous（保留最近四次有效问答）",
  context: "auto（默认）、full、focused、core 或 minimal",
  style: "sport（默认）、business 或 defensive",
  opponent: "light（默认）或 basic",
  character: "角色名，逗号分隔，默认迪卢克",
  seed: "起始种子，默认 42",
  games: "总局数，默认每个角色两局，须能按角色交换座位",
  "decision-seconds": "单次决策时限，默认 30 秒",
  "timeout-seconds": "整轮时限，默认 3600 秒",
  "max-decisions": "单局决策上限，默认 20000",
  output: "结果根目录，默认 test-results/llm",
};
const { values } = parseArgs({
  options: {
    ...Object.fromEntries(
      Object.keys(flags).map((key) => [key, { type: "string" as const }]),
    ),
    "json-mode": { type: "boolean" },
    details: { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.info("pnpm evaluate:llm [选项]");
  for (const [key, desc] of Object.entries(flags))
    console.info(`  --${key.padEnd(18)} ${desc}`);
  console.info("  --details            保存每次决策的耗时和调用结果");
  console.info("  --json-mode          使用 json_object，默认 json_schema");
} else {
  process.env.NODE_ENV = "production";
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    appType: "custom",
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  });
  try {
    const runtime = (await server.ssrLoadModule(
      "@gec/web/llm-evaluation",
    )) as Runtime;
    await run(runtime, values);
  } finally {
    await server.close();
  }
}

async function run(
  { modelOptions, playLlmGame, llmReport }: Runtime,
  options: Record<string, string | boolean | undefined>,
) {
  const config = modelOptions(options);
  const key = config.source === "remote" ? process.env.LLM_API_KEY?.trim() : "";
  if (config.source === "remote" && !key)
    throw new Error("远程评测需设置 LLM_API_KEY");
  const { characters, totalGames, seed, seedCount } = duelSchedule(
    String(options.character ?? "迪卢克"),
    options.games === undefined ? undefined : String(options.games),
    String(options.seed ?? 42),
  );
  const output = String(options.output ?? "test-results/llm").trim();
  if (!output) throw new Error("--output 不能为空");
  mkdirSync(output, { recursive: true });
  const directory = mkdtempSync(join(output, "run-"));
  console.info(`评测目录 ${directory}`);
  const append = (name: string, data: unknown) =>
    appendFileSync(join(directory, name), `${JSON.stringify(data)}\n`);
  const save = (name: string, data: unknown) =>
    writeFileSync(join(directory, name), `${JSON.stringify(data, null, 2)}\n`);
  save("config.json", {
    ...config,
    characters,
    totalGames,
    seed,
    seedCount,
    details: !!options.details,
  });
  const signal = AbortSignal.timeout(config["timeout-seconds"] * 1000);
  const games: Game[] = [];
  for (const character of characters) {
    for (let i = 0; i < seedCount; i++) {
      for (const candidateSeat of [0, 1]) {
        const trial = { character, seed: seed + i, candidateSeat };
        console.info(
          `[${games.length + 1}/${totalGames}] ${character} 种子 ${trial.seed} · LLM ${candidateSeat + 1} 号位`,
        );
        let decision = 0;
        const game = await playLlmGame(
          config,
          {
            ...trial,
            signal,
            onDecision: options.details
              ? ({ phase, ms, outcome, attempts }) => {
                  append("decisions.jsonl", {
                    ...trial,
                    decision: ++decision,
                    phase,
                    ms,
                    outcome,
                    attempts: attempts.map(({ detail, status, usage }) => ({
                      detail,
                      status,
                      usage,
                    })),
                  });
                }
              : undefined,
          },
          key,
        );
        const report = llmReport([game]);
        const record = {
          ...trial,
          team: game.team,
          winner: game.winner ?? null,
          ...report,
        };
        append("games.jsonl", record);
        games.push(game);
        console.info(
          `模型决策 ${report.model.success}，回退 ${report.model.fallbacks}，唯一操作 ${report.model.forced}`,
        );
      }
    }
  }
  const total = llmReport(games);
  save("report.json", {
    total,
    byCharacter: characters.map((character) => ({
      character,
      ...llmReport(games.filter((g) => g.character === character)),
    })),
    bySeat: [0, 1].map((candidateSeat) => ({
      candidateSeat,
      ...llmReport(games.filter((g) => g.candidateSeat === candidateSeat)),
    })),
  });
  console.info(
    `共 ${total.count} 局，${total.wins} 胜 ${total.draws} 平 ${total.losses} 负，胜率 ${(total.winRate * 100).toFixed(1)}%，全程回退 ${total.fallbackOnly} 局`,
  );
  const { model } = total;
  const rate =
    model.legalRate === null
      ? "无回复"
      : `${(100 * model.legalRate).toFixed(1)}%`;
  console.info(
    `调用 ${model.requests} 次，回复合法率 ${rate}，超时 ${model.timeout} 次，回退 ${model.fallbacks} 次`,
  );
  console.info(
    `调用模型的决策耗时中位数 ${model.latency.medianMs?.toFixed(1) ?? "-"} ms，P95 ${model.latency.p95Ms?.toFixed(1) ?? "-"} ms，输入 / 输出 Token ${model.usage.input ?? "-"} / ${model.usage.output ?? "-"}`,
  );
}
