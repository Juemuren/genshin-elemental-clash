import { simulationDivision } from "@gec/content/mode-setup";
import { sampleMatch } from "@gec/content/mode-simulation";
import { visibleRelation } from "@gec/content/mode-view";
import {
  createSearchBot,
  decideBasic,
  decisionContext,
  languageDecision,
  type SearchDecision,
} from "@gec/controllers";
import { isLegal } from "@gec/engine/core";
import { fighterAt } from "@gec/engine/types";
import { expect, test, vi } from "vitest";
import { createExecution } from "../../../application/execution";

const seats = [
  { character: "琴", deputy: "迪卢克", role: "主公", local: true },
  { character: "七七", deputy: "刻晴", role: "反贼", local: false },
  { character: "莫娜", deputy: "阿贝多", role: "忠臣", local: false },
  { character: "霄宫", deputy: "八重神子", role: "内奸", local: false },
];
test.each(["训练模式", "单挑模式", "弑神模式", "身份模式", "国战模式"])(
  "%s 的非首座人机实际搜索合法操作",
  async (mode) => {
    const count = mode === "训练模式" || mode === "单挑模式" ? 2 : 4;
    const match = createExecution(mode, {
      座位: seats.slice(0, count).map(({ character, deputy, role, local }) => ({
        character,
        local,
        deputy: mode === "国战模式" ? deputy : undefined,
        role: mode === "身份模式" ? role : undefined,
      })),
    });
    let { state } = await match.engine.start(42);
    for (let i = 0; i < 40; i++) {
      const seat = state.decision?.seat ?? state.turn;
      const input = match.request(state, seat);
      if (!input) throw new Error("缺少请求");
      if (seat === 1 && input.prompt.kind === "draw") {
        const before = structuredClone(input);
        const simulation = sampleMatch(input, 123);
        if (!simulation) throw new Error("无法采样");
        expect(simulation.request(simulation.state)).toEqual(input);
        expect(simulation.rewards(simulation.state)).toBeUndefined();
        expect(input).toEqual(before);
        if (mode === "弑神模式") {
          expect(visibleRelation(input.state, 2)).toBe("ally");
          expect(visibleRelation(input.state, 0)).toBe("enemy");
          if (simulation.state.decision)
            throw new Error("摸牌阶段不应等待询问");
          const win = simulation.rewards({
            ...simulation.state,
            result: "defeat",
            winningTeam: "神",
          });
          expect(seats.map((_, i) => win?.(i))).toEqual([1, -1, -1, -1]);
          const draw = simulation.rewards({
            ...simulation.state,
            result: "draw",
          });
          expect(seats.map((_, i) => draw?.(i))).toEqual([0, 0, 0, 0]);
        }
        if (mode === "身份模式" || mode === "国战模式") {
          expect(visibleRelation(input.state, 2)).toBe("unknown");
        }
        const decisions: SearchDecision[] = [];
        const bot = createSearchBot(
          sampleMatch,
          { iterations: 4, depth: 4 },
          (d) => decisions.push(d),
        );
        const action = await bot(input);
        expect(isLegal(input.offers, action)).toBe(true);
        expect(decisions).toMatchObject([{ kind: "search", iterations: 4 }]);
        return;
      }
      const result = await match.act(
        state,
        seat,
        input.prompt.kind === "play" ? { kind: "end" } : decideBasic(input),
      );
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      state = result.state;
    }
    throw new Error("未进入摸牌阶段");
  },
);

test("弑神多人推演会在下一位行动者的同一可见局面尝试不同操作", async () => {
  const match = createExecution("弑神模式", {
    座位: seats.map(({ character, local }) => ({ character, local })),
  });
  let { state } = await match.engine.start(42);
  while (state.decision) {
    const seat = state.decision.seat;
    const request = match.request(state, seat);
    if (!request) throw new Error("缺少开局询问");
    const result = await match.act(state, seat, decideBasic(request));
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    state = result.state;
  }
  // 限制首座的出牌分支，让有限预算能深入下一回合。
  const active = fighterAt(state.fighters, state.turn);
  state.deck.push(...active.hand.splice(0));
  active.ap = 1;
  const input = match.request(state, state.turn);
  if (!input) throw new Error("缺少先手请求");
  const branches = new Map<string, Set<string>>();
  const bot = createSearchBot(
    (root, seed) => {
      const rules = sampleMatch(root, seed);
      if (!rules) return;
      return {
        ...rules,
        advance(current, action) {
          const request = rules.request(current);
          if (
            request?.prompt.kind === "draw" &&
            request.state.seat !== input.state.seat
          ) {
            const key = JSON.stringify(request);
            const actions = branches.get(key) ?? new Set<string>();
            actions.add(JSON.stringify(action));
            branches.set(key, actions);
          }
          return rules.advance(current, action);
        },
      };
    },
    { iterations: 64, depth: 5 },
  );
  await bot(input);
  expect([...branches.values()].some((actions) => actions.size > 1)).toBe(true);
});

