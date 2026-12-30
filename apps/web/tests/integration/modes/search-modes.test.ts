import { simulationDivision } from "@gec/content/mode-setup";
import { sampleMatch, samplePublicPlay } from "@gec/content/mode-simulation";
import { visibleRelation } from "@gec/content/mode-view";
import {
  createSearchBot,
  decideBasic,
  decisionContext,
  languageDecision,
  type SearchDecision,
} from "@gec/controllers";
import type { SettledState } from "@gec/engine/control";
import { isLegal } from "@gec/engine/core";
import { type Action, fighterAt } from "@gec/engine/types";
import { expect, test, vi } from "vitest";
import { createExecution } from "../../../src/application/execution";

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

test("回合外首个响应从公开出牌恢复，普通请求和攻击者暗牌不进入重放历史", async () => {
  const match = createExecution("训练模式", {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
    初始局面: { 座位: [{ 手牌: ["普通攻击", "格挡"] }, { 手牌: ["闪避"] }] },
  });
  const start = await match.engine.start(42);
  const draw = await match.act(start.state, 0, { kind: "draw", count: 0 });
  if (!draw.ok) throw new Error("无法进入出牌阶段");
  const [attack] = fighterAt(draw.state.fighters, 0).hand;
  if (!attack) throw new Error("缺少攻击牌");
  const hit = await match.act(draw.state, 0, {
    kind: "play",
    card: attack.id,
    target: 1,
  });
  if (!hit.ok) throw new Error("攻击失败");
  const input = match.botRequest(hit.state, 1);
  if (!input?.publicPlay) throw new Error("缺少公开出牌记录");
  const { publicPlay, ...current } = input;
  expect(current).toEqual(match.request(hit.state, 1));
  expect(publicPlay.before.seat).toBe(1);
  expect(publicPlay.before.fighters[0]?.fighter).not.toHaveProperty("hand");
  expect(publicPlay.before.player.hand.map((c) => c.kind)).toEqual(["闪避"]);
  const observe = vi.fn();
  const bot = createSearchBot(
    sampleMatch,
    { iterations: 4, depth: 3 },
    undefined,
    observe,
  );
  expect(isLegal(input.offers, await bot(input))).toBe(true);
  expect(observe).toHaveBeenCalledWith(
    expect.objectContaining({
      timing: "response",
      replay: "publicPlay",
      iterations: 4,
    }),
  );
});

test("公开转化用牌按材料顺序重放，不能借用响应者的手牌", async () => {
  const match = createExecution("训练模式", {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
    初始局面: {
      座位: [{ 手牌: ["决斗之枪", "闪避", "格挡"] }, { 手牌: ["闪避"] }],
    },
  });
  const start = await match.engine.start(42);
  const draw = await match.act(start.state, 0, { kind: "draw", count: 0 });
  if (!draw.ok) throw new Error("未进入出牌阶段");
  const player = fighterAt(draw.state.fighters, 0);
  const weapon = player.hand.find((card) => card.kind === "决斗之枪");
  if (!weapon) throw new Error("缺少武器");
  player.hand = player.hand.filter((card) => card !== weapon);
  player.piles.装备区 = [weapon];
  const cards = player.hand.map((card) => card.id).reverse();
  const action: Action = {
    kind: "skill",
    skill: "斗士",
    当作: "普通攻击",
    targets: [1],
    cards,
  };
  const result = await match.act(draw.state, 0, action);
  if (!result.ok) throw new Error("转化失败");
  const input = match.botRequest(result.state, 1);
  if (!input?.publicPlay) throw new Error("缺少公开转化事件");
  const { publicPlay, ...request } = input;
  const replay = samplePublicPlay(publicPlay, 1000);
  if (!replay) throw new Error("未恢复转化操作");
  expect(replay.action).toEqual(action);
  const next = await replay.rules.advance(replay.rules.state, replay.action);
  expect(replay.rules.request(next)).toEqual(request);
  const own = request.state.player.hand[0];
  if (!own || !publicPlay.conversion) throw new Error("缺少材料");
  expect(
    samplePublicPlay(
      {
        ...publicPlay,
        conversion: {
          ...publicPlay.conversion,
          materials: [publicPlay.card, own.id],
        },
      },
      1000,
    ),
  ).toBeUndefined();
});

