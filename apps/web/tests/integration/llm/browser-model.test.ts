import { expect, test, vi } from "vitest";
import { createLlmRuntime } from "../../../src/application/ai/llm-runtime";
import { examples } from "../../../src/application/ai/presets";
import { browserModel } from "../../../src/infrastructure/prompt-api";
import { readDecision } from "../../fixtures/decision-prompt";
import { draw, valid } from "./fixtures";

test("浏览器只追加已提交的可见得失，静态资料按座位复用，临时推理不会污染会话", async () => {
  const request = await draw();
  const added: string[] = [];
  const calls: { prior: string; body: string }[] = [];
  const live = new Set<object>();
  function create(prior = "") {
    const session = {
      contextWindow: 100000,
      get contextUsage() {
        return prior.length;
      },
      measureContextUsage: async (text: string) => text.length,
      append: async (messages: { content: string }[]) => {
        for (const { content } of messages) {
          added.push(content);
          prior += content;
        }
      },
      clone: async () => create(prior),
      prompt: async (body: string) => {
        calls.push({ prior, body });
        prior += body;
        return valid;
      },
      destroy() {
        live.delete(session);
      },
    };
    live.add(session);
    return session;
  }
  const runtime = createLlmRuntime();
  await runtime.prepare(
    browserModel({
      LanguageModel: {
        availability: async () => "available",
        create: async () => create(),
      },
    }),
  );
  const first = runtime.controllerFor([]);
  const other = runtime.controllerFor([]);
  try {
    await first(request);
    const action = await first(request);
    expect(added).toHaveLength(1);
    expect(added[0]).toContain("## 游戏规则");
    expect(added[0]).toContain("## 游戏图鉴");
    expect(added[0]).not.toContain("## 可见角色");
    expect(added[0]).not.toContain("## 当前决策");
    expect(calls[1]?.body).not.toContain("## 游戏规则");
    expect(calls[1]?.prior).not.toContain("## 本座位近期行动");
    const after = structuredClone(request.state);
    const own = after.fighters[request.state.seat];
    if (!own) throw new Error("缺少行动者");
    own.fighter.ap--;
    own.handCount++;
    first.applied(request, action, after);
    const next = structuredClone(request);
    next.state = structuredClone(after);
    const opponent = next.state.fighters[1];
    if (!opponent) throw new Error("缺少对手");
    opponent.fighter.hp--;
    const second = await first(next);
    expect(calls[2]?.prior).toContain('"action":{"kind":"draw","count":1}');
    expect(calls[2]?.prior).toContain('"delta":[{"seat":0,"ap":-1,"hand":1}]');
    expect(calls[2]?.prior).toContain('"later":[{"seat":1,"hp":-1}]');
    expect(calls[2]?.prior).not.toContain("instanceId");
    expect(calls[2]?.body).toContain("## 当前决策");
    first.applied(next, second, next.state);
    await first(next);
    expect(added).toHaveLength(3);
    expect(added[2]).not.toContain("## 本座位近期行动");
    expect(added[2]).not.toContain('"later"');
    const combined = (calls[3]?.prior ?? "") + (calls[3]?.body ?? "");
    const records = combined.match(/^```jsonl\n([\s\S]*?)\n```$/m)?.[1];
    expect(records?.split("\n").map((line) => JSON.parse(line).source)).toEqual(
      ["success", "success"],
    );
    expect(readDecision(combined).prompt.kind).toBe("draw");
    await other(request);
    expect(calls[4]?.prior).not.toContain("## 本座位近期行动");
    await runtime.test({ prompt: "工作台" }, new AbortController().signal);
    expect(calls.at(-1)?.prior).toBe("");
    first.close();
    other.close();
    expect(live.size).toBe(1);
  } finally {
    runtime.stop();
  }
  expect(live.size).toBe(0);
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

test("浏览器拒绝约束时只请求一次，保留原错误", async () => {
  const error = new DOMException("The request is invalid", "NotSupportedError");
  const prompt = vi.fn(async () => {
    throw error;
  });
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({ clone, prompt, destroy }));
  const provider = browserModel({
    LanguageModel: {
      availability: async () => "available",
      create: async () => ({ clone, prompt, destroy }),
    },
  });
  const { signal } = new AbortController();
  const session = await provider.open(signal, () => {});
  try {
    await expect(session.generate(examples.discard, signal)).rejects.toBe(
      error,
    );
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledOnce();
  } finally {
    session.close();
  }
});
