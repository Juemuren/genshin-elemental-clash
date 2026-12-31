import { decideBasic, decideIdle } from "@gec/ai";
import { type BotController, human } from "@gec/controllers";
import { expect, test } from "vitest";
import { withThinkingTime } from "../../../src/game/execution/thinking-time";
import { evaluate, playTrial } from "../../fixtures/evaluation";

const scenario = {
  mode: "单挑模式",
  setup: {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
  },
  maxDecisions: 500,
  candidate: () => decideBasic,
  opponent: () => decideBasic,
};

test("相同策略轮换座位时结算阵营一致，胜负相反，模拟等待不计入决策", async () => {
  const report = await evaluate({
    ...scenario,
    candidate: () => withThinkingTime(decideBasic, 60000, 60000),
    seeds: [42],
    seats: [0, 1],
  });
  const [first, second] = report.games;
  expect(first?.winner).toBeDefined();
  expect(first?.winner).toBe(second?.winner);
  expect(report).toMatchObject({ wins: 1, losses: 1, draws: 0, winRate: 0.5 });
  expect(report.response.count).toBeGreaterThan(0);
  expect(report.total.count).toBe(report.turn.count + report.response.count);
});

test("仅采集参测座位的可见快照，修改请求不污染样本或实际对局", async () => {
  let samples = 0;
  const candidate: BotController = (request) => {
    const action = decideBasic(request);
    request.state.player.hand.length = 0;
    return action;
  };
  const result = await playTrial({
    ...scenario,
    seed: 42,
    candidateSeat: 1,
    candidate: () => candidate,
    onSample(request, action) {
      expect(request.state.seat).toBe(1);
      expect(request.state.fighters[0]?.fighter).not.toHaveProperty("hand");
      if (!samples) expect(request.state.player.hand.length).toBeGreaterThan(0);
      expect(human(request)(action)).toEqual(action);
      samples++;
    },
  });
  expect(samples).toBeGreaterThan(0);
  expect(samples).toBe(result.turn.length + result.response.length);
});

test("超限和非法指令均不能计入已完成的对局", async () => {
  const trial = { ...scenario, seed: 1, candidateSeat: 0 };
  await expect(
    playTrial({ ...trial, maxDecisions: 1, candidate: () => decideIdle }),
  ).rejects.toThrow("决策超限");
  await expect(
    playTrial({
      ...trial,
      candidate: () => () => ({ kind: "draw", count: 999 }),
    }),
  ).rejects.toThrow("非法操作");
});

test("取消会中断忽略信号的异步策略，不采集未提交的样本", async () => {
  const abort = new AbortController();
  const candidate: BotController = () => {
    abort.abort();
    return new Promise(() => {});
  };
  const pending = playTrial({
    ...scenario,
    candidate: () => candidate,
    seed: 42,
    candidateSeat: 0,
    signal: abort.signal,
    onSample() {
      throw new Error("不应发布样本");
    },
  });
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
});

test("议和计入总局数，不计入胜负", async () => {
  const truce: BotController = (request) =>
    request.offers.find(
      ({ action }) =>
        (action.kind === "mode" && action.option === "offerTruce") ||
        (action.kind === "answer" && action.option === "acceptTruce"),
    )?.action ?? decideIdle(request);
  const report = await evaluate({
    ...scenario,
    candidate: () => truce,
    opponent: () => truce,
    seeds: [1, 2],
    seats: [0],
  });
  expect(report).toMatchObject({ wins: 0, losses: 0, draws: 2, winRate: 0 });
});

test("多人局按参测阵营计分，参测座位看不到队友手牌", async () => {
  const strike: BotController = (request) =>
    request.offers.find(
      ({ action }) => action.kind === "play" && action.target === 0,
    )?.action ?? decideIdle(request);
  const result = await playTrial({
    mode: "弑神模式",
    seed: 17,
    candidateSeat: 1,
    maxDecisions: 40,
    setup: {
      座位: [
        { character: "公子", local: true },
        { character: "琴", local: false },
        { character: "迪卢克", local: false },
        { character: "七七", local: false },
      ],
      初始局面: {
        座位: [
          { 体力: 1, 手牌: [] },
          { 手牌: ["普通攻击"] },
          { 手牌: [] },
          { 手牌: [] },
        ],
      },
    },
    candidate: () => strike,
    opponent: () => decideIdle,
    onSample(request) {
      expect(request.state.fighters[2]?.fighter).not.toHaveProperty("hand");
    },
  });
  expect(result).toMatchObject({ team: "人", winner: "人" });
});
