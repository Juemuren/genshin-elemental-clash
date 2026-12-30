import type { Action, State } from "@gec/engine/types";
import { fighterAt, requireAt } from "@gec/engine/types";
import { assert, expect, test } from "vitest";
import { createMatch } from "../../../src/application/match/session";
import { queueFrames } from "../../fixtures/frames";

const player = { character: "迪卢克", local: true };
const jean = { character: "琴", local: false };
const qiqi = { character: "七七", local: false };
const mona = { character: "莫娜", local: false };
const god = { character: "公子", local: false };
const lord = { ...jean, role: "主公" };
const rebel = { ...mona, role: "反贼" };
const spy = { ...qiqi, role: "内奸" };
const pairs = [
  { ...player, deputy: "琴" },
  { ...qiqi, deputy: "刻晴" },
  { ...mona, deputy: "阿贝多" },
  { character: "霄宫", local: false, deputy: "八重神子" },
];
type Match = ReturnType<typeof createMatch>;

async function declineRescue(
  match: Match,
  state: State,
  action: Action,
  seat = 0,
) {
  const result = await match.dispatch(state, action, seat);
  expect(result.ok).toBe(true);
  expect(result.state.decision).toMatchObject({
    seat,
    title: { kind: "rescuePrompt" },
  });
  return match.dispatch(
    result.state,
    { kind: "answer", option: "pass", cards: [] },
    seat,
  );
}

function nextAction(
  match: Match,
  state: State,
  seat: number,
  targets: number[],
): Action {
  const offers = match.legalActions(state, seat);
  if (state.decision) {
    const option =
      state.decision.options.find((o) => o.id === "both") ??
      state.decision.options.find((o) => o.id === "pass") ??
      state.decision.options[0];
    return {
      kind: "answer",
      option: option.id,
      cards: option.selection?.cards.slice(0, option.selection.count) ?? [],
    };
  }
  const player = fighterAt(state.fighters, seat);
  const attackIds = player.hand
    .filter((c) => ["普通攻击", "元素攻击"].includes(c.kind))
    .map((c) => c.id);
  if (state.phase === "draw")
    return {
      kind: "draw",
      count: Math.max(0, player.ap - Math.min(2, attackIds.length)),
    };
  if (state.phase === "discard") {
    const count = offers.find((o) => o.action.kind === "discard")?.selection
      ?.count;
    return {
      kind: "discard",
      cards: player.hand
        .map((c) => c.id)
        .sort(
          (a, b) =>
            Number(attackIds.includes(a)) - Number(attackIds.includes(b)),
        )
        .slice(0, count),
    };
  }
  for (const target of targets) {
    const attack = offers.find(
      ({ action }) =>
        action.kind === "play" &&
        attackIds.includes(action.card) &&
        action.target === target,
    );
    if (attack) return attack.action;
  }
  return { kind: "end" };
}

test.each([
  { mode: "单挑模式", side: "先", seats: [player, jean], targets: [1] },
  {
    mode: "弑神模式",
    side: "神",
    seats: [{ ...god, local: true }, jean, qiqi, mona],
    targets: [1, 2, 3],
  },
  {
    mode: "弑神模式",
    side: "人",
    seats: [god, player, qiqi, mona],
    targets: [0],
  },
  {
    mode: "身份模式",
    side: "主公",
    seats: [{ ...player, role: "主公" }, rebel, spy],
    targets: [1, 2],
  },
  {
    mode: "身份模式",
    side: "反贼",
    seats: [lord, { ...player, role: "反贼" }, spy],
    targets: [0],
  },
  {
    mode: "身份模式",
    side: "内奸",
    seats: [lord, rebel, { ...player, role: "内奸" }],
    targets: [1, 0],
  },
  { mode: "国战模式", side: "蒙德", seats: pairs, targets: [1, 2, 3] },
])("$mode $side 通过合法指令从发牌到获胜", async ({ mode, seats, targets }) => {
  const match = createMatch(mode, { 座位: seats });
  let { state } = await match.start(417);
  for (let step = 0; !state.result && step < 400; step++) {
    const seat = state.decision?.seat ?? state.turn;
    const action = nextAction(match, state, seat, targets);
    const result = await match.dispatch(state, action, seat);
    assert(result.ok, JSON.stringify(action));
    state = result.state;
  }
  expect(state.result).toBe("victory");
  for (const target of targets)
    expect(fighterAt(state.fighters, target).dead).toBe(true);
  for (const seat of seats.keys())
    expect(match.legalActions(state, seat)).toEqual([]);
});

test("单挑第三轮可以议和，无为人机拒绝后仍可投降", async () => {
  const match = createMatch("单挑模式", { 座位: [player, jean] });
  let { state } = await match.start(42);
  const offer = { kind: "mode", option: "offerTruce" };
  for (let round = 1; round < 3; round++) {
    expect((await match.dispatch(state, offer)).ok).toBe(false);
    expect((await match.dispatch(state, { kind: "surrender" })).ok).toBe(false);
    const drawn = await match.dispatch(state, { kind: "draw", count: 0 });
    assert(drawn.ok);
    const ended = await match.dispatch(drawn.state, { kind: "end" });
    assert(ended.ok);
    state = ended.state;
  }
  const refused = await match.dispatch(state, offer);
  expect(refused.ok).toBe(true);
  expect(refused.state.result).toBeUndefined();
  expect(
    (await match.dispatch(refused.state, { kind: "surrender" })).state.result,
  ).toBe("defeat");
});

