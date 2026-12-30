import { createSearchBot, decideBasic, type SearchDecision } from "@gec/ai";
import { cards, createDeck } from "@gec/content/cards";
import { sampleMatch } from "@gec/content/mode-simulation";
import type { DecisionRequest } from "@gec/controllers";
import type { SettledState } from "@gec/engine/control";
import { fighterAt } from "@gec/engine/types";
import { expect, test, vi } from "vitest";
import {
  searchController,
  searchSettings,
} from "../../../src/application/ai/search-runtime";
import { createExecution } from "../../../src/application/match/execution";

const characters = ["琴", "琴"] as const;

const duel = createExecution(
  "单挑模式",
  { 座位: characters.map((character, i) => ({ character, local: i === 0 })) },
  { continueAfterElimination: true },
);
function sample(input: DecisionRequest, seed: number) {
  const state = sampleMatch(input, seed)?.state;
  if (!state) throw new Error("无法重建单挑局面");
  return state;
}

async function opening(seed = 42) {
  const { state } = await duel.engine.start(seed);
  const input = duel.request(state, 0);
  if (!input) throw new Error("缺少先手请求");
  return { state, input };
}

test("单挑采样保留可见请求和整副牌，独立于真实暗牌和种子", async () => {
  const { state, input } = await opening();
  const initial = sample(input, 101);
  expect(duel.request(initial, 0)).toEqual(input);
  expect(
    [...initial.deck, ...initial.fighters.flatMap((f) => f.hand)].sort(
      (a, b) => a.id - b.id,
    ),
  ).toEqual(createDeck());
  const opponent = fighterAt(state.fighters, 1);
  const count = opponent.hand.length;
  state.deck.push(...opponent.hand);
  opponent.hand = state.deck.splice(0, count);
  state.seed = 123;
  const changed = duel.request(state, 0);
  if (!changed) throw new Error("缺少先手请求");
  expect(sample(changed, 101)).toEqual(initial);
  const other = sample(input, 102);
  expect(other.deck).not.toEqual(initial.deck);
  expect(fighterAt(other.fighters, 1).hand).not.toEqual(
    fighterAt(initial.fighters, 1).hand,
  );
  input.state.deckCount++;
  expect(sampleMatch(input, 101)).toBeUndefined();
});

test("同角色后手按座位保留自己的手牌和公开装备，暗置牌不参与推断", async () => {
  const { state } = await opening();
  state.turn = 1;
  state.round = 4;
  state.discard.push(...state.deck.splice(0, 3));
  const index = state.deck.findIndex(
    (card) => cards[card.kind]?.template?.类型 === "装备牌",
  );
  if (index < 0) throw new Error("缺少用于测试的装备");
  const opponent = fighterAt(state.fighters, 0);
  opponent.piles.装备区 = state.deck.splice(index, 1);
  const input = duel.request(state, 1);
  if (!input) throw new Error("缺少后手请求");
  const projected = sample(input, 2);
  expect(sampleMatch(input, 2)?.request(projected)).toEqual(input);
  expect(projected.discard).toHaveLength(3);
  const all = [
    ...projected.deck,
    ...projected.discard,
    ...projected.fighters.flatMap((f) => [
      ...f.hand,
      ...Object.values(f.piles).flat(),
    ]),
  ];
  expect(all.sort((a, b) => a.id - b.id)).toEqual(createDeck());
  fighterAt(projected.fighters, 1).hand.length = 0;
  expect(input.state.player.hand).toHaveLength(4);
  fighterAt(input.state.fighters, 0).fighter.piles.装备区 = [
    { id: -1, faceDown: true },
  ];
  expect(sampleMatch(input, 2)).toBeUndefined();
});

async function simulate(input: DecisionRequest, seed: number, limit = 500) {
  const start = performance.now();
  let state: SettledState = sample(input, seed);
  const sampling = performance.now() - start;
  const steps = [];
  while (!state.result && steps.length < limit) {
    const seat = state.decision?.seat ?? state.turn;
    const request = duel.request(state, seat);
    if (!request) throw new Error("模拟缺少决策");
    const action = decideBasic(request);
    const before = performance.now();
    const result = await duel.act(state, seat, action);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    steps.push({
      round: state.round,
      kind: action.kind,
      ms: performance.now() - before,
    });
    state = result.state;
  }
  return { sampling, steps, result: state.result };
}

test("模拟双方从各自视角决策直至结算", async () => {
  const { input } = await opening();
  const game = await simulate(input, 101);
  expect(game.result).toBeDefined();
  expect(game.steps.map((step) => step.kind)).toContain("answer");
});

