import { fighterAt, isKnownCard } from "@gec/engine/types";
import { expect, test } from "vitest";
import { createMatch } from "../../../src/application/match/session";
import { view } from "../../../src/application/match/view";
import { card, playing, send } from "../../fixtures/training";
import { dispatch, legalActions } from "../../fixtures/training-session";

test.each([
  ["珊瑚宫心海", "智谋", true],
  ["迪卢克", "黎明", false],
] as const)(
  "%s 发动%s时按亮出或观看区分牌面可见范围",
  async (character, skill, shown) => {
    const match = createMatch("训练模式", {
      座位: [
        { character, local: true },
        { character: "木桩", local: false },
      ],
    });
    const { state } = await match.start(73);
    const pending = await send(state, {
      kind: "skill",
      skill,
      cards: [],
      count: 1,
    });
    const actor = view("训练模式", match, pending, {
      kind: "private",
      seat: 0,
    });
    const other = view("训练模式", match, pending, {
      kind: "private",
      seat: 1,
    });
    expect(actor.preview).toEqual(pending.deck.slice(0, 2));
    expect(other.preview).toEqual(shown ? actor.preview : []);
    expect(other.waitingFor).toBe(0);
    expect(other.decision).toBeUndefined();
    expect(other.offers).toEqual([]);
  },
);

test("顺手牵羊预览隐藏牌面，选中后获得该牌", async () => {
  const state = await playing("迪卢克");
  fighterAt(state.fighters, 0).hand = [card("顺手牵羊")];
  const stolen = card("元素攻击", 1002);
  fighterAt(state.fighters, 1).hand = [card("普通攻击", 1001), stolen];
  const match = createMatch("训练模式", {
    座位: state.fighters.map(({ character }, i) => ({
      character,
      local: i === 0,
    })),
  });
  const pending = await send(state, { kind: "play", card: 1000, target: 1 });
  const game = view("训练模式", match, pending, { kind: "private", seat: 0 });
  expect(game.preview).toEqual([
    { id: 1001, faceDown: true },
    { id: stolen.id, faceDown: true },
  ]);
  expect(game.preview.some(isKnownCard)).toBe(false);
  const resolved = await send(JSON.parse(JSON.stringify(pending)), {
    kind: "answer",
    option: "confirm",
    cards: [stolen.id],
  });
  expect(fighterAt(resolved.fighters, 0).hand).toContainEqual(stolen);
  expect(fighterAt(resolved.fighters, 1).hand).not.toContainEqual(stolen);
});

test("过河拆桥等待玩家选牌，继续结算时只弃置所选的牌", async () => {
  const state = await playing("迪卢克");
  fighterAt(state.fighters, 0).hand = [card("过河拆桥")];
  fighterAt(state.fighters, 1).hand = [
    card("普通攻击", 1001),
    card("元素攻击", 1002),
  ];
  const played = await dispatch(state, {
    kind: "play",
    card: 1000,
    target: 1,
  });
  expect(played.ok).toBe(true);
  expect(played.state.decision).toMatchObject({
    seat: 0,
    options: [{ id: "confirm", selection: { cards: [1001, 1002], count: 1 } }],
  });
  const resolved = await dispatch(JSON.parse(JSON.stringify(played.state)), {
    kind: "answer",
    option: "confirm",
    cards: [1002],
  });
  expect(resolved.ok).toBe(true);
  expect(
    fighterAt(resolved.state.fighters, 1).hand.map(({ id }) => id),
  ).toEqual([1001]);
  expect(resolved.state.discard.filter(({ id }) => id === 1002)).toHaveLength(
    1,
  );
});

test("多目标出牌拒绝少付费用，并按目标数扣除 AP", async () => {
  const state = await playing("迪卢克");
  fighterAt(state.fighters, 0).hand = [card("铁索连环")];
  expect(
    (
      await dispatch(state, {
        kind: "play",
        card: 1000,
        target: 0,
        targets: [0, 1],
        cost: 1,
      })
    ).ok,
  ).toBe(false);
  const resolved = await dispatch(state, {
    kind: "play",
    card: 1000,
    target: 0,
    targets: [0, 1],
    cost: 2,
  });
  expect(resolved.ok).toBe(true);
  expect(fighterAt(resolved.state.fighters, 0).ap).toBe(
    fighterAt(state.fighters, 0).ap - 2,
  );
  expect(
    resolved.events.find(({ message }) => message.kind === "played")?.message,
  ).toMatchObject({
    characters: state.fighters.map(({ character }, seat) => ({
      seat,
      id: character,
    })),
  });
  expect(
    resolved.state.fighters.every(({ statuses }) =>
      statuses.includes("连环状态"),
    ),
  ).toBe(true);
});

test("选牌按持有者和牌区分组，区分暗牌和公开牌", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [card("过河拆桥")];
  const target = fighterAt(state.fighters, 1);
  target.hand = Array.from({ length: 40 }, (_, i) =>
    card("普通攻击", 1100 + i),
  );
  target.piles.装备区 = [card("决斗之枪", 1200)];
  target.piles.判定区 = [card("摸鱼真好", 1201)];
  const played = await dispatch(state, {
    kind: "play",
    card: 1000,
    target: 1,
  });
  const zones = legalActions(played.state).find(
    (o) => o.selection,
  )?.previewZones;
  expect(zones).toEqual([
    { owner: 1, zone: "手牌区", cards: target.hand.map((c) => c.id) },
    { owner: 1, zone: "装备区", cards: [1200] },
    { owner: 1, zone: "判定区", cards: [1201] },
  ]);
  const preview = played.state.decision?.preview ?? [];
  expect(preview.filter((c) => !isKnownCard(c))).toHaveLength(40);
  expect(preview.filter(isKnownCard).map((c) => c.kind)).toEqual([
    "决斗之枪",
    "摸鱼真好",
  ]);
});

test("展示牌堆顶后按花色筛选，未取得的牌仍在堆顶", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [card("梦迹逸风")];
  fighterAt(state.fighters, 1).hand = [];
  const first = card("普通攻击", 1001, "heart"),
    middle = card("普通攻击", 1002, "club"),
    last = card("普通攻击", 1003, "heart");
  state.deck.unshift(first, middle, last);
  const result = await send(state, { kind: "play", card: 1000, target: 1 });
  expect(fighterAt(result.fighters, 0).hand.map((c) => c.id)).toEqual([
    1001, 1003,
  ]);
  expect(result.deck[0]?.id).toBe(1002);
  expect(result.deck.slice(1)).toEqual(state.deck.slice(3));
});
