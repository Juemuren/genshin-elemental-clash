import { decideBasic, languageDecision } from "@gec/controllers";
import Ajv from "ajv";
import { beforeEach, expect, test, vi } from "vitest";
import { createLlmRuntime } from "../../../src/application/ai/llm-runtime";
import {
  type DecisionStat,
  summarize,
} from "../../../src/application/ai/llm-statistics";
import type { TextModel } from "../../../src/application/ai/model";
import { battleStyles } from "../../../src/application/ai/presets";
import { captureLlmInfo, draw, model, valid } from "./fixtures";

beforeEach(() => {
  captureLlmInfo();
});

const validator = new Ajv();

test("后到的旧模型必须释放，不能覆盖新的提供方", async () => {
  const runtime = createLlmRuntime();
  const old = Promise.withResolvers<TextModel>();
  const first = model(async () => valid);
  const next = model(async () => valid);
  const pending = runtime.prepare(
    { availability: async () => "available", open: () => old.promise },
    true,
  );
  await runtime.prepare({
    availability: async () => "available",
    open: async () => next,
  });
  old.resolve(first);
  await pending;
  expect(first.close).toHaveBeenCalledOnce();
  expect(runtime.state.getState().kind).toBe("ready");
  runtime.stop();
  expect(next.close).toHaveBeenCalledOnce();
});

test("下载需要主动确认，取消后忽略晚到的进度并关闭模型", async () => {
  const runtime = createLlmRuntime();
  const pending = Promise.withResolvers<TextModel>();
  const loaded = model(async () => valid);
  const open = vi.fn(
    (_signal: AbortSignal, progress: (fraction: number) => void) => {
      progress(0.25);
      return pending.promise;
    },
  );
  const provider = { availability: async () => "downloadable" as const, open };
  await runtime.prepare(provider);
  expect(open).not.toHaveBeenCalled();
  const task = runtime.prepare(provider, true);
  expect(runtime.state.getState()).toEqual({ kind: "loading", progress: 25 });
  runtime.cancel();
  open.mock.calls[0]?.[1](1);
  pending.resolve(loaded);
  await task;
  expect(runtime.state.getState()).toEqual({ kind: "cancelled" });
  expect(loaded.close).toHaveBeenCalledOnce();
});

test("准备模型不消耗测试请求，手动测试独立于对战风格", async () => {
  const runtime = createLlmRuntime();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  expect(generate).not.toHaveBeenCalled();
  runtime.setProfile({
    memory: true,
    context: "minimal",
    battleStyle: "business",
    customBattleStyle: "",
    testPrompt: "",
    chat: false,
    chatStyle: "friendly",
    customChatStyle: "",
    testSchema: "",
  });
  await runtime.test({ prompt: "测试" }, new AbortController().signal);
  expect(generate.mock.calls[0]?.[0]).toEqual({ prompt: "测试" });
  await runtime.decide(await draw());
  expect(generate.mock.calls[1]?.[0].prompt).toContain(battleStyles.business);
  expect(generate.mock.calls[1]?.[0].prompt).not.toContain("## 游戏规则");
  runtime.stop();
});

test("在推理时关闭功能会中断副本并由基础人机接替", async () => {
  const runtime = createLlmRuntime();
  const started = Promise.withResolvers<AbortSignal>();
  const session = model(
    vi.fn<TextModel["generate"]>().mockImplementation((_, signal) => {
      started.resolve(signal);
      return new Promise(() => {});
    }),
  );
  await runtime.prepare({
    availability: async () => "available",
    open: async () => session,
  });
  const request = await draw();
  const pending = runtime.decide(request);
  const signal = await started.promise;
  runtime.stop();
  await expect(pending).resolves.toEqual(decideBasic(request));
  expect(signal.aborted).toBe(true);
  expect(session.close).toHaveBeenCalledOnce();
});

test("聊天只随已执行的合法决策发送一次，且独立于对局记忆", async () => {
  const request = await draw();
  const runtime = createLlmRuntime();
  const send = vi.fn();
  const reply = { kind: "draw", count: 1, chat: " 好牌！ " };
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce(JSON.stringify(reply))
    .mockResolvedValueOnce(JSON.stringify({ ...reply, count: 99 }))
    .mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  const bot = runtime.controllerFor([], send);
  try {
    const plain = languageDecision(request);
    if (plain.kind === "forced") throw new Error("缺少选项");
    expect(plain.resolve(JSON.stringify(reply))).toBeUndefined();
    expect(validator.validate(plain.schema, reply)).toBe(false);
    runtime.setProfile({
      memory: false,
      context: "minimal",
      battleStyle: "sport",
      customBattleStyle: "",
      chat: true,
      chatStyle: "custom",
      customChatStyle: "用七言诗交流",
      testPrompt: "",
      testSchema: "",
    });
    const action = await bot(request);
    const generation = generate.mock.calls[0]?.[0];
    expect(generation?.prompt).toContain("用七言诗交流");
    if (!generation?.schema) throw new Error("缺少约束");
    expect(validator.validate(generation.schema, reply)).toBe(true);
    expect(validator.validate(generation.schema, JSON.parse(valid))).toBe(true);
    expect(action).toEqual(JSON.parse(valid));
    expect(send).not.toHaveBeenCalled();
    bot.applied(request, action, request.state);
    bot.applied(request, action, request.state);
    expect(send).toHaveBeenCalledWith(request.state.seat, "好牌！");
    for (let i = 0; i < 2; i++)
      bot.applied(request, await bot(request), request.state);
    expect(send).toHaveBeenCalledTimes(1);
  } finally {
    runtime.stop();
  }
});