test("同时拼点从本座位恢复，对手未公开的提交不改变本人的请求和搜索", async () => {
  const match = createExecution("训练模式", {
    座位: [
      { character: "琴", local: true },
      { character: "迪卢克", local: false },
    ],
    初始局面: {
      座位: [
        { 手牌: ["蔓生飞叶", "普通攻击", "格挡"] },
        { 手牌: ["闪避", "格挡"] },
      ],
    },
  });
  const start = await match.engine.start(42);
  const draw = await match.act(start.state, 0, { kind: "draw", count: 0 });
  if (!draw.ok) throw new Error("未进入出牌阶段");
  const card = fighterAt(draw.state.fighters, 0).hand.find(
    (c) => c.kind === "蔓生飞叶",
  );
  if (!card) throw new Error("缺少拼点牌");
  const play = await match.act(draw.state, 0, {
    kind: "play",
    card: card.id,
    target: 1,
  });
  if (!play.ok) throw new Error("未发起拼点");
  const input = match.botRequest(play.state, 1);
  if (!input?.publicPlay) throw new Error("缺少公开出牌");
  const decide = async (request: typeof input) => {
    const observe = vi.fn();
    const bot = createSearchBot(
      sampleMatch,
      { iterations: 4, depth: 3 },
      undefined,
      observe,
    );
    const action = await bot(request);
    expect(observe).toHaveBeenCalledWith(
      expect.objectContaining({ replay: "publicPlay", iterations: 4 }),
    );
    expect(isLegal(request.offers, action)).toBe(true);
    return action;
  };
  const expected = await decide(input);
  const hand = fighterAt(play.state.fighters, 0).hand;
  expect(hand).toHaveLength(2);
  for (const material of hand) {
    const chosen = await match.act(play.state, 0, {
      kind: "answer",
      option: "confirm",
      cards: [material.id],
    });
    if (!chosen.ok) throw new Error("提交失败");
    const next = match.botRequest(chosen.state, 1);
    if (!next) throw new Error("缺少对手提交后的请求");
    expect(next).toEqual(input);
    expect(await decide(next)).toEqual(expected);
  }
});

test("关卡和未注册模式不提供常规模拟", () => {
  expect(simulationDivision("故事模式")).toBeUndefined();
  expect(simulationDivision("未注册模式")).toBeUndefined();
});

