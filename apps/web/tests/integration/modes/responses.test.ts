import { decideBasic, decideIdle } from "@gec/ai";
import { createModeMatch } from "@gec/content/mode-match";
import { fighterAt } from "@gec/engine/types";
import { afterEach, expect, test, vi } from "vitest";
import { createSession, matchStore } from "../../../src/features/session/store";
import { createMatch } from "../../../src/game/execution/session";
import { basic, idle } from "../../../src/game/execution/thinking-time";
import { playerState, view } from "../../../src/game/execution/view";
import { queueFrames } from "../../fixtures/frames";
import { card } from "../../fixtures/training";

const bot = { character: "琴", local: false };
const player = { character: "迪卢克", local: true };
const duel = { 座位: [bot, player] };
const identity = {
  座位: [
    { ...bot, role: "主公" },
    { ...player, role: "反贼" },
    { character: "七七", local: false, role: "内奸" },
  ],
};
const store = matchStore.getState;
const bots = [
  ["无为", idle],
  ["基础", basic],
] as const;
const mode = "身份模式";
const local = createMatch(mode, identity);
const match = createModeMatch(mode, identity);
const pass = { kind: "answer", option: "pass", cards: [] };

afterEach(() => {
  store().leave();
  vi.useRealTimers();
});

test("退出能中断未返回的控制器，晚到的结果不能覆盖新对局", async () => {
  let release: (() => void) | undefined;
  const started = Promise.withResolvers<AbortSignal>();
  const task = store().start(
    { mode: "单挑模式", setup: duel },
    {
      0: (request, signal) => {
        if (!signal) throw new Error("缺少取消信号");
        started.resolve(signal);
        return new Promise((resolve) => {
          release = () => resolve(decideIdle(request));
        });
      },
    },
  );
  const signal = await started.promise;
  store().leave();
  await task;
  expect(signal.aborted).toBe(true);
  await store().start({
    mode: "单挑模式",
    setup: { 座位: [player, bot] },
    seed: 17,
  });
  const saved = store().snapshot();
  expect(saved).toBeDefined();
  release?.();
  await Promise.resolve();
  expect(store().snapshot()).toEqual(saved);
  expect(store().failure).toBeUndefined();
});

test("两个会话分别取消任务和发布检查点", async () => {
  function start(seed: number) {
    const { matchStore, onCheckpoint } = createSession();
    const started = Promise.withResolvers<AbortSignal>();
    const gate = Promise.withResolvers<void>();
    const saved: number[] = [];
    const stop = onCheckpoint((snapshot) =>
      saved.push(snapshot.record.config.seed),
    );
    const task = matchStore.getState().start(
      { mode: "单挑模式", setup: duel, seed },
      {
        0: async (request, signal) => {
          if (!signal) throw new Error("缺少取消信号");
          started.resolve(signal);
          await gate.promise;
          return decideIdle(request);
        },
      },
    );
    return {
      started: started.promise,
      release: gate.resolve,
      task,
      saved,
      stop,
      leave: matchStore.getState().leave,
    };
  }
  const first = start(11);
  const second = start(17);
  try {
    const [a, b] = await Promise.all([first.started, second.started]);
    first.leave();
    expect(a.aborted).toBe(true);
    expect(b.aborted).toBe(false);
    expect(second.saved).toEqual([]);
    first.release();
    second.release();
    await Promise.all([first.task, second.task]);
    expect(first.saved).toEqual([]);
    expect(second.saved).toEqual([17]);
  } finally {
    for (const session of [first, second]) {
      session.stop();
      session.leave();
      session.release();
    }
  }
});

test("开局人机异常时撤回等待画面", async () => {
  await store().start(
    { mode: "单挑模式", setup: duel },
    {
      0: () => {
        throw new Error("控制器异常");
      },
    },
  );
  expect(store().failure?.kind).toBe("controller");
  expect(store().game).toBeUndefined();
  expect(store().events).toEqual([]);
  expect(store().busy).toBe(false);
  expect(store().error?.kind).toBe("illegalAction");
});