test("关卡和未注册模式不提供常规模拟", () => {
  expect(simulationDivision("故事模式")).toBeUndefined();
  expect(simulationDivision("未注册模式")).toBeUndefined();
});

test("身份目标随存活人数变化，查询目标和构造模型输入不会触发采样", async () => {
  const match = createExecution("身份模式", {
    座位: seats.map(({ character, role, local }) => ({
      character,
      role,
      local,
    })),
  });
  let { state } = await match.engine.start(42);
  while (state.decision) {
    const seat = state.decision.seat;
    const request = match.request(state, seat);
    if (!request) throw new Error("缺少开局询问");
    const result = await match.act(state, seat, decideBasic(request));
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    state = result.state;
  }
  const simulate = vi.fn(sampleMatch);
  function contextFor(seat: number) {
    const request = match.request({ ...state, turn: seat }, seat);
    if (!request) throw new Error("缺少回合请求");
    return decisionContext(request, simulate);
  }
  const spy = contextFor(3);
  expect(spy.target(0)).toEqual({
    relation: "enemy",
    objective: "reachDuel",
    key: true,
  });
  expect(spy.target(1).relation).toBe("unknown");
  expect(contextFor(1).target(0).objective).toBe("defeatKey");
  expect(contextFor(2).target(0)).toEqual({
    relation: "ally",
    objective: "defendKey",
    key: true,
  });
  const model = languageDecision(spy.request);
  expect(model.kind).toBe("choice");
  if (model.kind === "choice")
    expect(structuredClone(model.data)).toEqual(model.data);
  expect(simulate).not.toHaveBeenCalled();
  expect(spy.sample(42)?.state.turn).toBe(3);
  expect(simulate).toHaveBeenCalledOnce();
  fighterAt(state.fighters, 1).dead = true;
  fighterAt(state.fighters, 2).dead = true;
  expect(contextFor(3).target(0).objective).toBe("duel");
});

async function beforeAttack(hand: string[]) {
  const match = createExecution("训练模式", {
    座位: [
      { character: "琴", local: false },
      { character: "可莉", local: true },
    ],
    初始局面: { 座位: [{ 手牌: ["普通攻击", ...hand] }, { 手牌: [] }] },
  });
  const bot = createSearchBot(sampleMatch, { iterations: 12, depth: 5 });
  const start = await match.engine.start(42);
  const draw = await match.act(start.state, 0, { kind: "draw", count: 0 });
  if (!draw.ok) throw new Error(JSON.stringify(draw.error));
  const play = match.request(draw.state, 0);
  if (!play) throw new Error("缺少出牌请求");
  return { match, bot, play, draw };
}
async function attackKlee(hand: string[]) {
  const { match, draw, bot } = await beforeAttack(hand);
  const [attack] = fighterAt(draw.state.fighters, 0).hand;
  if (!attack) throw new Error("缺少起手牌");
  const hit = await match.act(draw.state, 0, {
    kind: "play",
    card: attack.id,
    target: 1,
  });
  if (!hit.ok) throw new Error(JSON.stringify(hit.error));
  const input = match.request(hit.state, 0);
  if (!input) throw new Error(JSON.stringify(hit.state.decision?.title));
  expect(input.prompt).toMatchObject({
    kind: "answer",
    title: { kind: "selectCards", skill: "卖萌" },
  });
  return { match, state: hit.state, input, action: await bot(input) };
}
test("MCTS 响应卖萌时交出普通攻击，保留能让可莉抵消伤害的牌", async () => {
  const { match, state, input, action } = await attackKlee([
    "格挡",
    "甜甜花酿鸡",
    "普通攻击",
  ]);
  const gift = input.state.player.hand.find((c) => c.kind === "普通攻击");
  if (!gift) throw new Error("缺少可交出的普通攻击");
  expect(action).toEqual({
    kind: "answer",
    option: "confirm",
    cards: [gift.id],
  });
  const result = await match.act(state, 0, action);
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  const klee = fighterAt(result.state.fighters, 1);
  expect(klee.hand.map((c) => c.id)).toContain(gift.id);
  expect(klee.hp).toBe(3);
});

test.each(["格挡", "闪避", "甜甜花酿鸡"])(
  "MCTS 不向可莉交出仅剩的%s",
  async (kind) => {
    const { action } = await attackKlee([kind]);
    expect(action).toEqual({ kind: "answer", option: "pass", cards: [] });
  },
);

test.each([{ hand: [] }, { hand: ["格挡"] }])(
  "MCTS 没有合适的交牌时不浪费普通攻击（$hand）",
  async ({ hand }) => {
    const { bot, play } = await beforeAttack(hand);
    expect(await bot(play)).toMatchObject({ kind: "end" });
  },
);
