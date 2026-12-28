import { createDeck } from "@gec/content/cards";
import {
  type DecisionRequest,
  decideBasic,
  type MatchSimulation,
  searchMatch,
} from "@gec/controllers";
import type { SettledState } from "@gec/engine/control";
import { fighterAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { createDuelSimulation } from "../../fixtures/duel-simulation";

const duel = createDuelSimulation();

async function opening(seed = 42) {
  const { state } = await duel.engine.start(seed);
  const input = duel.request(state, 0);
  if (!input) throw new Error("缺少先手请求");
  return { state, input };
}

test("单挑采样保留可见请求和整副牌，独立于真实暗牌和种子", async () => {
  const { state, input } = await opening();
  const sample = await duel.sampleOpening(input, 101);
  expect(duel.request(sample, 0)).toEqual(input);
  expect(
    [...sample.deck, ...sample.fighters.flatMap((f) => f.hand)].sort(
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
  expect(await duel.sampleOpening(changed, 101)).toEqual(sample);
  const other = await duel.sampleOpening(input, 102);
  expect(other.deck).not.toEqual(sample.deck);
  expect(fighterAt(other.fighters, 1).hand).not.toEqual(
    fighterAt(sample.fighters, 1).hand,
  );
  input.state.round++;
  await expect(duel.sampleOpening(input, 101)).rejects.toThrow();
});

async function simulate(input: DecisionRequest, seed: number, limit = 500) {
  const start = performance.now();
  let state: SettledState = await duel.sampleOpening(input, seed);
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

const simulation: MatchSimulation<SettledState> = {
  sample: (input, i) => duel.sampleOpening(input, 1000 + i),
  request(state) {
    if (state.result) return;
    const request = duel.request(state, state.decision?.seat ?? state.turn);
    if (!request) throw new Error("模拟缺少决策");
    return request;
  },
  async advance(state, action) {
    const result = await duel.act(
      state,
      state.decision?.seat ?? state.turn,
      action,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.state;
  },
  evaluate(state) {
    function score(seat: number) {
      const f = fighterAt(state.fighters, seat);
      return f.hp + f.sp + 0.3 * f.hand.length;
    }
    const value = state.result
      ? { victory: 1, defeat: -1, draw: 0 }[state.result]
      : Math.tanh((score(0) - score(1)) / 6);
    return (seat) => (seat === 0 ? value : -value);
  },
};

test("单挑搜索跨采样扩展子树，返回原局可执行的操作", async () => {
  const { input, state } = await opening();
  const budget = { iterations: 32, depth: 8 };
  const result = await searchMatch(input, simulation, budget);
  expect(result.maxDepth).toBeGreaterThan(1);
  expect(result.moves.length).toBeGreaterThan(1);
  expect((await duel.act(state, 0, result.action)).ok).toBe(true);
  expect(await searchMatch(input, simulation, budget)).toEqual(result);
  const timeout = await searchMatch(input, simulation, {
    ...budget,
    expired: () => true,
  });
  expect(timeout.action).toEqual(decideBasic(input));
});

test.runIf(process.env.DUEL_BENCH === "1")(
  "单挑 MCTS 搜索预算",
  async () => {
    for (const seed of [42, 43, 44]) {
      const { input } = await opening(seed);
      for (const iterations of [16, 64, 128]) {
        const start = performance.now();
        const result = await searchMatch(input, simulation, {
          iterations,
          depth: 8,
        });
        console.info(
          JSON.stringify({
            seed,
            iterations,
            ms: Math.round(performance.now() - start),
            depth: result.maxDepth,
            basic: decideBasic(input),
            action: result.action,
            visits: result.moves.map((m) => m.visits),
          }),
        );
      }
    }
  },
  60000,
);
