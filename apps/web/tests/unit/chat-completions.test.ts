import { afterEach, expect, test, vi } from "vitest";
import {
  chatCompletion,
  chatEndpoint,
  listModels,
} from "../../src/infrastructure/chat-completions";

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

test("对局前缀保持稳定，服务明确报告上下文超限时才允许缩短请求", async () => {
  const send = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(
      { error: { code: "context_length_exceeded" } },
      { status: 400 },
    ),
  );
  vi.stubGlobal("fetch", send);
  const signal = new AbortController().signal;
  const request = {
    prompt: "规则\n```jsonl\n{}\n```\n局面",
    context: {
      knowledge: "规则\n",
      history: "```jsonl\n{}",
      historyEnd: "\n```\n",
    },
    schema: { type: "object" },
  };
  await expect(
    chatCompletion({ ...config, jsonMode: true }, request, signal),
  ).rejects.toMatchObject({ name: "QuotaExceededError" });
  const body = JSON.parse(String(send.mock.calls[0]?.[1].body));
  expect(body.messages[0].content).toMatch(
    /^规则\n```jsonl\n\{\}\n```\n.*JSON Schema[\s\S]*局面$/,
  );
  send.mockResolvedValueOnce(
    Response.json({ error: { code: "other" } }, { status: 400 }),
  );
  await expect(chatCompletion(config, request, signal)).rejects.toMatchObject({
    kind: "httpError",
  });
});

test("本地列表使用自定义前缀，去重并保留服务顺序", async () => {
  const send = vi.fn(async () =>
    Response.json({ data: [{ id: "b" }, { id: "a" }, { id: "b" }] }),
  );
  vi.stubGlobal("fetch", send);
  await expect(
    listModels(
      { ...config, local: true, base: "http://localhost:9999/api/v1/" },
      new AbortController().signal,
    ),
  ).resolves.toEqual(["b", "a"]);
  expect(send).toHaveBeenCalledWith(
    "http://localhost:9999/api/v1/models",
    expect.objectContaining({
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    }),
  );
});
test.each(["", "  "])("缺少密钥时不请求远程列表 %s", async (key) => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(
    listModels({ ...config, key, local: false }, new AbortController().signal),
  ).rejects.toMatchObject({ kind: "networkError" });
  expect(send).not.toHaveBeenCalled();
});
test("远程列表拒绝回显密钥，禁止跟随重定向", async () => {
  const send = vi.fn(async () => Response.json({ data: [{ id: config.key }] }));
  vi.stubGlobal("fetch", send);
  await expect(
    listModels({ ...config, local: false }, new AbortController().signal),
  ).rejects.toMatchObject({ kind: "badReply" });
  expect(send).toHaveBeenCalledWith(
    "https://example.invalid/v1/models",
    expect.objectContaining({
      headers: { Authorization: "Bearer test-secret" },
      redirect: "error",
      credentials: "omit",
    }),
  );
});
test("本地列表不会请求远程服务", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  await expect(
    listModels({ ...config, local: true }, new AbortController().signal),
  ).rejects.toMatchObject({ kind: "networkError" });
  expect(send).not.toHaveBeenCalled();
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
  "http://localhost:11434",
  "http://127.0.0.1:11434",
  "https://[::1]",
])("本机地址仅允许用于本地来源 %s", (base) => {
  expect(chatEndpoint(base, true)).toBe(`${base}/chat/completions`);
  expect(chatEndpoint(base)).toBeUndefined();
});
test.each([
  "https://localhost.example",
  "http://127.0.0.1@other.invalid",
  "http://192.168.1.1",
  "file:///v1",
  "http://localhost/?x",
])("本地来源拒绝 %s", (base) => {
  expect(chatEndpoint(base, true)).toBeUndefined();
});
test("本机请求不携带已有密钥且拒绝重定向", async () => {
  const send = vi.fn(async () =>
    Response.json({ choices: [{ message: { content: "{}" } }] }),
  );
  vi.stubGlobal("fetch", send);
  await chatCompletion(
    { ...config, local: true, base: "http://localhost:11434/v1" },
    input,
    new AbortController().signal,
  );
  expect(send).toHaveBeenCalledWith(
    "http://localhost:11434/v1/chat/completions",
    expect.objectContaining({
      redirect: "error",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
    }),
  );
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
