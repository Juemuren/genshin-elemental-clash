import { expect, test } from "vitest";
import { createMatch } from "../../../apps/web/application/session";
import { createModeMatch } from "../../../packages/content/mode-match";
import { decideIdle } from "../../../packages/controllers";

const bot = { character: "琴", local: false };
const player = { character: "迪卢克", local: true };
const setup = { 座位: [bot, player] };

test("引擎等待非本地座位操作，应用层才推进无为人机", async () => {
  const raw = createModeMatch("单挑模式", setup);
  const { state } = await raw.start(42);
  expect(state.turn).toBe(0);
  expect(raw.legalActions(state, 0).some((o) => o.action.kind === "draw")).toBe(
    true,
  );
  const match = createMatch("单挑模式", setup);
  expect((await match.dispatch(state, { kind: "draw", count: 0 }, 0)).ok).toBe(
    false,
  );
  expect((await match.start(42)).state.turn).toBe(1);
});

test("按座位注入异步人机，决策快照隔离其他手牌和引擎状态", async () => {
  const phases: string[] = [];
  const match = createMatch("单挑模式", setup, {
    0: async (request) => {
      expect(Object.keys(request).sort()).toEqual([
        "offers",
        "prompt",
        "state",
      ]);
      expect(request.state).not.toHaveProperty("decision");
      expect(request.state).not.toHaveProperty("activationSkill");
      expect(request.state).not.toHaveProperty("preview");
      expect(request.state).not.toHaveProperty("deck");
      expect(request.state).not.toHaveProperty("cost");
      if (request.prompt.kind !== "answer") {
        expect(request.prompt).not.toHaveProperty("title");
        expect(request.prompt).not.toHaveProperty("activationSkill");
        expect(request.prompt).not.toHaveProperty("preview");
      }
      phases.push(request.state.phase);
      expect(request.state.seat).toBe(0);
      expect(request.state.fighters[1].fighter).not.toHaveProperty("hand");
      request.state.player.fighter.hp = 0;
      if (request.prompt.kind === "draw") return { kind: "draw", count: 1 };
      return decideIdle(request);
    },
  });
  const result = await match.start(42);
  expect(phases).toContain("play");
  expect(result.state.turn).toBe(1);
  expect(result.state.fighters[0].hp).toBeGreaterThan(0);
  expect(
    result.events.some(
      (e) => e.message.kind === "drew" && e.message.count === 1,
    ),
  ).toBe(true);
});

test("国战人机收到亮将询问，看不到其他座位的暗将", async () => {
  let asked = false;
  const match = createMatch(
    "国战模式",
    {
      座位: [
        { ...bot, deputy: "迪卢克" },
        { character: "七七", deputy: "刻晴", local: true },
        { character: "莫娜", deputy: "阿贝多", local: false },
        { character: "霄宫", deputy: "八重神子", local: false },
      ],
    },
    {
      0: (request) => {
        if (request.state.phase === "prepare") {
          asked = true;
          expect(request.prompt).toMatchObject({
            kind: "answer",
            title: { kind: "modePrompt", prompt: "选择是否亮将" },
            preview: [],
          });
          expect(request.state.fighters[1].character).toBeUndefined();
          expect(request.state.fighters[1].fighter.instanceId).toBeUndefined();
          expect(request.state.fighters[1].fighter.element).toBeUndefined();
          expect(request.state.player.character).toBe("琴");
        }
        return decideIdle(request);
      },
    },
  );
  expect((await match.start(42)).state.decision?.seat).toBe(1);
  expect(asked).toBe(true);
});

test("非法人机操作不能跳过引擎校验", async () => {
  const match = createMatch("单挑模式", setup, {
    0: () => ({ kind: "draw", count: 999 }),
  });
  await expect(match.start(42)).rejects.toThrow("控制器返回非法操作");
});

test("身份模式人机只看到自己的身份和公开身份", async () => {
  let inspected = false;
  const match = createMatch(
    "身份模式",
    {
      座位: [
        { ...bot, role: "主公" },
        { ...player, role: "反贼" },
        { character: "七七", role: "忠臣", local: false },
        { character: "莫娜", role: "内奸", local: false },
      ],
    },
    {
      0: (request) => {
        inspected = true;
        expect(request.state.fighters.map((f) => f.role)).toEqual([
          "主公",
          undefined,
          undefined,
          undefined,
        ]);
        return decideIdle(request);
      },
    },
  );
  await match.start(42);
  expect(inspected).toBe(true);
});

test("回合外可投降不代表该座位需要决策", async () => {
  const raw = createModeMatch("单挑模式", setup);
  const { state } = await raw.start(42);
  state.round = 3;
  const waiting = raw.actionsAt(state, 1);
  expect(waiting.offers.map(({ action }) => action.kind)).toEqual([
    "surrender",
  ]);
  expect(waiting.prompt).toBeUndefined();
});

test("强制回答按选项顺序选牌，允许放弃时优先放弃", async () => {
  const match = createMatch("单挑模式", setup, {
    0: (request) => {
      const option = {
        id: "required",
        label: { kind: "confirmCardSelection" } as const,
        selection: { cards: [7, 3, 9], count: 2 },
      };
      const pass = { id: "pass", label: { kind: "pass" } as const };
      const prompt = {
        kind: "answer" as const,
        title: option.label,
        preview: [],
      };
      expect(
        decideIdle({ ...request, prompt: { ...prompt, options: [option] } }),
      ).toEqual({ kind: "answer", option: "required", cards: [7, 3] });
      expect(
        decideIdle({
          ...request,
          prompt: { ...prompt, options: [option, pass] },
        }),
      ).toEqual({ kind: "answer", option: "pass", cards: [] });
      return decideIdle(request);
    },
  });
  await match.start(42);
});

test("无为人机按弃牌请求取足候选牌，结算后交还控制权", async () => {
  const match = createMatch("单挑模式", { 座位: [player, bot] });
  const { state } = await match.start(42);
  state.fighters[1].hand.push(...state.deck.splice(0, 12));
  const original = state.fighters[1].hand;
  const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
  const ended = await match.dispatch(drawn.state, { kind: "end" });
  expect(ended.state.turn).toBe(0);
  const remaining = ended.state.fighters[1].hand;
  expect(remaining.length).toBeLessThan(original.length);
  expect(remaining).toEqual(original.slice(original.length - remaining.length));
  expect(
    ended.events.find((e) => e.message.kind === "autoDiscard")?.cards,
  ).toEqual(original.slice(0, original.length - remaining.length));
});

test("询问仅向回答座位提供标题、关联技能和展示牌", async () => {
  const raw = createModeMatch("单挑模式", setup);
  const { state: initial } = await raw.start(42);
  const title = { kind: "confirmCardSelection" } as const;
  const preview = initial.fighters[1].hand.slice(0, 1);
  if (initial.result) throw new Error("预期对局进行中");
  const state = {
    ...initial,
    decision: {
      seat: 1,
      title,
      activationSkill: "观星",
      preview,
      options: [{ id: "confirm", label: title }],
      handler: { kind: "modeChoice" },
    } satisfies import("../../../packages/engine/types").Decision,
  };
  const prompt = raw.actionsAt(state, 1).prompt;
  expect(prompt).toEqual({
    kind: "answer",
    title,
    activationSkill: "观星",
    preview,
    options: state.decision.options,
  });
  expect(raw.actionsAt(state, 0).prompt).toBeUndefined();
});
