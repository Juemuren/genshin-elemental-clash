import { duelFighters } from "@gec/engine/testing";
import { fighterAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { queueFrames } from "../../fixtures/frames";
import { card, playing } from "../../fixtures/training";
import {
  dispatch,
  legalActions,
  startTraining,
} from "../../fixtures/training-session";

test("超导先结算伤害再移除剩余护盾及所有装备，保留手牌", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const player = fighterAt(state.fighters, 0);
  player.aura = "cryo";
  player.sp = 3;
  const equipment = [card("阿莫斯之弓"), card("降临之翼", 1001)];
  player.piles.装备区 = equipment;
  queueFrames(state, {
    kind: "hit",
    hit: { target: 0, amount: 1, element: "electro" },
  });
  const result = await dispatch(state, { kind: "draw", count: 0 });
  expect(result.ok).toBe(true);
  expect(result.state.fighters[0]).toMatchObject({
    hp: player.hp,
    sp: 0,
    hand: player.hand,
    piles: { 装备区: [] },
  });
  expect(result.state.discard).toEqual(expect.arrayContaining(equipment));
});

test.each([
  ["pyro", "hydro", 3],
  ["hydro", "pyro", 2],
  ["cryo", "pyro", 3],
  ["pyro", "cryo", 2],
] as const)(
  "%s 附着后受 %s 伤害，增伤先于护盾扣减",
  async (aura, element, amount) => {
    const { state } = await startTraining("迪卢克", 73);
    const player = fighterAt(state.fighters, 0);
    player.aura = aura;
    player.sp = 1;
    queueFrames(state, { kind: "hit", hit: { target: 0, amount: 1, element } });
    const result = await dispatch(state, { kind: "draw", count: 0 });
    const events = result.events
      .map((e) => e.message.kind)
      .filter((kind) => ["attached", "reacted", "damaged"].includes(kind));
    expect(events).toEqual(["attached", "reacted", "damaged"]);
    expect(fighterAt(result.state.fighters, 0).aura).toBeUndefined();
    expect(result.state.fighters[0]).toMatchObject({
      hp: player.hp - amount + 1,
      sp: 0,
    });
  },
);

test.each([
  ["pyro", "hydro", "蒸发反应"],
  ["hydro", "pyro", "蒸发反应"],
  ["cryo", "pyro", "融化反应"],
  ["pyro", "cryo", "融化反应"],
] as const)(
  "%s 后直接附着 %s 触发%s，只造成一次无附着伤害",
  async (aura, element, name) => {
    const { state } = await startTraining("迪卢克", 73);
    fighterAt(state.fighters, 0).aura = aura;
    queueFrames(state, { kind: "attach", target: 0, element });
    const result = await dispatch(state, { kind: "draw", count: 0 });
    expect(
      result.events
        .map((e) => e.message)
        .filter((m) => m.kind === "reacted" || m.kind === "damaged"),
    ).toEqual([
      { kind: "reacted", character: { seat: 0, id: "迪卢克" }, reaction: name },
      expect.objectContaining({
        kind: "damaged",
        damageType: element,
        amount: 1,
      }),
    ]);
    expect(fighterAt(result.state.fighters, 0).aura).toBeUndefined();
    expect(fighterAt(result.state.fighters, 0).hp).toBe(
      fighterAt(state.fighters, 0).hp - 1,
    );
  },
);

