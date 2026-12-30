import * as runtime from "@gec/web/evaluation";
import { afterEach, expect, test, vi } from "vitest";
import { llmEvaluation } from "../../scripts/evaluate-llm";
import {
  llmOptions,
  modelOptions as readOptions,
} from "../../scripts/llm-options";

const { playLlmGame, llmReport } = llmEvaluation({
  ...runtime,
  createBasicBot: () => runtime.decideBasic,
});
function modelOptions(options: Partial<Record<string, string | number>>) {
  const parsed = llmOptions(
    Object.entries(options).map(([key, value]) => `--${key}=${value}`),
  );
  if (!parsed) throw new Error("缺少评测选项");
  return readOptions(runtime, parsed.values);
}
const trial = { character: "琴", seed: 42, candidateSeat: 0 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each(["basic", "light"])("对局使用 %s 对手", async (opponent) => {
  const basic = vi.fn(runtime.decideBasic);
  const evaluation = llmEvaluation({
    ...runtime,
    createBasicBot: () => basic,
    playTrial: async (trial) => {
      expect(trial.opponent()).toBe(
        opponent === "basic" ? basic : runtime.decideBasic,
      );
      throw new Error("已检查对手");
    },
  });
  const args = llmOptions(["--preset", "ollama", "--model", "example"], {
    LLM_OPPONENT: opponent,
  });
  if (!args) throw new Error("缺少评测选项");
  await expect(
    evaluation.playLlmGame(readOptions(runtime, args.values), trial),
  ).rejects.toThrow("已检查对手");
});

test.each(["ollama", "deepseek", "openai"] as const)(
  "命令行和工作台共用 %s 的来源、地址、默认模型和输出格式",
  (preset) => {
    const expected = runtime.servicePresets[preset];
    const args = llmOptions([
      "--preset",
      preset,
      ...(expected.model ? [] : ["--model", "installed"]),
    ]);
    if (!args) throw new Error("缺少评测选项");
    expect(readOptions(runtime, args.values)).toMatchObject({
      preset,
      source: expected.source,
      base: expected.base,
      model: expected.model || "installed",
      responseFormat: expected.jsonMode ? "json_object" : "json_schema",
    });
    expect(modelOptions({ preset, model: "other" }).model).toBe("other");
  },
);
test("拒绝将命名预设与自定义地址或协议混用", () => {
  for (const extra of [
    { base: "https://example.invalid" },
    { "response-format": "json_object" },
  ]) {
    expect(() => modelOptions({ preset: "deepseek", ...extra })).toThrow(
      "--preset",
    );
  }
  expect(() => modelOptions({ preset: "ollama" })).toThrow("--model");
  expect(() => modelOptions({})).toThrow("--preset");
  expect(modelOptions({ preset: "openai" }).opponent).toBe("basic");
  expect(() => modelOptions({ preset: "openai", opponent: "mcts" })).toThrow(
    "--opponent",
  );
});
test.each([
  ["openai", "max_completion_tokens", "json_schema"],
  ["deepseek", "max_tokens", "json_object"],
] as const)(
  "环境配置与命令行覆盖实际应用到 %s 请求",
  async (preset, field, format) => {
    const args = llmOptions(
      ["--temperature", "0", "--no-details", "--custom-style", "优先保存手牌"],
      {
        LLM_PRESET: preset,
        LLM_TEMPERATURE: "1",
        LLM_TOKEN_LIMIT: "321",
        LLM_EFFORT: "disabled",
        LLM_DETAILS: "true",
        LLM_STYLE: "sport",
        LLM_CONTEXT: "minimal",
        LLM_PROGRESS: "round",
        LLM_CHARACTER: "迪卢克",
        LLM_SEED: "42",
        LLM_GAMES: "4",
        LLM_API_KEY: "secret-test-key",
      },
    );
    if (!args) throw new Error("缺少参数");
    expect(args).toMatchObject({
      values: { details: false },
      progress: "round",
      characters: ["迪卢克"],
      seed: 42,
      totalGames: 4,
    });
    expect(JSON.stringify(args)).not.toContain("secret-test-key");
    const config = readOptions(runtime, args.values);
    const send = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ choices: [{ message: { content: "{}" } }] }),
    );
    vi.stubGlobal("fetch", send);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await playLlmGame(
      config,
      { ...trial, character: "迪卢克" },
      "secret-test-key",
    );
    const first = send.mock.calls[0];
    if (!first) throw new Error("未发送请求");
    expect(JSON.parse(String(first[1].body))).toMatchObject({
      temperature: 0,
      reasoning_effort: "none",
      [field]: 321,
      response_format: { type: format },
      messages: [
        { role: "user", content: expect.stringContaining("优先保存手牌") },
      ],
    });
  },
  10000,
);

test("命令行预设替换环境中的自定义服务，显式地址覆盖环境预设", () => {
  const preset = llmOptions(["--preset", "ollama", "--model", "test"], {
    LLM_BASE: "https://example.invalid",
    LLM_RESPONSE_FORMAT: "json_object",
  });
  const manual = llmOptions(
    ["--base", "https://example.invalid", "--response-format", "json_object"],
    {
      LLM_PRESET: "ollama",
      LLM_MODEL: "test",
    },
  );
  if (!manual || !preset) throw new Error("缺少参数");
  expect(readOptions(runtime, preset.values)).toMatchObject({
    source: "local",
    responseFormat: "json_schema",
  });
  expect(readOptions(runtime, manual.values)).toMatchObject({
    source: "remote",
    responseFormat: "json_object",
  });
});

