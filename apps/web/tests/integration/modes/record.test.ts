import { decideBasic, decideIdle } from "@gec/ai";
import type { Answer } from "@gec/engine/types";
import { fighterAt, requireAt } from "@gec/engine/types";
import { afterEach, expect, test, vi } from "vitest";
import { decodeSave } from "../../../src/features/saves/index";
import {
  editableGame,
  pileMove,
  tableControls,
} from "../../../src/features/session/controls";
import { matchStore } from "../../../src/features/session/store";
import {
  applyServiceConfig,
  llmRuntime,
  serviceSettings,
  updateService,
} from "../../../src/game/ai/llm-runtime";
import { replay, type Snapshot } from "../../../src/game/record";
import { queueFrames } from "../../fixtures/frames";
import { captureLlmInfo } from "../llm/fixtures";

const store = matchStore.getState;
const player = { character: "迪卢克", local: true };
const bot = { character: "琴", local: false };
const config = {
  mode: "训练模式",
  seed: 0,
  setup: {
    座位: [player, bot],
    初始局面: {
      座位: [{ 体力: 2, 手牌: ["普通攻击"] }, { 手牌: [] }],
      牌堆顶: ["闪避"],
    },
  },
};
afterEach(() => store().leave());
function saved(): Snapshot {
  const snapshot = store().snapshot();
  if (!snapshot) throw new Error("无快照");
  return JSON.parse(JSON.stringify(snapshot));
}
async function checkReplay(snapshot: Snapshot) {
  expect(await decodeSave(JSON.stringify(snapshot))).toEqual(snapshot);
  const frames = [];
  for await (const frame of replay(snapshot.record)) frames.push(frame);
  expect(frames).toHaveLength(snapshot.record.commands.length + 1);
  expect(frames.at(-1)?.state).toEqual(snapshot.state);
  expect(frames.flatMap((frame) => frame.events)).toEqual(snapshot.events);
}
test("LLM 人机统计只在本局有效，读档重新统计，回放和普通对局不创建统计", async () => {
  captureLlmInfo();
  await store().start({ ...config, bots: { 1: "llmBot" } });
  await store().submit({ kind: "draw", count: 0 });
  await store().submit({ kind: "end" });
  const stats = store().statistics;
  expect(stats?.seats).toEqual([1]);
  expect(stats?.rows.length).toBeGreaterThan(0);
  store().pause(true);
  expect(store().statistics).toBe(stats);
  store().pause(false);
  const snapshot = saved();
  expect(
    await decodeSave(
      JSON.stringify(snapshot).replace('"llmBot"', '"advancedBot"'),
    ),
  ).toEqual(snapshot);
  expect(JSON.stringify(snapshot)).not.toContain('"statistics"');
  store().leave();
  expect(store().statistics).toBeUndefined();
  store().restore(snapshot);
  expect(store().statistics).toEqual({ seats: [1], rows: [] });
  await store().watch(snapshot);
  expect(store().statistics).toBeUndefined();
  store().leave();
  await store().start(config);
  expect(store().statistics).toBeUndefined();
});

test("暂停取消远程请求，恢复后授权失败只回退本次，回放不再请求模型", async () => {
  captureLlmInfo();
  const original = serviceSettings.getState();
  const started = Promise.withResolvers<AbortSignal>();
  const late = Promise.withResolvers<Response>();
  const send = vi
    .fn(async (_url: URL, init: RequestInit) => {
      const { response_format } = JSON.parse(String(init.body));
      const end = { kind: "end" };
      const content = JSON.stringify(
        response_format.json_schema.schema.properties?.action
          ? { action: end }
          : end,
      );
      return Response.json({ choices: [{ message: { content } }] });
    })
    .mockImplementationOnce(async (_, init) => {
      if (!init.signal) throw new Error("远程请求缺少取消信号");
      started.resolve(init.signal);
      return late.promise;
    })
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", send);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    updateService({ base: "https://model.invalid/v1", model: "example" });
    updateService({ key: "test-secret" });
    await applyServiceConfig();
    await store().start({
      ...config,
      setup: {
        ...config.setup,
        初始局面: { 座位: [{ 手牌: [] }, { 手牌: ["普通攻击"] }] },
      },
      bots: { 1: "llmBot" },
    });
    await store().submit({ kind: "draw", count: 0 });
    const turn = store().submit({ kind: "end" });
    const signal = await started.promise;
    store().pause(true);
    expect(signal.aborted).toBe(true);
    late.resolve(
      Response.json({
        choices: [{ message: { content: '{"kind":"draw","count":1}' } }],
      }),
    );
    store().pause(false);
    await turn;
    const rows = store().statistics?.rows;
    expect(rows?.map((r) => r.outcome)).toEqual([
      "cancelled",
      "failed",
      "success",
    ]);
    const { messages } = JSON.parse(String(send.mock.calls[2]?.[1].body));
    expect(messages[0].content).toContain('"source":"failed"');
    expect(messages[0].content).not.toContain('"source":"cancelled"');
    const snapshot = saved();
    expect(JSON.stringify(snapshot)).not.toContain("test-secret");
    store().leave();
    await store().watch(snapshot);
    await store().seek(snapshot.record.commands.length);
    expect(store().events).toEqual(snapshot.events);
    expect(send).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      "[LLM] 模型调用失败",
      expect.objectContaining({ phase: "draw" }),
      expect.objectContaining({ kind: "authError" }),
    );
  } finally {
    warn.mockRestore();
    llmRuntime.stop();
    serviceSettings.setState(original, true);
    vi.unstubAllGlobals();
  }
});