test("扩散触发枫刃，响应后向自身和相邻角色附着原元素", async () => {
  const { state } = await startTraining("枫原万叶", 73);
  fighterAt(state.fighters, 0).aura = "hydro";
  queueFrames(state, { kind: "attach", target: 0, element: "ameno" });
  const pending = await dispatch(state, { kind: "draw", count: 0 });
  expect(pending.state.decision?.activationSkill).toBe("枫刃");
  expect(fighterAt(pending.state.fighters, 1).aura).toBeUndefined();
  const resumed = await dispatch(JSON.parse(JSON.stringify(pending.state)), {
    kind: "answer",
    option: "pass",
    cards: [],
  });
  expect(resumed.ok).toBe(true);
  expect(fighterAt(resumed.state.fighters, 0).aura).toBe("hydro");
  expect(fighterAt(resumed.state.fighters, 1).aura).toBe("hydro");
  expect(
    [...pending.events, ...resumed.events]
      .filter((e) => e.message.kind === "reacted")
      .map((e) => e.message),
  ).toEqual([
    {
      kind: "reacted",
      character: { seat: 0, id: "枫原万叶" },
      reaction: "扩散反应",
    },
  ]);
});

test("连环仅在元素伤害后解除，传递到下一名角色后不会回传", async () => {
  const { state } = await startTraining("迪卢克", 73);
  for (const fighter of state.fighters) fighter.statuses = ["连环状态"];
  queueFrames(
    state,
    { kind: "hit", hit: { target: 0, amount: 1, element: "pyro" } },
    { kind: "hit", hit: { target: 0, amount: 1 } },
  );
  const result = await dispatch(state, { kind: "draw", count: 0 });
  expect(result.state.fighters.map((f) => f.hp)).toEqual([
    fighterAt(state.fighters, 0).hp - 2,
    fighterAt(state.fighters, 1).hp - 1,
  ]);
  expect(result.state.fighters.map((f) => f.statuses)).toEqual([[], []]);
  expect(
    result.events.flatMap(({ message }) =>
      message.kind === "damaged" ? [message.damageType] : [],
    ),
  ).toEqual(["physical", "pyro", "pyro"]);
});

test("限定积分不足时不可发动限定技", async () => {
  const state = await playing("琴");
  const available = () =>
    legalActions(state).some(
      ({ action }) => action.kind === "skill" && action.skill === "公英",
    );
  expect(available()).toBe(true);
  fighterAt(state.fighters, 0).points.限定积分 = 0;
  expect(available()).toBe(false);
});

test("侵蚀增加三点磨损，结束阶段消耗一点并直接流失体力", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const player = fighterAt(state.fighters, 0);
  player.aura = "geo";
  player.sp = 3;
  player.hand = [];
  queueFrames(state, { kind: "attach", target: 0, element: "ameno" });
  const drawn = await dispatch(state, { kind: "draw", count: 0 });
  expect(fighterAt(drawn.state.fighters, 0).points.磨损积分).toBe(3);
  const ended = await dispatch(drawn.state, { kind: "end" });
  expect(
    ended.events
      .filter(({ message }) => message.kind === "pointsLost")
      .map((e) => e.message),
  ).toEqual([expect.objectContaining({ point: "磨损积分", count: 1 })]);
  expect(ended.state.fighters[0]).toMatchObject({
    hp: player.hp - 1,
    sp: 3,
    points: { 磨损积分: 2 },
  });
});

test("冻结在伤害输出后生效，回合结束时解除并造成不附着的冰伤", async () => {
  const { state } = await startTraining("迪卢克", 73);
  fighterAt(state.fighters, 0).aura = "hydro";
  queueFrames(state, {
    kind: "hit",
    hit: { target: 0, amount: 2, element: "cryo" },
  });
  const drawn = await dispatch(state, { kind: "draw", count: 0 });
  expect(fighterAt(drawn.state.fighters, 0).statuses).toContain("冻结状态");
  const ended = await dispatch(drawn.state, { kind: "end" });
  const player = fighterAt(ended.state.fighters, 0);
  expect(player.statuses).not.toContain("冻结状态");
  expect(player.hp).toBe(fighterAt(state.fighters, 0).hp - 3);
  expect(player.aura).toBeUndefined();
});
test("单槽装备需要选中原装备后才替换", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const old = card("黑剑");
  const next = card("狼的末路", 1001);
  fighterAt(state.fighters, 0).piles.装备区 = [old];
  fighterAt(state.fighters, 0).hand = [next];
  const drawn = await dispatch(state, { kind: "draw", count: 0 });
  const played = await dispatch(drawn.state, {
    kind: "play",
    target: 0,
    card: next.id,
  });
  expect(played.state.decision?.preview).toEqual([old]);
  expect(fighterAt(played.state.fighters, 0).piles.装备区).toEqual([old]);
  const answer = await dispatch(played.state, {
    kind: "answer",
    option: "replace",
    cards: [old.id],
  });
  expect(fighterAt(answer.state.fighters, 0).piles.装备区).toEqual([next]);
  expect(answer.state.discard).toContainEqual(old);
});

