import { decideBasic } from "@gec/controllers";
import { expect, test, vi } from "vitest";
import { languageBot } from "../../../src/application/ai/language";
import {
  type DecisionStat,
  summarize,
} from "../../../src/application/ai/llm-statistics";
import type { TextModel } from "../../../src/application/ai/model";
import { browserModel } from "../../../src/infrastructure/prompt-api";
import { decisionBlock, readDecision } from "../../fixtures/decision-prompt";
import { draw, model, valid } from "./fixtures";

test("历史超出容量时先移除旧记录，保留本次局面、候选和约束", async () => {
  const request = await draw();
  const generate = vi.fn<TextModel["generate"]>().mockResolvedValue(valid);
  const fits = vi.fn<NonNullable<TextModel["fits"]>>(
    async ({ prompt }) => !prompt.includes("## 本座位近期行动"),
  );
  const fallback = vi.fn();
  const attempts: DecisionStat["attempts"] = [];
  await languageBot(
    { ...model(generate), fits },
    fallback,
    30000,
    undefined,
    "",
    "focused",
    attempts,
    ['{"round":1}', '{"round":2}'],
  )(request);
  expect(fits).toHaveBeenCalledTimes(3);
  expect(fits.mock.calls[1]?.[0].context?.history).not.toContain('"round":1');
  expect(fits.mock.calls[1]?.[0].context?.history).toContain('"round":2');
  expect(attempts.map((a) => a.historyCount)).toEqual([2, 1, 0]);
  expect(
    summarize([{ seat: 0, phase: "draw", ms: 0, outcome: "success", attempts }])
      .downgrades,
  ).toBe(0);
  const original = fits.mock.calls[0]?.[0];
  const sent = generate.mock.calls[0]?.[0];
  expect(original?.context?.history).toContain('"round":1');
  expect(sent?.context?.history).toBe("");
  expect(sent?.prompt).toContain("## 游戏图鉴");
  expect(readDecision(sent?.prompt)).toEqual(readDecision(original?.prompt));
  expect(sent?.prompt).not.toContain("```jsonl");
  expect(sent?.schema).toBe(original?.schema);
  expect(fallback).not.toHaveBeenCalled();
});

test("浏览器按输入容量跳过完整图鉴，保留可见局面相关知识", async () => {
  const request = await draw();
  request.state.player.fighter.aura = "hydro";
  const prompt = vi.fn(async (_text: string) => valid);
  const destroy = vi.fn();
  const clone = vi.fn(async () => ({ clone, prompt, destroy }));
  const measureContextUsage = vi.fn(async (text: string) => text.length);
  const provider = browserModel({
    LanguageModel: {
      availability: async () => "available",
      create: async () => ({
        clone,
        prompt,
        destroy,
        measureContextUsage,
        contextWindow: 8000,
        contextUsage: 100,
      }),
    },
  });
  const session = await provider.open(new AbortController().signal, () => {});
  try {
    await languageBot(session, vi.fn())(request);
    expect(measureContextUsage).toHaveBeenCalledTimes(2);
    expect(prompt).toHaveBeenCalledOnce();
    const text = prompt.mock.calls[0]?.[0];
    expect(text).toContain("### 蒸发反应情况 1");
    expect(text).not.toContain("### 融化反应情况 1");
    expect(text).toContain("【谦劳】：");
    for (const card of request.state.player.hand)
      expect(text).toContain(`#### ${card.kind}\n`);
  } finally {
    session.close();
  }
});

test("上下文超限时缩短参考资料并保留请求和约束", async () => {
  const request = await draw();
  const fallback = vi.fn();
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(
      new DOMException("input too long", "QuotaExceededError"),
    )
    .mockResolvedValue(valid);
  const decide = languageBot(model(generate), fallback);
  expect(await decide(request)).toEqual({ kind: "draw", count: 1 });
  const [first, retry] = generate.mock.calls;
  if (!first || !retry) throw new Error("缺少重试");
  expect(retry[0].prompt.length).toBeLessThan(first[0].prompt.length);
  expect(readDecision(retry[0].prompt)).toEqual(readDecision(first[0].prompt));
  expect(retry[0].schema).toBe(first[0].schema);
  expect(retry[0].prompt).toContain("每花费 1 点 AP");
  await decide(request);
  expect(generate.mock.calls[2]?.[0].prompt.replace(decisionBlock, "")).toBe(
    retry[0].prompt.replace(decisionBlock, ""),
  );
  expect(fallback).not.toHaveBeenCalled();
});

test.each([
  ["QuotaExceededError", 3],
  ["NotSupportedError", 1],
] as const)("模型持续返回 %s 时调用 %i 次再回退", async (name, calls) => {
  const request = await draw();
  const fallback = vi.fn();
  const error = new DOMException("rejected", name);
  const generate = vi.fn<TextModel["generate"]>().mockRejectedValue(error);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    expect(await languageBot(model(generate), fallback)(request)).toEqual(
      decideBasic(request),
    );
    expect(generate).toHaveBeenCalledTimes(calls);
    expect(fallback).toHaveBeenCalledWith("failed");
    expect(warn.mock.calls.at(-1)).toContain(error);
    if (calls === 3) {
      expect(generate.mock.calls[1]?.[0].prompt).not.toContain(
        "### 蒸发反应情况 1",
      );
      expect(generate.mock.calls[2]?.[0].prompt).not.toContain("## 游戏规则");
      expect(generate.mock.calls[2]?.[0].prompt).toContain("## 当前决策");
    }
  } finally {
    warn.mockRestore();
  }
});

test("指定完整档无需容量预检，超限后降至相关图鉴", async () => {
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockRejectedValueOnce(new DOMException("too long", "QuotaExceededError"))
    .mockResolvedValue(valid);
  await languageBot(
    model(generate),
    vi.fn(),
    30000,
    undefined,
    "",
    "full",
  )(await draw());
  expect(generate.mock.calls[0]?.[0].prompt).toContain("### 融化反应情况 1");
  expect(generate.mock.calls[1]?.[0].prompt).not.toContain(
    "### 融化反应情况 1",
  );
});
