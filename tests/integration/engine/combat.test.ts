import { describe, expect, test } from "vitest";
import {
  dispatch,
  dispatchAsync,
  legalActions,
  startTraining,
} from "../../../src/application/training";
import { card, playing, send } from "../../fixtures/training";

describe("防御与救援", () => {
  const defenses = [
    {
      name: "闪避可免费打出",
      responses: [{ prompt: "dodge", option: "1000" }],
      fighter: { hp: 6, sp: 1, ap: 6 },
      discarded: 1000,
    },
    {
      name: "格挡消耗 AP 并在 SP 前减伤",
      responses: [
        { prompt: "dodge", option: "pass" },
        { prompt: "guard", option: "1001" },
      ],
      fighter: { hp: 5, sp: 0, ap: 5 },
      discarded: 1001,
    },
  ] as const;

  test.each(defenses)("$name", ({ responses, fighter, discarded }) => {
    const state = startTraining("迪卢克", 73).state;
    state.fighters[0].hand = [card("闪避"), card("格挡", 1001)];
    state.fighters[0].sp = 1;
    state.stack.push({
      kind: "attack",
      hit: { source: 1, target: 0, amount: 3 },
    });

    let resolved = send(state, { kind: "draw", count: 0 });
    for (const { prompt, option } of responses) {
      expect(resolved.decision?.handler.kind).toBe(prompt);
      resolved = send(resolved, { kind: "answer", option, cards: [] });
    }
    expect(resolved.fighters[0]).toMatchObject(fighter);
    expect(resolved.discard).toContainEqual(
      expect.objectContaining({ id: discarded }),
    );
  });

  test("可打出救援牌，结算中可拒绝非法响应", () => {
    const state = playing("莫娜");
    state.fighters[0].hp = 1;
    state.fighters[0].hand = [card("元素攻击"), card("北地烟熏鸡", 1001)];
    state.fighters[1].aura = "electro";
    const dying = send(state, { kind: "play", card: 1000, target: 1 });
    expect(dying.decision?.handler.kind).toBe("rescue");
    expect(
      dispatch(dying, { kind: "answer", option: "1000", cards: [] }).ok,
    ).toBe(false);
    const rescued = send(dying, { kind: "answer", option: "1001", cards: [] });
    expect(rescued.fighters[0].hp).toBe(1);
  });

  test.each([
    { ap: 0, option: "1000", expectedHp: 6 },
    { ap: 0, option: "pass", expectedHp: 3 },
    { ap: 2, option: "pass", expectedHp: 5 },
  ])(
    "闪避的打出与使用各按自己的条件结算（AP $ap，响应 $option）",
    ({ ap, option, expectedHp }) => {
      const state = startTraining("迪卢克", 73).state;
      state.fighters[0].ap = ap;
      state.fighters[0].hand = [card("闪避")];
      state.stack.push({
        kind: "attack",
        hit: { source: 1, target: 0, amount: 3 },
      });

      let resolved = send(state, { kind: "draw", count: 0 });
      expect(resolved.decision?.handler.kind).toBe("dodge");
      resolved = send(resolved, { kind: "answer", option, cards: [] });
      if (ap === 2) {
        expect(resolved.decision?.handler.kind).toBe("guard");
        resolved = send(resolved, {
          kind: "answer",
          option: "1000",
          cards: [],
        });
      }
      expect(resolved.decision).toBeUndefined();
      expect(resolved.fighters[0]).toMatchObject({ hp: expectedHp, ap: 0 });
    },
  );
});

describe("元素相关的技能触发", () => {
  test("取消风附着和风伤，保留已有附着", () => {
    const { state } = startTraining("巴巴托斯", 73);
    const player = state.fighters[0];
    player.aura = "pyro";
    player.hand = [];
    state.stack.push(
      { kind: "attach", target: 0, element: "ameno" },
      { kind: "hit", hit: { target: 0, element: "ameno", amount: 2 } },
    );
    const result = dispatch(state, { kind: "draw", count: 0 });
    expect(result.ok).toBe(true);
    expect(result.state.fighters[0]).toMatchObject({ aura: "pyro", hp: 8 });
    expect(
      result.events.some(({ message }) => message.kind === "reacted"),
    ).toBe(false);
    expect(
      result.events.filter(({ message }) => message.kind === "damagePrevented"),
    ).toHaveLength(1);
  });
});

test("瞬影的目标距离增益在回合结束时清除", async () => {
  const state = playing("刻晴");
  state.fighters[0].hand = [card("普通攻击")];
  const result = await dispatchAsync(state, {
    kind: "skill",
    skill: "瞬影",
    cards: [1000],
  });
  expect(result.ok).toBe(true);
  const shifted = result.state;
  expect(shifted.distances?.["0:1"]).toBe(1);
  expect(send(shifted, { kind: "end" }).distances).toBeUndefined();
});

test("濒死仍通过进入状态事件发动僵尸", () => {
  const { state } = startTraining("七七", 73);
  const fighter = state.fighters[0];
  fighter.hp = 1;
  fighter.hand = [];
  state.stack.push({ kind: "hit", hit: { target: 0, amount: 2 } });

  const resolved = send(state, { kind: "draw", count: 0 });
  expect(resolved.fighters[0].hp).toBe(1);
  expect(resolved.fighters[0].piles.尸).toHaveLength(1);
  expect(resolved.decision).toBeUndefined();
});