test("翅膀栏满时可指定替换第二张，保留第一张和槽位顺序", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const player = fighterAt(state.fighters, 0);
  const first = card("降临之翼");
  const second = card("守候之翼", 1001);
  const third = card("天行之翼", 1002);
  player.piles.装备区 = [first, second];
  player.hand = [third];
  const drawn = await dispatch(state, { kind: "draw", count: 0 });
  const played = await dispatch(drawn.state, {
    kind: "play",
    target: 0,
    card: third.id,
  });
  expect(played.state.decision?.preview).toEqual([first, second]);
  const answer = await dispatch(played.state, {
    kind: "answer",
    option: "replace",
    cards: [second.id],
  });
  expect(answer.ok).toBe(true);
  expect(fighterAt(answer.state.fighters, 0).piles.装备区).toEqual([
    first,
    third,
  ]);
  expect(fighterAt(answer.state.fighters, 0).wingSlots).toEqual([
    first.id,
    third.id,
  ]);
  expect(answer.state.discard).toContainEqual(second);
});

test.each([
  ["hydro", "dendro", "生长"],
  ["pyro", "electro", "超载"],
  ["electro", "hydro", "感电"],
  ["ameno", "cryo", "扩散"],
  ["geo", "hydro", "石化"],
  ["dendro", "cryo", "休眠"],
  ["dendro", "electro", "激发"],
  ["dendro", "pyro", "燃烧"],
] as const)("%s 与 %s 直接附着的%s效果", async (aura, element, reaction) => {
  const { state } = await startTraining("迪卢克", 73);
  const [player, dummy] = duelFighters(state);
  player.aura = aura;
  queueFrames(state, { kind: "attach", target: 0, element });
  const result = await dispatch(state, { kind: "draw", count: 0 });
  expect(result.ok).toBe(true);
  const [after, neighbor] = duelFighters(result.state);
  expect(after.aura).toBe(
    reaction === "石化" || reaction === "扩散" ? element : undefined,
  );
  switch (reaction) {
    case "生长":
      expect(after.hand).toEqual([]);
      expect(after.ap).toBe(0);
      expect(result.state.discard).toEqual(expect.arrayContaining(player.hand));
      break;
    case "超载":
      expect(after.hp).toBe(player.hp - 2);
      break;
    case "感电":
      expect(after.hp).toBe(player.hp - 1);
      expect(neighbor.hp).toBe(dummy.hp - 1);
      expect(neighbor.aura).toBeUndefined();
      break;
    case "扩散":
      expect(neighbor.aura).toBe("cryo");
      break;
    case "休眠":
    case "激发":
    case "燃烧":
    case "石化":
      expect(after.statuses).toContain(`${reaction}状态`);
      break;
    default:
      reaction satisfies never;
  }
});

test("角色与装备的开始阶段技能可按任意顺序发动", async () => {
  const state = await playing("公子");
  fighterAt(state.fighters, 0).piles.装备区 = [card("寻宝盘")];
  fighterAt(state.fighters, 0).hand = [];
  const start = await dispatch(state, { kind: "end" });
  const options = legalActions(start.state).filter(
    (o) => o.action.kind === "answer" && o.action.option !== "pass",
  );
  expect(options.map((o) => o.activationSkill)).toEqual(["邪眼", "寻宝"]);
  for (const option of options) {
    const first = await dispatch(start.state, option.action);
    expect(first.state.decision?.activationSkill).toBe(
      option.activationSkill === "邪眼" ? "寻宝" : "邪眼",
    );
    const second = await dispatch(first.state, {
      kind: "answer",
      option: "activate",
      cards: [],
    });
    expect(second.state.phase).toBe("draw");
    expect(fighterAt(second.state.fighters, 0).hand).toHaveLength(1);
    expect(fighterAt(second.state.fighters, 0).ap).toBe(
      fighterAt(start.state.fighters, 0).ap - 1,
    );
  }
});

