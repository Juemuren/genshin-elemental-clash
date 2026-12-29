import { afterEach, expect, test, vi } from "vitest";
import {
  llmReport,
  modelOptions,
  playLlmGame,
} from "../../fixtures/llm-evaluation";

const trial = { character: "琴", seed: 42, candidateSeat: 0 };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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
