import {
  type DecisionRequest,
  decideBasic,
  human,
  languageDecision,
} from "@gec/controllers";
import { expect, test, vi } from "vitest";
import { languageBot, verifyModel } from "../../../application/ai/language";
import type { TextModel } from "../../../application/ai/model";
import { createRuntime } from "../../../application/ai/runtime";
import { createExecution } from "../../../application/execution";
import { browserModel } from "../../../infrastructure/prompt-api";
import { playTrial } from "../../fixtures/evaluation";

const setup = {
  座位: [
    { character: "琴", local: true },
    { character: "迪卢克", local: false },
  ],
};
async function draw() {
  const match = createExecution("单挑模式", setup);
  const { state } = await match.engine.start(42);
  const request = match.request(state, 0);
  if (!request) throw new Error("应当等待摸牌");
  return request;
}

function model(generate: TextModel["generate"]) {
  return { generate, close: vi.fn() };
}
const valid = '{"choice":1,"cards":[]}';

test("模型收到本座位中文局面且只能选本次候选，唯一操作无需推理", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  const decide = languageBot(model(generate), fallback);
  expect(await decide(request)).toEqual(request.offers[1]?.action);
  const prompt = generate.mock.calls[0]?.[0].prompt;
  expect(prompt).toContain("手牌");
  expect(prompt).toContain(request.state.player.hand[0]?.kind);
  expect(prompt).not.toContain("instanceId");
  expect(prompt).not.toContain("seed");
  await decide({ ...request, offers: [request.offers[0]] });
  expect(generate).toHaveBeenCalledTimes(1);
  expect(fallback).not.toHaveBeenCalled();
});

test("选牌不能跨分配组、重复、缺失或伪造非候选牌", async () => {
  const request = await draw();
  const offer = {
    key: "confirm",
    label: { kind: "confirmCardSelection" },
    action: { kind: "answer", option: "confirm", cards: [] },
    selection: {
      count: 4,
      cards: [1, 2, 3, 4],
      distribution: {
        source: "top",
        groupBy: "颜色",
        lanes: [
          { zone: "牌堆", count: 2 },
          { zone: "牌堆", count: 2 },
        ],
      },
    },
  } satisfies DecisionRequest["offers"][number];
  const turn = languageDecision(
    { ...request, offers: [offer] },
    () => undefined,
  );
  if (turn.kind !== "choice") throw new Error("需要分配选牌");
  expect(turn.resolve(0, [2, 1, 4, 3])).toEqual({
    ...offer.action,
    cards: [2, 1, 4, 3],
  });
  for (const ids of [[3, 2, 1, 4], [1, 1, 3, 4], [1], [1, 2, 3, 9]])
    expect(turn.resolve(0, ids)).toBeUndefined();
});

test.each([
  "无效",
  "{}",
  '{"choice":-1,"cards":[]}',
  '{"choice":987,"cards":[]}',
  '{"choice":0,"cards":[1]}',
])("非法输出回退基础策略 %s", async (text) => {
  const request = await draw();
  const fallback = vi.fn();
  expect(
    await languageBot(
      model(async () => text),
      fallback,
    )(request),
  ).toEqual(decideBasic(request));
  expect(fallback).toHaveBeenCalledWith("invalid");
});

test("无响应会超时回退，主动取消不会触发回退", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const stuck = model(() => new Promise(() => {}));
  expect(await languageBot(stuck, fallback, 5)(request)).toEqual(
    decideBasic(request),
  );
  expect(fallback).toHaveBeenCalledWith("timeout");
  const cancel = new AbortController();
  const pending = languageBot(stuck, fallback)(request, cancel.signal);
  cancel.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(fallback).toHaveBeenCalledTimes(1);
});

test("后到的旧模型必须释放，不能覆盖新的提供方", async () => {
  const runtime = createRuntime();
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

test("浏览器仅声明英文输出，每次请求销毁独立副本，异常也释放", async () => {
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({
    clone,
    prompt: async () => {
      throw new Error("failed");
    },
    destroy,
  }));
  const availability = vi.fn(async () => "available" as const);
  const create = vi.fn(async () => ({
    clone,
    prompt: async () => valid,
    destroy,
  }));
  const provider = browserModel({
    LanguageModel: {
      availability,
      create,
    },
  });
  await provider.availability();
  const output = { expectedOutputs: [{ type: "text", languages: ["en"] }] };
  expect(availability).toHaveBeenCalledWith(output);
  const { signal } = new AbortController();
  const session = await provider.open(signal, () => {});
  expect(create).toHaveBeenCalledWith(expect.objectContaining(output));
  for (let i = 0; i < 2; i++)
    await expect(
      session.generate({ prompt: "测试", schema: {} }, signal),
    ).rejects.toThrow("failed");
  session.close();
  expect(clone).toHaveBeenCalledTimes(2);
  expect(destroy).toHaveBeenCalledTimes(3);
});

test("模拟提供方通过结构化接口完成整局，不依赖浏览器", async () => {
  const fallback = vi.fn();
  const report = await playTrial({
    mode: "单挑模式",
    setup,
    seed: 42,
    candidateSeat: 0,
    maxDecisions: 500,
    candidate: () => (request) => {
      const expected = decideBasic(request);
      const offers = request.offers.filter(
        ({ action }) => action.kind !== "surrender" && action.kind !== "mode",
      );
      const choice = offers.findIndex((offer) =>
        human({ ...request, offers: [offer] })(expected),
      );
      const text = JSON.stringify({
        choice,
        cards: "cards" in expected ? expected.cards : [],
      });
      return languageBot(
        model(async () => text),
        fallback,
      )(request);
    },
    opponent: () => decideBasic,
  });
  expect(report.winner).toBeDefined();
  expect(fallback).not.toHaveBeenCalled();
});

test("下载需要主动确认，取消后忽略晚到的进度并关闭模型", async () => {
  const runtime = createRuntime();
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

test("中文验证失败释放模型，禁止将不兼容的模型标记为就绪", async () => {
  const runtime = createRuntime();
  const incompatible = model(async () => '{"choice":0,"cards":[]}');
  await runtime.prepare({
    availability: async () => "available",
    open: async () => incompatible,
  });
  expect(runtime.state.getState().kind).toBe("incompatible");
  expect(incompatible.close).toHaveBeenCalledOnce();
});

test("在推理时关闭功能会中断副本并由基础人机接替", async () => {
  const runtime = createRuntime();
  const started = Promise.withResolvers<AbortSignal>();
  const session = model(
    vi
      .fn<TextModel["generate"]>()
      .mockResolvedValueOnce(valid)
      .mockImplementation((_, signal) => {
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

test.each([
  ['{"choice":0,"cards":[]}', "incompatible"],
  ['{"choice":1,"cards":[1]}', "invalidResponse"],
  ['{"choice":3,"cards":[]}', "invalidResponse"],
  ["不是 JSON", "invalidResponse"],
])("验证阶段保留原始回复并区分失败原因 %s", async (text, kind) => {
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(text);
  expect(
    await verifyModel(model(generate), new AbortController().signal),
  ).toEqual({ kind, text });
  expect(generate.mock.calls[0]?.[0].schema).toMatchObject({
    properties: { choice: { minimum: 0, maximum: 2 }, cards: { maxItems: 0 } },
  });
});
