import { actionConstraint, decideBasic, languageDecision } from "@gec/ai";
import type { DecisionRequest } from "@gec/controllers";
import Ajv from "ajv";
import { expect, test, vi } from "vitest";
import { languageBot } from "../../../src/application/ai/language";
import type { TextModel } from "../../../src/application/ai/model";
import { playTrial } from "../../fixtures/evaluation";
import { draw, model, setup } from "./fixtures";

const validator = new Ajv();

test("摸牌按实际张数生成约束，保留跳过，不依赖候选顺序", async () => {
  const request = await draw();
  const offers = request.offers
    .filter((offer) => offer.action.kind === "draw")
    .reverse();
  const [first, ...rest] = offers;
  if (!first) throw new Error("缺少摸牌操作");
  const turn = languageDecision({ ...request, offers: [first, ...rest] });
  if (turn.kind !== "choice") throw new Error("需要摸牌候选");
  expect(turn.schema).toEqual({
    type: "object",
    additionalProperties: false,
    required: ["kind", "count"],
    properties: {
      kind: { const: "draw" },
      count: {
        enum: offers.map(
          ({ action }) => action.kind === "draw" && action.count,
        ),
      },
    },
  });
  for (const { action } of offers)
    expect(turn.resolve(JSON.stringify(action))).toEqual(action);
  expect(turn.resolve('{"choice":0,"cards":[]}')).toBeUndefined();
});

test("不同牌与目标不能交叉组合", () => {
  const actions = [
    { kind: "play", card: 2, target: 0 },
    { kind: "play", card: 5, target: 1 },
  ] as const;
  const matches = validator.compile(
    actionConstraint(actions.map((action) => ({ action }))),
  );
  for (const action of actions) expect(matches(action)).toBe(true);
  expect(matches({ kind: "play", card: 2, target: 1 })).toBe(false);
  expect(matches({ kind: "play", card: 5, target: 0 })).toBe(false);
});

test("按候选生成选牌约束，保留原始消息和展示区域", async () => {
  const request = await draw();
  const choose = {
    key: "confirm",
    action: { kind: "answer", option: "confirm", cards: [] },
    label: { kind: "confirmCardSelection" },
    prompt: { kind: "dodgePrompt" },
    previewZones: [{ zone: "牌堆", cards: [7, 12, 23] }],
    selection: { count: 2, cards: [7, 12, 23] },
  } satisfies DecisionRequest["offers"][number];
  const pass = {
    key: "pass",
    action: { kind: "answer", option: "pass", cards: [] },
    label: { kind: "pass" },
  } satisfies DecisionRequest["offers"][number];
  const generate = vi
    .fn<TextModel["generate"]>()
    .mockResolvedValue('{"kind":"answer","option":"confirm","cards":[7,23]}');
  const fallback = vi.fn();
  const action = await languageBot(
    model(generate),
    fallback,
  )({
    ...request,
    prompt: {
      kind: "answer",
      title: { kind: "guardPrompt", amount: 2 },
      preview: [],
      options: [
        { id: "confirm", label: choose.label },
        { id: "pass", label: pass.label },
      ],
    },
    offers: [choose, pass],
  });
  expect(action).toEqual({ ...choose.action, cards: [7, 23] });
  expect(fallback).not.toHaveBeenCalled();
  const generation = generate.mock.calls[0]?.[0];
  expect(generation?.prompt).toContain("previewZones");
  for (const kind of ["dodgePrompt", "guardPrompt", "confirmCardSelection"])
    expect(generation?.prompt).toContain(kind);
  if (!generation?.schema) throw new Error("缺少模型请求");
  const matches = validator.compile(generation.schema);
  expect(matches(action)).toBe(true);
  expect(matches(pass.action)).toBe(true);
  expect(matches({ ...pass.action, cards: [7, 23] })).toBe(false);
  for (const cards of [[7], [7, 8]])
    expect(matches({ ...choose.action, cards })).toBe(false);
  expect(generation.schema).toMatchObject({
    anyOf: [
      {
        properties: {
          option: { const: "confirm" },
          cards: {
            minItems: 2,
            maxItems: 2,
            items: { enum: [7, 12, 23] },
          },
        },
      },
      { properties: { option: { const: "pass" }, cards: { const: [] } } },
    ],
  });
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
  const turn = languageDecision({ ...request, offers: [offer] });
  if (turn.kind !== "choice") throw new Error("需要分配选牌");
  expect(
    turn.resolve(JSON.stringify({ ...offer.action, cards: [2, 1, 4, 3] })),
  ).toEqual({
    ...offer.action,
    cards: [2, 1, 4, 3],
  });
  for (const ids of [[3, 2, 1, 4], [1, 1, 3, 4], [1], [1, 2, 3, 9]])
    expect(
      turn.resolve(JSON.stringify({ ...offer.action, cards: ids })),
    ).toBeUndefined();
});

test.each([
  "无效",
  "{}",
  '{"kind":"draw","count":-1}',
  '{"kind":"draw","count":987}',
  '{"kind":"draw","count":1,"cards":[1]}',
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
      return languageBot(
        model(async ({ schema }) => {
          expect(
            validator.validate(schema ?? false, expected),
            validator.errorsText(),
          ).toBe(true);
          return JSON.stringify(expected);
        }),
        fallback,
      )(request);
    },
    opponent: () => decideBasic,
  });
  expect(report.winner).toBeDefined();
  expect(fallback).not.toHaveBeenCalled();
});