test("牌堆与弃牌堆均为空时请求摸牌才平局", async () => {
  const match = createMatch("单挑模式", { 座位: [player, jean] });
  const { state } = await match.start(42);
  state.deck = [];
  state.discard = [];
  expect(
    (await match.dispatch(state, { kind: "draw", count: 0 })).state.result,
  ).toBeUndefined();
  expect(
    (await match.dispatch(state, { kind: "draw", count: 1 })).state.result,
  ).toBe("draw");
});

test("国战按亮将顺序判定超出半数的野心家", async () => {
  const match = createMatch("国战模式", {
    座位: [...pairs.slice(0, 3), { ...jean, deputy: "迪卢克" }],
    亮将顺序: [3, 0, 2, 1],
  });
  expect(match.teamsFor((await match.start(42)).state)).toEqual([
    "蒙德",
    "璃月",
    "野心家-2",
    "蒙德",
  ]);
});

test("人阵营本地前锋阵亡后队友补牌，接管大将继续对局", async () => {
  const match = createMatch("弑神模式", {
    座位: [god, player, { character: "刻晴", local: false }, jean],
  });
  const { state } = await match.start(42);
  fighterAt(state.fighters, 1).hp = 1;
  fighterAt(state.fighters, 1).hand = [];
  queueFrames(state, { kind: "hit", hit: { target: 1, amount: 1 } });
  const hit = await declineRescue(match, state, { kind: "draw", count: 0 }, 1);
  expect(hit.ok).toBe(true);
  expect(fighterAt(hit.state.fighters, 1).dead).toBe(true);
  expect(hit.state.result).toBeUndefined();
  expect(match.isLocal(hit.state, 2)).toBe(true);
  expect(fighterAt(hit.state.fighters, 2).hand).toHaveLength(5);
  expect(match.legalActions(hit.state, 2).length).toBeGreaterThan(0);
  fighterAt(hit.state.fighters, 2).hand = [];
  fighterAt(hit.state.fighters, 2).hp = 1;
  queueFrames(hit.state, { kind: "hit", hit: { target: 2, amount: 1 } });
  const second = await declineRescue(
    match,
    hit.state,
    { kind: "draw", count: 0 },
    2,
  );
  expect(fighterAt(second.state.fighters, 3).hand).toHaveLength(7);
  expect(match.isLocal(second.state, 3)).toBe(true);
  queueFrames(second.state, { kind: "hit", hit: { target: 0, amount: 20 } });
  const won = await declineRescue(
    match,
    second.state,
    { kind: "draw", count: 0 },
    3,
  );
  expect(won.state.result).toBe("victory");
});

test("回合结束从下家起依座次逐个解除冻结并结算伤害", async () => {
  const match = createMatch("弑神模式", { 座位: [god, player, qiqi, mona] });
  const { state } = await match.start(42);
  const drawn = await match.dispatch(state, { kind: "draw", count: 0 }, 1);
  for (const fighter of drawn.state.fighters) fighter.statuses = ["冻结状态"];
  const ended = await match.dispatch(drawn.state, { kind: "end" }, 1);
  const events = ended.events.flatMap(({ message, seats }) =>
    message.kind === "statusCleared" || message.kind === "damaged"
      ? [[message.kind, seats?.[0]]]
      : [],
  );
  expect(events).toEqual(
    [2, 3, 0, 1].flatMap((seat) => [
      ["statusCleared", seat],
      ["damaged", seat],
    ]),
  );
});

test("响应对方议和，接受后终止所有操作", async () => {
  const match = createMatch("单挑模式", { 座位: [player, jean] });
  const { state: initial } = await match.start(42);
  initial.round = 3;
  if (initial.result) throw new Error("预期对局进行中");
  const state = {
    ...initial,
    decision: {
      seat: 0,
      title: { kind: "modePrompt", prompt: "是否同意议和？" },
      handler: { kind: "modeChoice" },
      options: [
        {
          id: "acceptTruce",
          label: { kind: "modeOption", option: "同意议和" },
        },
      ],
    } satisfies import("@gec/engine/types").Decision,
  };
  const accepted = await match.dispatch(state, {
    kind: "answer",
    option: "acceptTruce",
    cards: [],
  });
  expect(accepted.state.result).toBe("draw");
  expect(match.legalActions(accepted.state)).toEqual([]);
});

test("国战最后一名暗将亮出后仅余同阵营，立即结束", async () => {
  const match = createMatch("国战模式", { 座位: pairs });
  const { state } = await match.start(42);
  fighterAt(state.fighters, 1).dead = true;
  fighterAt(state.fighters, 3).dead = true;
  state.revealedSeats = [2];
  if (state.generals) requireAt(state.generals, 2, "亮将状态").shown = 3;
  const revealed = await match.dispatch(state, {
    kind: "answer",
    option: "both",
    cards: [],
  });
  expect(revealed.state.result).toBe("victory");
});