test("第二种元素附着后先响应净化，再按剩余元素判定蒸发", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const reset = card("净化重置");
  const player = fighterAt(state.fighters, 0);
  player.hand = [reset];
  player.aura = "hydro";
  queueFrames(state, {
    kind: "hit",
    hit: { target: 0, amount: 1, element: "pyro" },
  });
  const pending = await dispatch(state, { kind: "draw", count: 0 });
  expect(pending.events.some((e) => e.message.kind === "reacted")).toBe(false);
  const options = legalActions(pending.state);
  for (const purify of [true, false]) {
    const offer = options.find((o) =>
      purify
        ? o.responseCard === reset.id
        : o.action.kind === "answer" && o.action.option === "pass",
    );
    if (!offer) throw Error("缺少净化或放弃选项");
    const result = await dispatch(pending.state, offer.action);
    expect(
      await dispatch(JSON.parse(JSON.stringify(pending.state)), offer.action),
    ).toEqual(result);
    expect(result.ok).toBe(true);
    const after = fighterAt(result.state.fighters, 0);
    expect(after.aura).toBe(purify ? "hydro" : undefined);
    expect(after.hp).toBe(player.hp - (purify ? 1 : 2));
    expect(
      result.events.filter((e) => e.message.kind === "reacted"),
    ).toHaveLength(purify ? 0 : 1);
  }
});

test("附着响应指明元素，打出净化重置后恢复结算", async () => {
  const { state } = await startTraining("迪卢克", 73);
  const reset = card("净化重置");
  fighterAt(state.fighters, 0).hand = [reset];
  queueFrames(state, {
    kind: "hit",
    hit: { target: 0, amount: 1, element: "pyro" },
  });
  const hit = await dispatch(state, { kind: "draw", count: 0 });
  expect(hit.state.decision?.title).toEqual({
    kind: "auraResponse",
    element: "pyro",
  });
  const offer = legalActions(hit.state).find(
    (o) => o.responseCard === reset.id,
  );
  if (!offer) throw Error("缺少净化响应");
  const result = await dispatch(hit.state, offer.action);
  expect(result.ok).toBe(true);
  expect(fighterAt(result.state.fighters, 0).aura).toBeUndefined();
  expect(fighterAt(result.state.fighters, 0).hand).not.toContainEqual(reset);
  expect(result.state.decision).toBeUndefined();
});

test("加班回复受 AP 上限约束，行动积分可超限，回合结束消耗磨损积分", async () => {
  const state = await playing("甘雨");
  const player = fighterAt(state.fighters, 0);
  player.ap = 4;
  player.points.行动积分 = 1;
  player.hand = [];
  const worked = await dispatch(state, {
    kind: "skill",
    skill: "加班",
    cards: [],
  });
  expect(worked.ok).toBe(true);
  expect(worked.state.fighters[0]).toMatchObject({
    ap: 5,
    points: { 磨损积分: 1 },
  });
  const spent = await dispatch(worked.state, {
    kind: "point",
    point: "行动积分",
  });
  expect(spent.ok).toBe(true);
  expect(spent.state.fighters[0]).toMatchObject({
    ap: 7,
    points: { 行动积分: 0 },
  });
  const ended = await dispatch(spent.state, { kind: "end" });
  expect(ended.ok).toBe(true);
  expect(ended.state.fighters[0]).toMatchObject({
    hp: player.hp - 1,
    points: { 磨损积分: 0 },
  });
});
