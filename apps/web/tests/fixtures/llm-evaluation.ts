import { sampleMatch } from "@gec/content/mode-simulation";
import {
  createBasicBot,
  type DecisionRequest,
  decideBasic,
} from "@gec/controllers";
import { z } from "zod";
import { languageBot } from "../../application/ai/language";
import {
  type DecisionStat,
  calls as modelCalls,
  summarize,
} from "../../application/ai/llm-statistics";
import type { TextModel } from "../../application/ai/model";
import { styles } from "../../application/ai/presets";
import { workbenchChoices } from "../../application/settings";
import {
  chatCompletion,
  chatEndpoint,
} from "../../infrastructure/chat-completions";
import { latency, playTrial, summarizeGames } from "./evaluation";

const name = z.string().trim().min(1);
const settings = z.object({
  source: z.enum(["mock", "local", "remote"]).default("mock"),
  model: name.optional(),
  base: name.optional(),
  session: z.enum(["independent", "continuous"]).default("independent"),
  context: z.enum(workbenchChoices.context.values).default("auto"),
  style: z.enum(["sport", "business", "defensive"]).default("sport"),
  opponent: z.enum(["basic", "light"]).default("light"),
  "json-mode": z.boolean().default(false),
  "decision-seconds": z.coerce
    .number()
    .int()
    .positive()
    .max(2147483)
    .default(30),
  "timeout-seconds": z.coerce
    .number()
    .int()
    .positive()
    .max(2147483)
    .default(3600),
  "max-decisions": z.coerce.number().int().positive().default(20000),
});

export function modelOptions(raw: unknown) {
  const values = settings.parse(raw);
  const { source, base, model } = values;
  switch (source) {
    case "mock": {
      if (base) throw new Error("模拟模型不使用服务地址");
      return {
        ...values,
        source,
        model: z
          .enum(["basic", "invalid", "mixed"])
          .default("basic")
          .parse(model),
      };
    }
    case "local":
    case "remote": {
      const local = source === "local";
      const address = base ?? (local ? "http://127.0.0.1:11434/v1" : "");
      if (!chatEndpoint(address, local))
        throw new Error("请用 --base 指定本机回环地址或远程 HTTPS 基础地址");
      if (!model) throw new Error("请用 --model 指定模型名称");
      return { ...values, source, base: address, model };
    }
    default:
      return source satisfies never;
  }
}

type Config = ReturnType<typeof modelOptions>;
type Trial = {
  character: string;
  seed: number;
  candidateSeat: number;
  signal?: AbortSignal;
  onDecision?: (stat: DecisionStat) => void;
};
type Message = { role: "user" | "assistant"; content: string };

export async function playLlmGame(config: Config, trial: Trial, key = "") {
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
        styles[config.style],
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
export function llmReport(games: Game[]) {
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
