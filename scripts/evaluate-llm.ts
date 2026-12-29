import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  DecisionRequest,
  DecisionStat,
  TextModel,
} from "@gec/web/evaluation";
import {
  decisionProgress,
  type Runtime,
  withEvaluation,
} from "./evaluation.ts";
import { llmOptions, modelOptions } from "./llm-options.ts";

if (import.meta.main) {
  const options = llmOptions(process.argv.slice(2), process.env);
  if (options) {
    process.env.NODE_ENV = "production";
    await withEvaluation((runtime) => run(runtime, options));
  }
}
type Config = ReturnType<typeof modelOptions>;
export function llmEvaluation({
  createBasicBot,
  decideBasic,
  sampleMatch,
  playTrial,
  languageBot,
  chatCompletion,
  styles,
  calls: modelCalls,
  summarize,
  summarizeGames,
  latency,
}: Runtime) {
  type Trial = {
    character: string;
    seed: number;
    candidateSeat: number;
    signal?: AbortSignal;
    onProgress?: Parameters<Runtime["playTrial"]>[0]["onProgress"];
    onDecision?: (stat: DecisionStat) => void;
  };
  type Message = { role: "user" | "assistant"; content: string };

  async function playLlmGame(config: Config, trial: Trial, key = "") {
    const { character, seed, candidateSeat, signal } = trial;
    if (config.source === "remote" && !key.trim())
      throw new Error("远程评测需设置 LLM_API_KEY");
    const rows: DecisionStat[] = [];
    const history: Message[] = [];
    let calls = 0;
    const game = await playTrial({
      mode: "单挑模式",
      setup: { 座位: [true, false].map((local) => ({ character, local })) },
      seed,
      candidateSeat,
      signal,
      onProgress: trial.onProgress,
      maxDecisions: config["max-decisions"],
      opponent: () =>
        config.opponent === "basic" ? createBasicBot(sampleMatch) : decideBasic,
      candidate: () => async (request, abort) => {
        const row: DecisionStat = {
          phase: request.prompt.kind,
          seat: candidateSeat,
          ms: 0,
          outcome: "success",
          attempts: [],
        };
        let received = false;
        let exchange: Message[] = [];
        const model: TextModel = {
          close: () => {},
          generate: async (input, signal, observer) => {
            calls++;
            if (config.source === "mock") {
              observer?.usage({ input: 2, output: 1, total: 3 });
              return mockReply(config.model, request, calls);
            }
            const { text } = await chatCompletion(
              {
                base: config.base,
                local: config.source === "local",
                key,
                model: config.model,
                ...config.parameters,
                jsonMode: config["json-mode"],
                history,
                onReply: () => {
                  received = true;
                },
              },
              input,
              signal,
              observer,
            );
            exchange = [
              { role: "user", content: input.prompt },
              { role: "assistant", content: text },
            ];
            return text;
          },
        };
        const decide = languageBot(
          model,
          (reason) => {
            // 适配器已收到文本但无法解包 action 时，按非法回复统计。
            row.outcome = reason === "failed" && received ? "invalid" : reason;
          },
          config["decision-seconds"] * 1000,
          () => {
            row.outcome = "forced";
          },
          config.style === "custom" ? config.customStyle : styles[config.style],
          config.context,
          row.attempts,
        );
        const start = performance.now();
        const action = await decide(request, abort);
        row.ms = performance.now() - start;
        // 只在本局内保留最近四次通过候选校验的问答。引擎拒绝操作时整局中止。
        if (config.session === "continuous" && row.outcome === "success") {
          history.push(...exchange);
          if (history.length > 8) history.splice(0, 2);
        }
        for (const attempt of row.attempts) delete attempt.debug;
        rows.push(row);
        trial.onDecision?.(row);
        return action;
      },
    });
    return { ...game, character, rows };
  }

  function mockReply(
    model: "basic" | "invalid" | "mixed",
    request: DecisionRequest,
    call: number,
  ) {
    switch (model) {
      case "basic":
        return JSON.stringify(decideBasic(request));
      case "invalid":
        return "{}";
      case "mixed":
        return call % 2 === 0 ? "{}" : JSON.stringify(decideBasic(request));
      default:
        return model satisfies never;
    }
  }

  type Game = Awaited<ReturnType<typeof playLlmGame>>;
  function llmReport(games: Game[]) {
    const outcomes = summarizeGames(games);
    const rows = games.flatMap((game) => game.rows);
    const stats = summarize(rows);
    if (stats.decisions !== outcomes.total.count)
      throw new Error("决策数与对局记录不一致");
    const replies = stats.success + stats.invalid;
    const fallbacks =
      stats.invalid + stats.timeout + stats.failed + stats.unavailable;
    const withModel = games.filter((game) =>
      game.rows.some((row) => row.outcome === "success"),
    );
    return {
      ...outcomes,
      withModel: withModel.length ? summarizeGames(withModel) : null,
      fallbackOnly: games.filter(
        (game) =>
          game.rows.every((row) => row.outcome !== "success") &&
          game.rows.some((row) => row.outcome !== "forced"),
      ).length,
      model: {
        ...stats,
        latency: latency(
          rows.filter((row) => modelCalls(row).length > 0).map((row) => row.ms),
        ),
        fallbacks,
        replies,
        legalRate: replies ? stats.success / replies : null,
      },
    };
  }

  return { playLlmGame, llmReport };
}

async function run(
  runtime: Runtime,
  options: NonNullable<ReturnType<typeof llmOptions>>,
) {
  const { playLlmGame, llmReport } = llmEvaluation(runtime);
  type Game = Awaited<ReturnType<typeof playLlmGame>>;
  const config = modelOptions(runtime, options.values);
  const key = config.source === "remote" ? process.env.LLM_API_KEY?.trim() : "";
  if (config.source === "remote" && !key)
    throw new Error("远程评测需设置 LLM_API_KEY");
  const { characters, totalGames, seed, seedCount, output } = options;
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
    details: options.values.details,
    progress: options.progress,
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
        append("progress.jsonl", { event: "starting", ...trial });
        const game = await playLlmGame(
          config,
          {
            ...trial,
            signal,
            onProgress: decisionProgress(options.progress, (step) => {
              append("progress.jsonl", {
                event: "playing",
                character,
                ...step,
              });
              const round = `第 ${step.round} 轮`;
              console.info(
                options.progress === "round"
                  ? round
                  : `${round} · 决策 ${step.decisions + 1} · ${step.seat + 1} 号位 · ${step.phase}`,
              );
            }),
            onDecision: options.values.details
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
        append("progress.jsonl", { event: "completed", ...trial });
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