test("过河拆桥等待玩家选牌，继续结算时只弃置所选的牌", async () => {
  const state = playing("迪卢克");
  state.fighters[0].hand = [card("过河拆桥")];
  state.fighters[1].hand = [card("普通攻击", 1001), card("元素攻击", 1002)];
  const played = await dispatchAsync(state, {
    kind: "play",
    card: 1000,
    target: 1,
  });
  expect(played.ok).toBe(true);
  expect(played.state.decision?.handler.kind).toBe("dslDecision");
  const resolved = await dispatchAsync(played.state, {
    kind: "answer",
    option: "confirm",
    cards: [1002],
  });
  expect(resolved.ok).toBe(true);
  expect(resolved.state.fighters[1].hand.map(({ id }) => id)).toEqual([1001]);
  expect(resolved.state.discard.filter(({ id }) => id === 1002)).toHaveLength(
    1,
  );
});

test("铁索连环支付与目标数相同的 AP", async () => {
  const state = playing("迪卢克");
  state.fighters[0].hand = [card("铁索连环")];
  expect(
    (
      await dispatchAsync(state, {
        kind: "play",
        card: 1000,
        target: 0,
        targets: [0, 1],
        cost: 1,
      })
    ).ok,
  ).toBe(false);
  const resolved = await dispatchAsync(state, {
    kind: "play",
    card: 1000,
    target: 0,
    targets: [0, 1],
    cost: 2,
  });
  expect(resolved.ok).toBe(true);
  expect(resolved.state.fighters[0].ap).toBe(state.fighters[0].ap - 2);
  expect(
    resolved.state.fighters.every(({ statuses }) => statuses.includes("连环")),
  ).toBe(true);
});

test("樱佑将伤害来源已有的樱移入其手牌区，每张抵消 1 点", async () => {
  const { state } = startTraining("八重神子", 73);
  state.fighters[0].hand = [];
  state.fighters[1].piles.樱 = [card("普通攻击", 1700), card("闪避", 1701)];
  state.stack.push({ kind: "hit", hit: { source: 1, target: 0, amount: 3 } });
  const interrupted = await dispatchAsync(state, { kind: "draw", count: 0 });
  expect(interrupted.state.decision?.activationSkill).toBe("樱佑");
  const option = interrupted.state.decision?.options.find(
    ({ selection }) => selection?.count === 2,
  );
  expect(option).toBeDefined();
  const resolved = await dispatchAsync(interrupted.state, {
    kind: "answer",
    option: option?.id ?? "",
    cards: [1700, 1701],
  });
  expect(resolved.ok).toBe(true);
  expect(resolved.state.fighters[0].hp).toBe(3);
  expect(resolved.state.fighters[1].piles.樱).toEqual([]);
  expect(resolved.state.fighters[1].hand.map(({ id }) => id)).toEqual([
    1700, 1701,
  ]);
});

test("斗士支付两张手牌和普通攻击的费用", async () => {
  const state = playing("迪卢克");
  state.fighters[0].piles.装备区 = [card("决斗之枪", 1700)];
  state.fighters[0].hand = [card("格挡", 1701), card("闪避", 1702)];
  const result = await dispatchAsync(state, {
    kind: "skill",
    skill: "斗士",
    当作: "普通攻击",
    cards: [1701, 1702],
    targets: [1],
  });
  expect(result.ok).toBe(true);
  expect(
    result.state.discard.filter(({ id }) => id === 1701 || id === 1702),
  ).toHaveLength(2);
  expect(result.state.fighters[0].ap).toBe(state.fighters[0].ap - 1);
  expect(result.state.fighters[1].hp).toBe(state.fighters[1].hp - 1);
});

test("天星未造成濒死时在结束阶段补回护盾", async () => {
  const state = playing("摩拉克斯");
  state.fighters[0].sp = 2;
  const activated = await dispatchAsync(state, {
    kind: "skill",
    skill: "天星",
    cards: [],
  });
  expect(activated.ok).toBe(true);
  expect(activated.state.fighters[0].sp).toBe(0);
  expect(activated.state.fighters[1].hp).toBe(state.fighters[1].hp - 2);
  const ended = await dispatchAsync(activated.state, { kind: "end" });
  expect(ended.state.fighters[0].sp).toBe(2);
});

test("选牌按持有者和牌区分组，区分暗牌和公开牌", async () => {
  const state = playing();
  state.fighters[0].hand = [card("过河拆桥")];
  const target = state.fighters[1];
  target.hand = Array.from({ length: 40 }, (_, i) =>
    card("普通攻击", 1100 + i),
  );
  target.piles.装备区 = [card("决斗之枪", 1200)];
  target.piles.判定区 = [card("摸鱼真好", 1201)];
  const played = await dispatchAsync(state, {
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
  expect(preview.filter((c) => !c.kind)).toHaveLength(40);
  expect(preview.filter((c) => c.kind).map((c) => c.kind)).toEqual([
    "决斗之枪",
    "摸鱼真好",
  ]);
});
