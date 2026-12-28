import { afterEach, expect, test, vi } from "vitest";
import {
  chatCompletion,
  chatEndpoint,
} from "../../infrastructure/chat-completions";

const config = {
  base: "https://example.invalid/v1",
  model: "example",
  key: "test-secret",
  timeoutMs: 1000,
};
const input = { prompt: "test" };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test.each([
  "http://example.invalid",
  "https://key@host",
  "https://host/?key=x",
  "https://host/#x",
  "/api",
])("拒绝不安全地址 %s", (base) => {
  expect(chatEndpoint(base)).toBeUndefined();
});
test.each([
  [401, "authError"],
  [403, "authError"],
  [429, "rateLimit"],
  [500, "httpError"],
] as const)("HTTP %i 不重试或暴露错误正文", async (status, kind) => {
  const fetch = vi.fn(async () => new Response(config.key, { status }));
  vi.stubGlobal("fetch", fetch);
  await expect(
    chatCompletion(config, input, new AbortController().signal),
  ).rejects.toMatchObject({ kind, message: kind });
  expect(fetch).toHaveBeenCalledOnce();
});
test("出牌候选的 anyOf 放入对象内，返回控制器可校验的操作", async () => {
  const schema = { anyOf: [{ type: "object" }, { type: "object" }] };
  const action = { kind: "end" };
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    expect(
      JSON.parse(String(init.body)).response_format.json_schema.schema,
    ).toEqual({
      type: "object",
      properties: { action: schema },
      required: ["action"],
      additionalProperties: false,
    });
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ action }) } }],
    });
  });
  vi.stubGlobal("fetch", fetch);
  const reply = await chatCompletion(
    config,
    { ...input, schema },
    new AbortController().signal,
  );
  expect(JSON.parse(reply.text)).toEqual(action);
});
test("无约束请求保留原文，缺少用量时不计为零", async () => {
  const fetch = vi.fn(async () =>
    Response.json({ choices: [{ message: { content: "ok" } }] }),
  );
  vi.stubGlobal("fetch", fetch);
  await expect(
    chatCompletion(config, input, new AbortController().signal),
  ).resolves.toEqual({ text: "ok", tokens: undefined });
  expect(fetch).toHaveBeenCalledWith(
    `${config.base}/chat/completions`,
    expect.objectContaining({
      redirect: "error",
      credentials: "omit",
      body: JSON.stringify({
        model: "example",
        messages: [{ role: "user", content: "test" }],
      }),
    }),
  );
});
test.each([true, false])("区分主动取消与超时，主动取消 %s", async (cancel) => {
  const task = new AbortController();
  const timeout = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
  vi.stubGlobal(
    "fetch",
    async (_: string, { signal }: RequestInit) =>
      new Promise((_, reject) =>
        signal?.addEventListener("abort", () => reject(signal.reason)),
      ),
  );
  const result = chatCompletion(config, input, task.signal);
  (cancel ? task : timeout).abort();
  await expect(result).rejects.toMatchObject(
    cancel ? { name: "AbortError" } : { kind: "testTimeout" },
  );
});