test("前锋阵亡后只释放玩家接管的大将会话，另一座位保留到退出", async () => {
  await store().start(
    {
      mode: "弑神模式",
      seed: 42,
      setup: {
        座位: [
          { character: "公子", local: false },
          player,
          { character: "刻晴", local: false },
          bot,
        ],
      },
      bots: { 2: "llmBot", 3: "llmBot" },
    },
    { 0: decideIdle },
  );
  const snapshot = saved();
  store().leave();
  const front = fighterAt(snapshot.state.fighters, 1);
  front.hp = 1;
  front.hand = [];
  queueFrames(snapshot.state, { kind: "hit", hit: { target: 1, amount: 1 } });
  const general = vi.fn();
  const teammate = vi.fn();
  const controller = (close: () => void) =>
    Object.assign(
      async (request: Parameters<typeof decideIdle>[0]) => decideIdle(request),
      { close, applied: vi.fn() },
    );
  const controllers = vi
    .spyOn(llmRuntime, "controllerFor")
    .mockReturnValueOnce(controller(general))
    .mockReturnValueOnce(controller(teammate));
  try {
    store().restore(snapshot);
    await store().submit({ kind: "draw", count: 0 });
    await store().submit({ kind: "answer", option: "pass", cards: [] });
    expect(store().game?.seat).toBe(2);
    expect(general).toHaveBeenCalledOnce();
    expect(teammate).not.toHaveBeenCalled();
    store().leave();
    expect(teammate).toHaveBeenCalledOnce();
  } finally {
    controllers.mockRestore();
  }
});

test("智谋等待分牌时可读入缺少归属的旧快照，拒绝错误引用", async () => {
  await store().start({
    ...config,
    setup: {
      ...config.setup,
      座位: [{ ...player, character: "珊瑚宫心海" }, bot],
    },
  });
  await store().submit({ kind: "skill", skill: "智谋", count: 2, cards: [] });
  const snapshot = saved();
  expect(snapshot.state.decision?.activationId).toBeDefined();
  await checkReplay(snapshot);
  const legacy = JSON.stringify(snapshot, (key, value) =>
    key === "activationId" ? undefined : value,
  );
  expect(await decodeSave(legacy)).toEqual(snapshot);
  const invalid = JSON.stringify(snapshot, (key, value) =>
    key === "activationId" ? 999 : value,
  );
  await expect(decodeSave(invalid)).rejects.toThrow("存档与指令不一致");
});
test("训练移牌在忙碌和暂停时不可用，重开后旧操作失效", async () => {
  await store().start(config, { 1: decideIdle });
  const top = requireAt(saved().state.deck, 0, "训练牌堆");
  const live = tableControls(store(), store);
  if (live.kind !== "live" || !live.submit) throw new Error("缺少实时提交操作");
  const game = editableGame(store());
  const move = pileMove(game, store);
  expect(move).toBeDefined();
  expect(editableGame({ ...store(), busy: true })).toBeUndefined();
  store().pause(true);
  expect(editableGame(store())).toBeUndefined();
  move?.("deck", top.id, "hand");
  store().pause(false);
  expect(editableGame(store())).toBe(game);
  store().leave();
  expect(editableGame(store())).toBeUndefined();
  await store().start(config, { 1: decideIdle });
  move?.("deck", top.id, "hand");
  await live.submit({ kind: "draw", count: 0 });
  expect(saved().record.commands).toHaveLength(0);
});

