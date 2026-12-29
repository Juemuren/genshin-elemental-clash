import * as runtime from "@gec/web/evaluation";
import { afterEach, expect, test, vi } from "vitest";
import { llmEvaluation } from "../../scripts/evaluate-llm";
import {
  llmOptions,
  modelOptions as readOptions,
} from "../../scripts/llm-options";

const { playLlmGame, llmReport } = llmEvaluation(runtime);
const modelOptions = (options: Record<string, string | number>) =>
  readOptions(runtime, options);
const trial = { character: "琴", seed: 42, candidateSeat: 0 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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
      "json-mode": expected.jsonMode,
    });
    expect(modelOptions({ preset, model: "other" }).model).toBe("other");
  },
);
test("拒绝将命名预设与自定义地址、来源或协议混用", () => {
  for (const extra of [
    { base: "https://example.invalid" },
    { source: "local" },
    { "json-mode": true },
  ]) {
    expect(() =>
      readOptions(runtime, { preset: "deepseek", ...extra }),
    ).toThrow("--preset");
  }
  expect(() => modelOptions({ preset: "ollama" })).toThrow("--model");
  expect(modelOptions({ source: "local", model: "installed" })).toMatchObject({
    base: runtime.servicePresets[runtime.defaultLocalPreset].base,
  });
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

test("命令行预设替换环境中的自定义服务，显式来源也可以覆盖环境预设", () => {
  const preset = llmOptions(["--preset", "ollama", "--model", "test"], {
    LLM_SOURCE: "remote",
    LLM_BASE: "https://example.invalid",
    LLM_JSON_MODE: "true",
  });
  const manual = llmOptions(["--source", "remote", "--no-json-mode"], {
    LLM_PRESET: "ollama",
    LLM_BASE: "https://example.invalid",
    LLM_MODEL: "test",
    LLM_JSON_MODE: "1",
  });
  if (!manual || !preset) throw new Error("缺少参数");
  expect(readOptions(runtime, preset.values)).toMatchObject({
    source: "local",
    "json-mode": false,
  });
  expect(readOptions(runtime, manual.values)).toMatchObject({
    source: "remote",
    "json-mode": false,
  });
});

test("无效的生成参数和开关在开局前报错", () => {
  for (const invalid of [
    { effort: "unknown" },
    { temperature: "2.1" },
    { "token-limit": "0" },
    { "token-limit": "1.5" },
  ]) {
    expect(() =>
      readOptions(runtime, { preset: "openai", ...invalid }),
    ).toThrow();
  }
  expect(() =>
    modelOptions({ preset: "ollama", model: "m", effort: "high" }),
  ).toThrow("--effort");
  expect(() => modelOptions({ style: "custom" })).toThrow("--custom-style");
  expect(() => llmOptions([], { LLM_DETAILS: "yes" })).toThrow("LLM_DETAILS");
  expect(() => llmOptions([], { LLM_PROGRESS: "other" })).toThrow("--progress");
});

test("模拟模型换座后分开统计有效决策、唯一操作和全程回退", async () => {
  const mixed = await playLlmGame(
    modelOptions({ model: "mixed", opponent: "light" }),
    trial,
  );
  const invalid = await playLlmGame(
    modelOptions({ model: "invalid", opponent: "light" }),
    { ...trial, candidateSeat: 1 },
  );
  const first = llmReport([mixed]);
  expect(first.model.success).toBeGreaterThan(0);
  expect(first.model.forced).toBeGreaterThan(0);
  expect(first.model.invalid).toBe(Math.floor(first.model.requests / 2));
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
    output: model.requests,
    total: 3 * model.requests,
  });
  expect(JSON.stringify(report)).not.toContain("prompt");
}, 30000);

test("连续会话只沿用本局已接受的回答，独立请求不携带历史", async () => {
  const sizes: number[] = [];
  const secret = "fake-llm-secret";
  const headers: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    sizes.push(body.messages.length);
    headers.push(new Headers(init.headers).get("Authorization") ?? "");
    const content = sizes.length === 1 ? '{"kind":"draw","count":1}' : "{}";
    return Response.json({ choices: [{ message: { content } }] });
  });
  const settings = {
    source: "remote",
    base: "https://example.invalid/v1",
    model: "example",
    opponent: "light",
    context: "minimal",
  };
  for (const session of ["continuous", "continuous", "independent"]) {
    sizes.length = 0;
    const game = await playLlmGame(
      modelOptions({ ...settings, session }),
      trial,
      secret,
    );
    expect(sizes[0]).toBe(1);
    expect(sizes.length).toBeGreaterThan(2);
    expect(new Set(sizes.slice(1))).toEqual(
      new Set([session === "continuous" ? 3 : 1]),
    );
    expect(llmReport([game]).model.success).toBe(1);
    expect(JSON.stringify(game)).not.toContain(secret);
  }
  expect(new Set(headers)).toEqual(new Set([`Bearer ${secret}`]));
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
    source: "local",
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

test("评测开始前拒绝错误来源、缺失的远程密钥和未支持的会话模式", async () => {
  expect(() =>
    modelOptions({
      source: "local",
      model: "m",
      base: "https://example.invalid",
    }),
  ).toThrow();
  expect(() =>
    modelOptions({ source: "remote", model: "m", base: "http://localhost/v1" }),
  ).toThrow();
  expect(() => modelOptions({ session: "unknown" })).toThrow();
  await expect(
    playLlmGame(
      modelOptions({
        source: "remote",
        model: "m",
        base: "https://example.invalid",
      }),
      trial,
    ),
  ).rejects.toThrow("LLM_API_KEY");
});