test("无效的生成参数和开关在开局前报错", () => {
  for (const invalid of [
    { effort: "unknown" },
    { temperature: "2.1" },
    { "token-limit": "0" },
    { "token-limit": "1.5" },
  ]) {
    expect(() => modelOptions({ preset: "openai", ...invalid })).toThrow();
  }
  expect(() =>
    modelOptions({ preset: "ollama", model: "m", effort: "high" }),
  ).toThrow("--effort");
  expect(() => modelOptions({ style: "custom" })).toThrow("--style");
  expect(() => llmOptions([], { LLM_DETAILS: "yes" })).toThrow("LLM_DETAILS");
  expect(() => llmOptions([], { LLM_PROGRESS: "other" })).toThrow("--progress");
});

test("模拟模型换座后分开统计有效决策、唯一操作和全程回退", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const sizes: number[] = [];
  const histories: string[][] = [];
  const headers: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { messages, response_format } = JSON.parse(String(init.body));
    sizes.push(messages.length);
    const prompt: string = messages[0].content;
    const history = prompt.match(/^```jsonl\n([\s\S]*?)\n```$/m)?.[1];
    histories.push(
      history ? history.split("\n").map((line) => JSON.parse(line).source) : [],
    );
    headers.push(new Headers(init.headers).get("Authorization") ?? "");
    const action = sizes.length === 1 ? { kind: "draw", count: 1 } : {};
    const content = JSON.stringify(
      response_format.json_schema.schema.properties?.action
        ? { action }
        : action,
    );
    return Response.json({
      choices: [{ message: { content } }],
      usage: {
        prompt_tokens: 2,
        prompt_cache_hit_tokens: 1,
        completion_tokens: 1,
        total_tokens: 3,
      },
    });
  });
  const config = modelOptions({
    base: "https://example.invalid/v1",
    model: "example",
    context: "minimal",
  });
  const mixed = await playLlmGame(config, trial, "secret");
  const boundary = histories.length;
  const invalid = await playLlmGame(
    config,
    { ...trial, candidateSeat: 1 },
    "secret",
  );
  expect(new Set(sizes)).toEqual(new Set([1]));
  expect(warn).not.toHaveBeenCalled();
  expect(histories[0]).toEqual([]);
  expect(histories[1]).toContain("success");
  expect(Math.max(...histories.map((history) => history.length))).toBe(8);
  // 后手第一次调用模型前可能已经执行过唯一操作，只允许带入本局的这些记录。
  const firstCall = invalid.rows.findIndex((row) => row.attempts.length);
  expect(histories[boundary]).toEqual(
    invalid.rows.slice(0, firstCall).map((row) => row.outcome),
  );
  expect(histories.slice(boundary).flat()).not.toContain("success");
  expect(new Set(headers)).toEqual(new Set(["Bearer secret"]));
  expect(JSON.stringify(mixed)).not.toContain("secret");
  const first = llmReport([mixed]);
  expect(first.model.success).toBeGreaterThan(0);
  expect(first.model.forced).toBeGreaterThan(0);
  expect(first.model.invalid).toBe(first.model.requests - 1);
  const fallback = llmReport([invalid]);
  expect(fallback).toMatchObject({
    fallbackOnly: 1,
    withModel: null,
    model: { success: 0, legalRate: 0 },
  });
  const report = llmReport([mixed, invalid]);
  const { model } = report;
  expect(report.withModel?.count).toBe(1);
  expect(report.wins + report.draws + report.losses).toBe(2);
  expect(model.decisions).toBe(model.success + model.fallbacks + model.forced);
  expect(model.latency.count).toBe(model.requests);
  expect(model.latency.p95Ms).toBeGreaterThanOrEqual(
    model.latency.medianMs ?? 0,
  );
  expect(model.legalRate).toBe(model.success / model.requests);
  expect(model.usage).toMatchObject({
    input: 2 * model.requests,
    cachedInput: model.requests,
    output: model.requests,
    total: 3 * model.requests,
  });
  expect(JSON.stringify(report)).not.toContain("prompt");
}, 30000);

test("本地超时、请求失败和非法回复分别计数，未收到回复不计入合法率分母", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const send = vi
    .fn(async () =>
      Response.json({ choices: [{ message: { content: "{}" } }] }),
    )
    .mockImplementationOnce(() => new Promise<Response>(() => {}))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", send);
  const config = modelOptions({
    preset: "ollama",
    model: "example",
    "decision-seconds": 1,
    context: "minimal",
  });
  const game = await playLlmGame(config, { ...trial, character: "迪卢克" });
  const { model } = llmReport([game]);
  expect(model.timeout).toBe(1);
  expect(model.failed).toBe(1);
  expect(model.replies).toBe(model.requests - 2);
  expect(model.legalRate).toBe(0);
  expect(model.usage.input).toBeUndefined();
}, 10000);

test("评测前拒绝非安全地址和缺失的远程密钥", async () => {
  expect(() =>
    modelOptions({ base: "http://example.invalid", model: "m" }),
  ).toThrow("--base");
  expect(modelOptions({ base: "http://localhost/v1", model: "m" }).source).toBe(
    "local",
  );
  await expect(
    playLlmGame(
      modelOptions({
        model: "m",
        base: "https://example.invalid",
      }),
      trial,
    ),
  ).rejects.toThrow("LLM_API_KEY");
});