test("固定种子与指定初始局面保留牌实例，牌堆操作和双方指令可逐步重放", async () => {
  await store().start(config, { 1: decideIdle });
  const { state, record } = saved();
  expect(record.config.seed).toBe(0);
  expect(state.fighters[0]).toMatchObject({
    hp: 2,
    hand: [{ kind: "普通攻击" }],
  });
  const top = requireAt(state.deck, 0, "训练牌堆");
  expect(top.kind).toBe("闪避");
  const cards = [...state.deck, ...fighterAt(state.fighters, 0).hand];
  expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
  store().movePileCard("deck", -1, "hand");
  store().movePileCard("deck", top.id, {
    kind: "swap",
    index: 1,
  });
  store().movePileCard("deck", top.id, "hand");
  await store().submit({ kind: "draw", count: 0 });
  await store().submit({ kind: "end" });
  const final = saved();
  expect(final.record.commands.map((c) => c.seat)).toEqual([0, 0, 0, 0, 1, 1]);
  await checkReplay(final);
});
test("等待亮将时 JSON 快照恢复后可继续同一结算", async () => {
  await store().start({
    mode: "国战模式",
    seed: 42,
    setup: {
      座位: [
        { ...bot, local: true, deputy: "迪卢克" },
        { character: "七七", deputy: "刻晴", local: false },
        { character: "莫娜", deputy: "阿贝多", local: false },
        { character: "霄宫", deputy: "八重神子", local: false },
      ],
    },
  });
  const before = saved();
  expect(before.state.decision?.seat).toBe(0);
  const action = store().game?.offers[0]?.action;
  if (!action) throw new Error("无亮将选项");
  await store().submit(action);
  const after = saved();
  expect(after.record.commands.length).toBeGreaterThan(
    before.record.commands.length,
  );
  store().leave();
  store().restore(before);
  await store().submit(action);
  expect(saved()).toEqual(after);
  await checkReplay(after);
});
test("无牌堆管理权限的模式拒绝移动卡牌，非法初始局面不覆盖原局", async () => {
  await store().start({ ...config, mode: "单挑模式" });
  const before = saved();
  store().movePileCard(
    "deck",
    requireAt(before.state.deck, 0, "存档牌堆").id,
    "hand",
  );
  await store().start({
    ...config,
    setup: {
      座位: [player, bot],
      初始局面: { 座位: [{ 手牌: ["不存在的牌"] }, {}] },
    },
  });
  expect(store().error?.kind).toBe("illegalAction");
  expect(saved()).toEqual(before);
});

test("导入时拒绝篡改的状态、非法指令及未知版本", async () => {
  await store().start(config);
  const snapshot = saved();
  const parse = () => decodeSave(JSON.stringify(snapshot));
  snapshot.state.round++;
  await expect(parse()).rejects.toThrow();
  snapshot.state.round--;
  await expect(
    decodeSave(JSON.stringify({ ...snapshot, version: 1 })),
  ).rejects.toThrow();
  snapshot.record = {
    ...snapshot.record,
    commands: [
      { kind: "action", action: { kind: "draw", count: 999 }, seat: 0 },
    ],
  };
  await expect(parse()).rejects.toThrow();
});

test("暂停取消在途决策，恢复后重新请求，旧结果不能进入存档", async () => {
  const started = Promise.withResolvers<AbortSignal>();
  const delayed = Promise.withResolvers<void>();
  let draws = 0;
  const task = store().start(
    { mode: "单挑模式", setup: { 座位: [bot, player] }, seed: 42 },
    {
      0: async (request, signal) => {
        if (request.prompt.kind === "draw" && ++draws === 1) {
          if (!signal) throw new Error("缺少取消信号");
          started.resolve(signal);
          await delayed.promise;
          return { kind: "draw", count: 1 };
        }
        return decideIdle(request);
      },
    },
  );
  const first = await started.promise;
  store().pause(true);
  store().pause(false);
  await task;
  delayed.resolve();
  await Promise.resolve();
  expect(first.aborted).toBe(true);
  expect(draws).toBe(2);
  expect(
    saved().record.commands.map(
      (command) => command.kind === "action" && command.action,
    ),
  ).toEqual([{ kind: "draw", count: 0 }, { kind: "end" }]);
});

test("暂停期间不提交人机决策，恢复后仅执行一次，回放期间不能操作", async () => {
  vi.useFakeTimers();
  try {
    const task = store().start({
      mode: "单挑模式",
      setup: { 座位: [bot, player] },
      seed: 42,
    });
    await vi.advanceTimersByTimeAsync(0);
    store().pause(true);
    const before = saved();
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved()).toEqual(before);
    store().pause(false);
    await vi.runAllTimersAsync();
    await task;
    const after = saved();
    expect(after.record.commands).toHaveLength(2);
    store().leave();
    await store().watch(after);
    await store().submit({ kind: "draw", count: 0 });
    expect(store().snapshot()).toBeUndefined();
    expect(store().playback?.index).toBe(0);
    await store().seek(2);
    expect(store().events).toEqual(after.events);
    await store().seek(0);
    expect(store().events).toEqual(before.events);
  } finally {
    vi.useRealTimers();
  }
});