test("人机返回非法操作后恢复玩家操作前的对局并允许重试", async () => {
  let fail = true;
  await store().start(
    { mode: "单挑模式", setup: { 座位: [player, bot] } },
    {
      1: (request) =>
        fail ? { kind: "draw", count: 999 } : decideIdle(request),
    },
  );
  await store().submit({ kind: "draw", count: 0 });
  const { game, events } = store();
  const before = store().snapshot();
  await store().submit({ kind: "end" });
  expect(store().snapshot()).toEqual(before);
  expect(store().failure?.kind).toBe("controller");
  expect(store().error?.kind).toBe("illegalAction");
  expect(store().game).toBe(game);
  expect(store().events).toBe(events);
  expect(store().busy).toBe(false);
  fail = false;
  await store().submit({ kind: "end" });
  expect(store().error).toBeUndefined();
  expect(store().game).toMatchObject({ turn: 0, phase: "draw" });
});

test.each([4, 5])("血梅遇到点数为 %i 的手牌时均询问弃牌", async (rank) => {
  const engine = createModeMatch("单挑模式", {
    座位: [{ ...player, character: "胡桃" }, bot],
  });
  const { state } = await engine.start(42);
  fighterAt(state.fighters, 0).hand = [];
  fighterAt(state.fighters, 1).hand = [card("普通攻击", 1001, "spade", rank)];
  fighterAt(state.fighters, 1).piles.梅 = [
    { ...card("闪避", 1000, "club", 4), placedBy: 0 },
  ];
  const draw = await engine.dispatch(state, { kind: "draw", count: 0 });
  const end = await engine.dispatch(draw.state, { kind: "end" });
  expect(end.state.decision).toMatchObject({
    seat: 1,
    title: { kind: "selectCards", skill: "血梅" },
  });
  expect(end.events).toContainEqual(
    expect.objectContaining({
      message: expect.objectContaining({
        kind: "skillActivated",
        skill: "血梅",
      }),
    }),
  );
  expect(end.state.decision?.options.map((o) => o.id)).toEqual(
    rank === 4 ? ["confirm", "pass"] : ["pass"],
  );
  const skipped = await engine.dispatch(end.state, pass, 1);
  expect(
    fighterAt(skipped.state.fighters, 1).hand.some((c) => c.id === 1000),
  ).toBe(true);
});

test("先发布状态，自定义控制器无需等待", async () => {
  vi.useFakeTimers();
  const phases: (string | undefined)[] = [];
  const task = store().start(
    { mode: "单挑模式", setup: duel },
    {
      0: (request) => {
        phases.push(store().game?.phase);
        return decideIdle(request);
      },
    },
  );
  await vi.advanceTimersByTimeAsync(0);
  await task;
  expect(phases).toEqual(["draw", "play"]);
  expect(store().game?.turn).toBe(1);
});

test.each(bots)("%s人机逐步行动，退出后停止", async (_, controller) => {
  vi.useFakeTimers();
  const task = store().start(
    { mode: "单挑模式", setup: duel },
    { 0: controller },
  );
  await vi.advanceTimersByTimeAsync(1499);
  const initial = store().game;
  expect(initial).toMatchObject({
    waitingFor: 0,
    seat: 1,
    phase: "draw",
    offers: [],
  });
  if (!initial?.fighters[0]) throw new Error("缺少初始座位");
  expect(initial.fighters[0].fighter).not.toHaveProperty("hand");
  await vi.advanceTimersByTimeAsync(1);
  expect(store().game?.phase).toBe("play");
  expect(store().game?.player).toEqual(initial?.player);
  store().leave();
  await task;
  expect(vi.getTimerCount()).toBe(0);
  expect(store().game).toBeUndefined();
  expect(store().events).toEqual([]);
});

async function play(kind: string, ...replies: string[]) {
  const { state } = await match.start(42);
  const attack = card(kind);
  for (const fighter of state.fighters) fighter.hand = [];
  fighterAt(state.fighters, 0).hand = [attack];
  fighterAt(state.fighters, 1).hand = replies.map((reply, i) =>
    card(reply, 1001 + i),
  );
  const draw = await match.dispatch(state, { kind: "draw", count: 0 });
  const played = await match.dispatch(draw.state, {
    kind: "play",
    card: attack.id,
    target: 1,
  });
  return played.state;
}