async function identityOpening(players = seats) {
  const match = createExecution("身份模式", {
    座位: players.map(({ character, role, local }) => ({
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
  return { match, state };
}

test("交换未公开的反贼和忠臣不改变主公的请求和固定种子推演", async () => {
  async function opening(rebel: number, loyalist: number) {
    const players = structuredClone(seats);
    fighterAt(players, rebel).role = "反贼";
    fighterAt(players, loyalist).role = "忠臣";
    const { match, state } = await identityOpening(players);
    const input = match.request(state, 0);
    if (!input) throw new Error("缺少主公开局请求");
    const simulation = sampleMatch(input, 123);
    if (!simulation) throw new Error("无法采样身份局");
    const decisions: SearchDecision[] = [];
    const action = await createSearchBot(
      sampleMatch,
      {
        iterations: 4,
        depth: 4,
      },
      (decision) => decisions.push(decision),
    )(input);
    expect(decisions).toMatchObject([{ kind: "search", iterations: 4 }]);
    return {
      input,
      state: simulation.state,
      teams: simulation.teamsFor(simulation.state),
      action,
    };
  }
  expect(await opening(1, 2)).toEqual(await opening(2, 1));
});

test("身份目标随存活人数变化，查询目标和构造模型输入不会触发采样", async () => {
  const { match, state } = await identityOpening();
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

async function beforeAttack(hand: string[], kleeAP?: number) {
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
  if (kleeAP !== undefined) fighterAt(draw.state.fighters, 1).ap = kleeAP;
  const play = match.request(draw.state, 0);
  if (!play) throw new Error("缺少出牌请求");
  return { match, bot, play, draw };
}

test("人机只保留本人当前回合的完整次数和旧回合的首次发动记录", async () => {
  const { match, draw } = await beforeAttack([]);
  const state = draw.state;
  state.turnNumber = 101;
  const history = Array.from({ length: 100 }, (_, i) => ({
    seat: 0,
    skill: "风花",
    turn: i + 1,
    phase: `${i + 1}:play`,
    round: i + 1,
    cards: ["private"],
  }));
  const current = {
    seat: 0,
    skill: "风花",
    turn: 101,
    phase: "101:play",
    round: 101,
  };
  state.activations = [...history, current, current, { ...current, seat: 1 }];
  const input = match.request(state, 0);
  if (!input) throw new Error("缺少出牌请求");
  expect(input.state.activations).toEqual([
    { seat: 0, skill: "风花", turn: 1, phase: "1:play", round: 1 },
    current,
    current,
  ]);
  const simulation = sampleMatch(input, 123);
  if (!simulation) throw new Error("无法恢复发动记录");
  expect(simulation.request(simulation.state)).toEqual(input);
  expect(state.activations).toHaveLength(103);
});

test.each([0, 1])(
  "可莉有 %i AP 时卖萌分支逐步匹配实战且不受推演顺序影响",
  async (ap) => {
    const { match, draw, play } = await beforeAttack(["普通攻击", "格挡"], ap);
    const [attack, ordinary, guard] = play.state.player.hand;
    if (!attack || !ordinary || !guard) throw new Error("缺少攻击或交牌候选");
    const simulation = sampleMatch(play, 123);
    if (!simulation) throw new Error("无法采样攻击前局面");
    type Pair = { actual: SettledState; sampled: SettledState };
    const step = async ({ actual, sampled }: Pair, action: Action) => {
      const seat = actual.decision?.seat ?? actual.turn;
      const result = await match.act(actual, seat, action);
      if (!result.ok) throw new Error(JSON.stringify(result.error));
      const next = await simulation.advance(sampled, action);
      const state = result.state;
      expect(simulation.request(next)).toEqual(
        match.request(state, state.decision?.seat ?? state.turn),
      );
      expect(next.fighters).toEqual(state.fighters);
      return { actual: state, sampled: next };
    };
    const root = await step(
      { actual: draw.state, sampled: simulation.state },
      { kind: "play", card: attack.id, target: 1 },
    );
    expect(root.sampled.decision?.title).toMatchObject({ skill: "卖萌" });
    const snapshot = structuredClone(root);
    const resolve = async (card?: typeof guard) => {
      let pair = await step(
        root,
        card
          ? { kind: "answer", option: "confirm", cards: [card.id] }
          : { kind: "answer", option: "pass", cards: [] },
      );
      if (card) {
        expect(fighterAt(pair.sampled.fighters, 1).hand).toEqual([card]);
      }
      const block = card === guard && ap > 0;
      if (pair.sampled.decision) {
        expect(pair.sampled.decision.title.kind).toBe("guardPrompt");
        expect(
          pair.sampled.decision.options.some((o) => o.id === String(guard.id)),
        ).toBe(block);
        pair = await step(pair, {
          kind: "answer",
          option: block ? String(guard.id) : "pass",
          cards: [],
        });
      }
      expect(pair.sampled.decision).toBeUndefined();
      expect(pair.sampled.phase).toBe("play");
      const klee = fighterAt(pair.sampled.fighters, 1);
      expect(klee.hp).toBe(card && !block ? 3 : 4);
      expect(klee.hand).toEqual(card && !block ? [card] : []);
      expect(fighterAt(pair.sampled.fighters, 0).hand).toEqual(
        [ordinary, guard].filter((c) => c !== card),
      );
      return pair.sampled;
    };
    const candidates = [undefined, ordinary, guard];
    const forward = [];
    for (const card of candidates) forward.push(await resolve(card));
    for (const card of candidates.reverse()) {
      expect(await resolve(card)).toEqual(forward.pop());
    }
    expect(root).toEqual(snapshot);
  },
);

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