test("回退记录实际操作，关闭对局记忆仍复用固定资料，重新开启不带入旧记录", async () => {
  const request = await draw();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce("bad-reply")
    .mockResolvedValue(valid);
  const runtime = createLlmRuntime();
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  const bot = runtime.controllerFor([]);
  const profile = {
    context: "minimal",
    battleStyle: "sport",
    customBattleStyle: "",
    testPrompt: "",
    chat: false,
    chatStyle: "friendly",
    customChatStyle: "",
    testSchema: "",
  } as const;
  try {
    const action = await bot(request);
    bot.applied(request, action, request.state);
    await bot(request);
    const summary = generate.mock.calls[1]?.[0].context?.history;
    expect(summary).toContain(JSON.stringify(action));
    expect(summary).toContain('"source":"invalid"');
    expect(summary).not.toContain("bad-reply");
    runtime.setProfile({ ...profile, memory: false });
    const second = await bot(request);
    bot.applied(request, second, request.state);
    await bot(request);
    const fixed = generate.mock.calls[2]?.[0].context;
    expect(fixed?.knowledge).toContain("## 输出格式");
    expect(fixed?.history).toBe("");
    expect(generate.mock.calls[3]?.[0].context).toEqual(fixed);
    runtime.setProfile({ ...profile, memory: true });
    await bot(request);
    expect(generate.mock.calls[4]?.[0].context).toEqual(fixed);
  } finally {
    runtime.stop();
  }
});

test("按局隔离统计，唯一操作、模型未就绪和主动取消不计入模型决策成功率", async () => {
  const runtime = createLlmRuntime();
  const rows: DecisionStat[] = [];
  const decide = runtime.controllerFor(rows);
  const request = await draw();
  await decide(request);
  const started = Promise.withResolvers<void>();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(new DOMException("too long", "QuotaExceededError"))
    .mockResolvedValueOnce(valid)
    .mockResolvedValueOnce("invalid")
    .mockImplementationOnce(async (_, signal) => {
      started.resolve();
      return new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason)),
      );
    })
    .mockResolvedValue(valid);
  await runtime.prepare({
    availability: async () => "available",
    open: async () => model(generate),
  });
  await decide({ ...request, offers: [request.offers[0]] });
  await decide(request);
  await decide(request);
  const task = new AbortController();
  const pending = decide(request, task.signal);
  await started.promise;
  task.abort();
  await expect(pending).rejects.toBeDefined();
  await runtime.controllerFor([])(request);
  expect(rows.map((r) => r.outcome)).toEqual([
    "unavailable",
    "forced",
    "success",
    "invalid",
    "cancelled",
  ]);
  expect(rows[2]?.attempts.map((a) => a.status)).toEqual(["overflow", "sent"]);
  expect(rows[3]?.attempts.at(-1)?.debug?.error).toBeTruthy();
  expect(summarize(rows)).toMatchObject({
    decisions: 4,
    requests: 4,
    forced: 1,
    cancelled: 1,
    success: 1,
    invalid: 1,
    attempted: 2,
    missing: 4,
    usage: { total: undefined },
  });
  runtime.stop();
});

test("开发日志区分唯一操作、模型决策与无效操作回退", async () => {
  const runtime = createLlmRuntime();
  const request = await draw();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValueOnce(valid)
    .mockResolvedValue("invalid");
  const log = vi.mocked(console.info);
  try {
    await runtime.prepare({
      availability: async () => "available",
      open: async () => model(generate),
    });
    await runtime.decide({ ...request, offers: [request.offers[0]] });
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining("唯一操作"));
    await runtime.decide(request);
    expect(log).toHaveBeenLastCalledWith(expect.stringContaining("· LLM ·"));
    expect(await runtime.decide(request)).toEqual(decideBasic(request));
    expect(log).toHaveBeenLastCalledWith(
      expect.stringContaining("基础人机回退（无效操作）"),
    );
  } finally {
    runtime.stop();
  }
});