test("黎明分配时存档，恢复后与连续执行得到相同的局面和有序事件", async () => {
  await store().start(config);
  await store().submit({ kind: "skill", skill: "黎明", cards: [], count: 2 });
  const snapshot = saved();
  const preview = snapshot.state.decision?.preview;
  if (preview?.length !== 4) throw new Error("黎明应预览四张牌");
  const [a, b, c, d] = preview;
  if (!a || !b || !c || !d) throw new Error("预览缺牌");
  const answer: Answer = {
    kind: "answer",
    option: "confirm",
    cards: [c.id, a.id, d.id, b.id],
  };
  await store().submit(answer);
  const continuous = saved();
  expect(continuous.state.phase).toBe("play");
  expect(continuous.state.deck.slice(-2)).toEqual([d, b]);
  expect(fighterAt(continuous.state.fighters, 0).hand.slice(-2)).toEqual([
    c,
    a,
  ]);
  expect(fighterAt(continuous.state.fighters, 0).ap).toBe(
    fighterAt(snapshot.state.fighters, 0).ap,
  );
  store().leave();
  store().restore(await decodeSave(JSON.stringify(snapshot)));
  await store().submit({ ...answer, cards: [a.id, a.id, b.id, c.id] });
  expect(saved()).toEqual(snapshot);
  await store().submit(answer);
  expect(saved()).toEqual(continuous);
  await checkReplay(continuous);
});

test("黎明的异步分配能重放、回退并重新读取", async () => {
  await store().start(config);
  await store().submit({ kind: "skill", skill: "黎明", cards: [], count: 1 });
  const snapshot = saved();
  expect(snapshot.state.decision?.preview).toHaveLength(2);
  store().leave();
  await store().watch(snapshot);
  await store().seek(1);
  expect(store().game?.preview).toEqual(snapshot.state.decision?.preview);
  await store().seek(0);
  expect(store().game?.preview).toHaveLength(0);
  await store().seek(1);
  expect(store().events).toEqual(snapshot.events);
  await checkReplay(snapshot);
});

test("连续定位只发布最后一帧，退出后丢弃未完成的回放", async () => {
  await store().start(config);
  await store().submit({ kind: "skill", skill: "黎明", cards: [], count: 1 });
  const snapshot = saved();
  store().leave();
  await store().watch(snapshot);
  const replayControls = tableControls(store(), store);
  if (replayControls.kind !== "replay") throw new Error("缺少回放操作");
  const first = replayControls.seek(1);
  await Promise.resolve();
  await Promise.all([first, store().seek(0), store().seek(1), store().seek(0)]);
  expect(store().playback?.index).toBe(0);
  expect(store().game?.preview).toHaveLength(0);
  const pending = store().seek(1);
  await Promise.resolve();
  store().leave();
  await pending;
  expect(store().game).toBeUndefined();
  expect(store().playback).toBeUndefined();
  await store().watch(snapshot);
  await replayControls.seek(1);
  expect(store().playback?.index).toBe(0);
});
test("指令无效时停在已发布的帧，仍能回退和再次定位", async () => {
  await store().start(config);
  await store().submit({ kind: "draw", count: 0 });
  const snapshot = saved();
  snapshot.record = {
    ...snapshot.record,
    commands: [
      ...snapshot.record.commands,
      { kind: "action", seat: 0, action: { kind: "draw", count: 999 } },
    ],
  };
  store().leave();
  await store().watch(snapshot);
  await store().seek(1);
  await store().seek(2);
  expect(store().playback).toMatchObject({ index: 1, failedAt: 2 });
  await store().seek(0);
  await store().seek(1);
  expect(store().playback?.failedAt).toBeUndefined();
  expect(store().events).toEqual(snapshot.events);
});

test("全人机可暂停切换视角并接管，读档保留控制权", async () => {
  const pending = store().start({
    ...config,
    setup: { ...config.setup, 座位: [{ ...player, local: false }, bot] },
  });
  await vi.waitFor(() => {
    if (store().failure) throw store().failure?.cause;
    expect(store().observation, JSON.stringify(store().error)).toBeDefined();
  });
  store().freeze(true);
  store().observe(1);
  expect(store().game?.seat).toBe(1);
  expect(store().game?.offers).toEqual([]);
  store().observe();
  expect(store().game?.seat).toBe(0);
  store().takeover();
  await pending;
  await vi.waitFor(() => expect(store().busy).toBe(false));
  expect(store().game?.offers.length).toBeGreaterThan(0);
  const snapshot = saved();
  await checkReplay(snapshot);
  store().leave();
  store().restore(snapshot);
  expect(store().game?.offers.length).toBeGreaterThan(0);
});

test("全人机对局结算显示获胜座位，回放保持一致", async () => {
  await store().start(
    {
      ...config,
      setup: { ...config.setup, 座位: [{ ...player, local: false }, bot] },
    },
    { 0: decideBasic, 1: decideIdle },
  );
  expect(store().game?.result).toBe("completed");
  expect(store().game?.winners).toEqual([1]);
  await checkReplay(saved());
});