test("主公误杀忠臣清空装备与手牌，击杀反贼摸三张并公开身份", async () => {
  const match = createMatch("身份模式", {
    座位: [{ ...player, role: "主公" }, { ...jean, role: "忠臣" }, rebel, spy],
  });
  const { state } = await match.start(42);
  fighterAt(state.fighters, 0).piles.装备区 = [
    { id: 1000, kind: "阿莫斯之弓", suit: "heart", rank: 13 },
  ];
  fighterAt(state.fighters, 1).hp = 1;
  queueFrames(state, { kind: "hit", hit: { source: 0, target: 1, amount: 1 } });
  const first = await declineRescue(match, state, { kind: "draw", count: 0 });
  expect(fighterAt(first.state.fighters, 1).dead).toBe(true);
  expect(fighterAt(first.state.fighters, 0).hand).toEqual([]);
  expect(fighterAt(first.state.fighters, 0).piles.装备区).toEqual([]);
  expect(match.roleVisible(first.state, 2)).toBe(false);
  fighterAt(first.state.fighters, 2).hp = 1;
  queueFrames(first.state, {
    kind: "hit",
    hit: { source: 0, target: 2, amount: 1 },
  });
  const second = await declineRescue(match, first.state, { kind: "end" });
  expect(fighterAt(second.state.fighters, 2).dead).toBe(true);
  expect(match.roleVisible(second.state, 2)).toBe(true);
  expect(fighterAt(second.state.fighters, 0).hand).toHaveLength(3);
  expect(second.state.result).toBeUndefined();
});

test("弑神阵营仍有队友时不可投降，最后一名人阵营角色阵亡判负", async () => {
  const match = createMatch("弑神模式", { 座位: [god, player, mona, jean] });
  const { state } = await match.start(42);
  state.round = 3;
  expect((await match.dispatch(state, { kind: "surrender" }, 1)).ok).toBe(
    false,
  );
  fighterAt(state.fighters, 2).dead = true;
  fighterAt(state.fighters, 3).dead = true;
  fighterAt(state.fighters, 1).hand = [];
  queueFrames(state, { kind: "hit", hit: { target: 1, amount: 20 } });
  const lost = await declineRescue(match, state, { kind: "draw", count: 0 }, 1);
  expect(lost.state.result).toBe("defeat");
});

test("暗将发动限定技时先亮将再消耗积分，未亮双将不授予半点补偿", async () => {
  const match = createMatch("国战模式", { 座位: pairs });
  const { state } = await match.start(42);
  const hidden = await match.dispatch(state, {
    kind: "answer",
    option: "pass",
    cards: [],
  });
  const drawn = await match.dispatch(hidden.state, {
    kind: "draw",
    count: 0,
  });
  const skill = match
    .legalActions(drawn.state)
    .find(({ action }) => action.kind === "skill" && action.skill === "公英");
  if (!skill) throw new Error("暗将无法发动公英");
  const result = await match.dispatch(drawn.state, skill.action);
  expect(result.ok).toBe(true);
  expect(result.state.generals?.[0]?.shown).toBe(2);
  expect(
    result.events.flatMap(({ message }) =>
      message.kind === "pointsGained" || message.kind === "pointsLost"
        ? [[message.kind, message.point, message.count]]
        : [],
    ),
  ).toEqual([
    ["pointsGained", "限定积分", 1],
    ["pointsLost", "限定积分", 1],
  ]);
  expect(fighterAt(result.state.fighters, 0).points).toMatchObject({
    限定积分: 0,
    生命积分: 0,
    行动积分: 0,
  });
});

test("国战双将亮出后各获得一次半点补偿，消耗后无法重复使用", async () => {
  const match = createMatch("国战模式", { 座位: pairs });
  const { state } = await match.start(42);
  expect(fighterAt(state.fighters, 0).points).toMatchObject({
    限定积分: 0,
    生命积分: 0,
    行动积分: 0,
  });
  const revealed = await match.dispatch(state, {
    kind: "answer",
    option: "both",
    cards: [],
  });
  const drawn = await match.dispatch(revealed.state, {
    kind: "draw",
    count: 2,
  });
  const player = fighterAt(drawn.state.fighters, 0);
  expect(player.points).toMatchObject({
    限定积分: 1,
    生命积分: 1,
    行动积分: 1,
  });
  player.hp--;
  const healed = await match.dispatch(drawn.state, {
    kind: "point",
    point: "生命积分",
  });
  expect(fighterAt(healed.state.fighters, 0).hp).toBe(player.hp + 1);
  const restored = await match.dispatch(healed.state, {
    kind: "point",
    point: "行动积分",
  });
  expect(fighterAt(restored.state.fighters, 0).ap).toBe(player.ap + 2);
  for (const point of ["生命积分", "行动积分"])
    expect(
      (await match.dispatch(restored.state, { kind: "point", point })).ok,
    ).toBe(false);
});