test.runIf(process.env.DUEL_BENCH === "1").each([8, 500])(
  "单挑开局采样与模拟基准（最多 %i 步）",
  async (limit) => {
    const { input } = await opening();
    for (let i = 0; i < 5; i++) await simulate(input, 200 + i, limit);
    const games = [];
    const start = performance.now();
    for (let i = 0; i < 50; i++)
      games.push(await simulate(input, 1000 + i, limit));
    const elapsed = performance.now() - start;
    const steps = games.flatMap((g) => g.steps);
    function mean(values: number[]) {
      return values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : undefined;
    }
    console.info({
      limit,
      games: games.length,
      finished: games.filter((g) => g.result).length,
      elapsed,
      perSecond: (games.length * 1000) / elapsed,
      samplingMs: mean(games.map((g) => g.sampling)),
      steps: steps.length,
      dispatchMs: mean(steps.map((s) => s.ms)),
      firstRoundMs: mean(steps.filter((s) => s.round === 1).map((s) => s.ms)),
      laterMs: mean(steps.filter((s) => s.round > 1).map((s) => s.ms)),
      discards: steps.filter((s) => s.kind === "discard").length,
    });
  },
  60000,
);

test("单挑搜索跨采样扩展子树，返回原局可执行的操作", async () => {
  const { input, state } = await opening();
  const budget = { iterations: 32, depth: 8 };
  const decisions: SearchDecision[] = [];
  const bot = createSearchBot(sampleMatch, budget, (d) => decisions.push(d));
  const action = await bot(input);
  const first = decisions[0];
  if (first?.kind !== "search") throw new Error("开局没有搜索");
  expect(first.maxDepth).toBeGreaterThan(1);
  expect(first.iterations).toBe(budget.iterations);
  expect((await duel.act(state, 0, action)).ok).toBe(true);
  expect(await createSearchBot(sampleMatch, budget)(input)).toEqual(action);
});

test("无法还原的请求和超时仅回退本次，取消不触发回退", async () => {
  const { input } = await opening();
  const decisions: SearchDecision[] = [];
  let expired = false;
  const bot = createSearchBot(
    sampleMatch,
    { iterations: 2, depth: 2, expired: () => expired },
    (d) => decisions.push(d),
  );
  const incomplete = structuredClone(input);
  incomplete.offers = [input.offers[0], ...input.offers.slice(1, -1)];
  expect(await bot(incomplete)).toEqual(decideBasic(incomplete));
  expired = true;
  expect(await bot(input)).toEqual(decideBasic(input));
  expired = false;
  const abort = new AbortController();
  abort.abort();
  await expect(bot(input, abort.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
  await bot(input);
  expect(decisions.map((d) => d.kind)).toEqual([
    "unavailable",
    "timeout",
    "search",
  ]);
});

test("空转时排除再次跳摸和主动议和，仍从当前合法行动选择", async () => {
  const { state } = await opening();
  state.round = 3;
  fighterAt(state.fighters, 0).ap = 1;
  const first = duel.request(state, 0);
  if (!first) throw new Error("缺少摸牌请求");
  expect(first.offers.some((o) => o.key === "offerTruce")).toBe(true);
  const bot = createSearchBot(sampleMatch, { iterations: 1, depth: 1 });
  expect(await bot(first)).toEqual({ kind: "draw", count: 0 });
  first.state.round++;
  const action = await bot(first);
  expect(action.kind).toBe("draw");
  if (action.kind === "draw") expect(action.count).toBeGreaterThan(0);
});

test.runIf(process.env.DUEL_BENCH === "1")(
  "单挑 MCTS 搜索预算",
  async () => {
    for (const seed of [42, 43, 44]) {
      const { input } = await opening(seed);
      for (const iterations of [16, 64, 128]) {
        const decisions: SearchDecision[] = [];
        const bot = createSearchBot(
          sampleMatch,
          { iterations, depth: 8 },
          (d) => decisions.push(d),
        );
        const start = performance.now();
        const action = await bot(input);
        console.info(
          JSON.stringify({
            seed,
            ms: Math.round(performance.now() - start),
            ...decisions[0],
            basic: decideBasic(input),
            action,
          }),
        );
      }
    }
  },
  60000,
);

test("中断单挑搜索释放线程，下一次决策超时才回退基础人机", async () => {
  const { input } = await opening();
  const previous = searchSettings.getState();
  const terminate = vi.fn();
  const postMessage = vi.fn();
  vi.stubGlobal(
    "Worker",
    class {
      terminate = terminate;
      postMessage = postMessage;
    },
  );
  vi.useFakeTimers();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  try {
    searchSettings.setState({ enabled: true });
    const bot = searchController(previous.profile);
    const abort = new AbortController();
    const pending = bot.decide(input, abort.signal);
    abort.abort();
    await expect(pending).rejects.toBe(abort.signal.reason);
    expect(terminate).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    const resumed = bot.decide(input);
    await vi.advanceTimersByTimeAsync(previous.profile.seconds * 1000);
    expect(await resumed).toEqual(decideBasic(input));
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(terminate).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledOnce();
  } finally {
    searchSettings.setState(previous);
    warn.mockRestore();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