test.each(["普通攻击", "闪避"])(
  "目标持有%s时同样询问闪避和减伤",
  async (reply) => {
    const state = await play("普通攻击", reply);
    const game = view(mode, local, state);
    expect(game.decision?.kind).toBe("dodgePrompt");
    expect(game.responseContext).toMatchObject({
      face: { kind: "普通攻击" },
      character: { seat: 0 },
      characters: [{ seat: 1, id: "迪卢克" }],
    });
    expect(match.actionsAt(state, 0).prompt).toBeUndefined();
    expect(state.decision?.options.map((o) => o.id)).toEqual(
      reply === "闪避" ? ["1001", "pass"] : ["pass"],
    );
    const guard = await match.dispatch(state, pass, 1);
    expect(guard.state.decision?.title.kind).toBe("guardPrompt");
    const resolved = await match.dispatch(guard.state, pass, 1);
    expect(fighterAt(resolved.state.fighters, 1).hp).toBe(
      fighterAt(state.fighters, 1).hp - 1,
    );
  },
);

test.each(bots)("%s人机只能跳过时也等待一秒", async (_, controller) => {
  const state = await play("普通攻击", "普通攻击");
  const game = view(mode, local, state);
  const options = match.actionsAt(state, 1);
  if (!options.prompt) throw new Error("缺少响应询问");
  vi.useFakeTimers();
  const done = vi.fn();
  const decision = Promise.resolve(
    controller({ ...options, state: game }),
  ).then(done);
  await vi.advanceTimersByTimeAsync(999);
  expect(done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await decision;
  expect(done).toHaveBeenCalledWith(pass);
});

test("锦囊选牌时以当前牌名为标题", async () => {
  let state = await play("寒天宣命", "普通攻击", "闪避", "格挡");
  for (const seat of [0, 1, 2])
    state = (await match.dispatch(state, pass, seat)).state;
  expect(state.decision?.title).toEqual({
    kind: "selectCards",
    card: "寒天宣命",
  });
});

test.each(["格挡", "无懈可击"])("持有%s不改变锦囊响应顺序", async (reply) => {
  let current = await play("御前决斗", reply);
  for (const seat of [0, 1, 2]) {
    expect(current.decision?.seat).toBe(seat);
    expect(current.decision?.title.kind).toBe("useTrickResponse");
    expect(current.decision?.options).toHaveLength(
      seat === 1 && reply === "无懈可击" ? 2 : 1,
    );
    if (seat === 1 && reply === "无懈可击") {
      expect(view(mode, local, current).offers).toContainEqual(
        expect.objectContaining({ responseCard: 1001, targets: [1] }),
      );
    }
    current = (await match.dispatch(current, pass, seat)).state;
  }
  expect(current.decision).toMatchObject({
    seat: 1,
    title: { kind: "playResponse" },
    options: [{ id: "pass" }],
  });
  const guard = await match.dispatch(current, pass, 1);
  expect(guard.state.decision?.title).toEqual({
    kind: "guardPrompt",
    amount: 2,
  });
});

test.each([
  { amount: 5, option: "pass", hp: 4, logged: true },
  { amount: 2, option: "1000", hp: 5, logged: false },
])(
  "雨帘剑下人机只在闪避有收益时使用，预估不触发日志（伤害 $amount）",
  async ({ amount, option, hp, logged }) => {
    const setup = { 座位: [player, { ...bot, character: "刻晴" }] };
    const engine = createModeMatch("单挑模式", setup);
    const session = createMatch("单挑模式", setup);
    const { state } = await engine.start(42);
    fighterAt(state.fighters, 1).piles.装备区 = [
      card("雨帘剑", 1001, "diamond", 13),
    ];
    fighterAt(state.fighters, 1).hand = [card("闪避", 1000, "heart")];
    queueFrames(state, { kind: "hit", hit: { source: 0, target: 1, amount } });
    const guard = await engine.dispatch(state, { kind: "draw", count: 0 });
    const options = engine.actionsAt(guard.state, 1);
    if (!options.prompt) throw new Error("缺少防御询问");
    const action = decideBasic({
      ...options,
      state: playerState("单挑模式", session, guard.state, {
        kind: "private",
        seat: 1,
      }),
    });
    expect(action).toMatchObject({ kind: "answer", option });
    const result = await engine.dispatch(guard.state, action, 1);
    expect(fighterAt(result.state.fighters, 1).hp).toBe(hp);
    const activations = [...guard.events, ...result.events].filter(
      ({ message }) =>
        message.kind === "skillActivated" && message.skill === "雨帘",
    );
    expect(activations).toHaveLength(logged ? 1 : 0);
  },
);
