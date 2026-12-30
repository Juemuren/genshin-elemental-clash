import { fighterAt } from "@gec/engine/types";
import { describe, expect, test } from "vitest";
import { queueFrames } from "../../fixtures/frames";
import { card, playing, send } from "../../fixtures/training";
import { dispatch, startTraining } from "../../fixtures/training-session";

test("斗士主动使用保留两张材料和攻击目标", async () => {
  const state = await playing();
  const player = fighterAt(state.fighters, 0);
  player.piles.装备区 = [card("决斗之枪", 1200)];
  const materials = [card("闪避"), card("格挡", 1001, "heart", 5)];
  player.hand = materials;
  const result = await dispatch(state, {
    kind: "skill",
    skill: "斗士",
    cards: [1000, 1001],
    targets: [1],
    当作: "普通攻击",
  });
  expect(result.ok).toBe(true);
  expect(
    result.events.filter((e) =>
      ["convertedUse", "discardedCard"].includes(e.message.kind),
    ),
  ).toMatchObject([
    {
      seats: [0, 1],
      message: {
        kind: "convertedUse",
        skill: "斗士",
        materials,
        face: { kind: "普通攻击" },
      },
    },
  ]);
});

describe("防御与救援", () => {
  test("茶艺救援只记录一次转换，保留原牌和打出牌的花色点数", async () => {
    const state = (await startTraining("神里凝华", 73)).state;
    const player = fighterAt(state.fighters, 0);
    player.hp = 0;
    const material = card("北地烟熏鸡");
    player.hand = [material];
    queueFrames(state, { kind: "rescue", target: 0, responder: 0, source: 1 });
    const dying = await send(state, { kind: "draw", count: 0 });
    const option = dying.decision?.options.find(
      (o) => o.activationSkill === "茶艺",
    );
    if (!option) throw new Error("缺少茶艺响应");
    const result = await dispatch(dying, {
      kind: "answer",
      option: option.id,
      cards: [],
    });
    expect(result.ok).toBe(true);
    expect(result.state.discard).toContainEqual(material);
    const header = result.events.find(
      (e) => e.message.kind === "skillActivated" && e.message.skill === "茶艺",
    );
    expect(header).toBeDefined();
    expect(
      result.events.find((e) => e.message.kind === "convertedResponse")
        ?.activationId,
    ).toBe(header?.id);
    expect(
      result.events
        .filter((e) =>
          ["convertedResponse", "rescued", "discardedCard"].includes(
            e.message.kind,
          ),
        )
        .map((e) => e.message),
    ).toMatchObject([
      {
        kind: "convertedResponse",
        skill: "茶艺",
        materials: [material],
        face: { ...material, kind: "甜甜花酿鸡" },
      },
    ]);
  });
  test.each([false, true])(
    "使用闪避时记录伤害来源为目标（优雅转换 %s）",
    async (converted) => {
      const state = (await startTraining("优菈", 73)).state;
      const material = card(
        converted ? "普通攻击" : "闪避",
        1000,
        "diamond",
        4,
      );
      fighterAt(state.fighters, 0).hand = [material];
      queueFrames(state, {
        kind: "attack",
        hit: { source: 1, target: 0, amount: 3 },
      });
      const dodge = await send(state, { kind: "draw", count: 0 });
      const guard = await send(dodge, {
        kind: "answer",
        option: "pass",
        cards: [],
      });
      expect(guard.decision?.handler.kind).toBe("guard");
      const option = guard.decision?.options.find(
        (o) =>
          o.responseCard === 1000 &&
          o.activationSkill === (converted ? "优雅" : undefined),
      );
      if (!option) throw new Error("缺少闪避响应");
      const result = await dispatch(guard, {
        kind: "answer",
        option: option.id,
        cards: [],
      });
      expect(result.ok).toBe(true);
      expect(
        result.events.filter((e) =>
          ["convertedUse", "played", "convertedResponse"].includes(
            e.message.kind,
          ),
        ),
      ).toMatchObject([
        {
          seats: [0, 1],
          message: {
            kind: converted ? "convertedUse" : "played",
            characters: [
              { seat: 1, id: fighterAt(state.fighters, 1).character },
            ],
            face: { ...material, kind: "闪避" },
            ...(converted ? { skill: "优雅", materials: [material] } : {}),
          },
        },
      ]);
    },
  );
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

  test.each(defenses)("$name", async ({ responses, fighter, discarded }) => {
    const state = (await startTraining("迪卢克", 73)).state;
    fighterAt(state.fighters, 0).hand = [card("闪避"), card("格挡", 1001)];
    fighterAt(state.fighters, 0).sp = 1;
    queueFrames(state, {
      kind: "attack",
      hit: { source: 1, target: 0, amount: 3 },
    });

    let resolved = await send(state, { kind: "draw", count: 0 });
    for (const { prompt, option } of responses) {
      expect(resolved.decision?.handler.kind).toBe(prompt);
      resolved = await send(resolved, { kind: "answer", option, cards: [] });
    }
    expect(resolved.fighters[0]).toMatchObject(fighter);
    expect(resolved.discard).toContainEqual(
      expect.objectContaining({ id: discarded }),
    );
  });

  test("可打出救援牌，结算中可拒绝非法响应", async () => {
    const state = await playing("莫娜");
    fighterAt(state.fighters, 0).hp = 1;
    fighterAt(state.fighters, 0).hand = [
      card("元素攻击"),
      card("北地烟熏鸡", 1001),
    ];
    fighterAt(state.fighters, 1).aura = "electro";
    const dying = await send(state, { kind: "play", card: 1000, target: 1 });
    expect(dying.decision?.handler.kind).toBe("rescue");
    expect(
      (await dispatch(dying, { kind: "answer", option: "1000", cards: [] })).ok,
    ).toBe(false);
    const rescued = await send(dying, {
      kind: "answer",
      option: "1001",
      cards: [],
    });
    expect(fighterAt(rescued.fighters, 0).hp).toBe(1);
  });

  test.each([
    { ap: 0, option: "1000", expectedHp: 6 },
    { ap: 0, option: "pass", expectedHp: 3 },
    { ap: 2, option: "pass", expectedHp: 5 },
  ])(
    "闪避的打出与使用各按自己的条件结算（AP $ap，响应 $option）",
    async ({ ap, option, expectedHp }) => {
      const state = (await startTraining("迪卢克", 73)).state;
      fighterAt(state.fighters, 0).ap = ap;
      fighterAt(state.fighters, 0).hand = [card("闪避")];
      queueFrames(state, {
        kind: "attack",
        hit: { source: 1, target: 0, amount: 3 },
      });

      let resolved = await send(state, { kind: "draw", count: 0 });
      expect(resolved.decision?.handler.kind).toBe("dodge");
      resolved = await send(resolved, { kind: "answer", option, cards: [] });
      if (ap === 2) {
        expect(resolved.decision?.handler.kind).toBe("guard");
        resolved = await send(resolved, {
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
  test("取消风附着和风伤，保留已有附着", async () => {
    const { state } = await startTraining("巴巴托斯", 73);
    const player = fighterAt(state.fighters, 0);
    player.aura = "pyro";
    player.hand = [];
    queueFrames(
      state,
      { kind: "attach", target: 0, element: "ameno" },
      { kind: "hit", hit: { target: 0, element: "ameno", amount: 2 } },
    );
    const result = await dispatch(state, { kind: "draw", count: 0 });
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

test("回合结束时清除临时距离修正", async () => {
  const state = await playing("刻晴");
  fighterAt(state.fighters, 0).hand = [card("普通攻击")];
  const result = await dispatch(state, {
    kind: "skill",
    skill: "瞬影",
    cards: [1000],
  });
  expect(result.ok).toBe(true);
  const shifted = result.state;
  expect(shifted.distances?.["0:1"]).toBe(1);
  expect((await send(shifted, { kind: "end" })).distances).toBeUndefined();
});

test("濒死仍通过进入状态事件发动僵尸", async () => {
  const { state } = await startTraining("七七", 73);
  const fighter = fighterAt(state.fighters, 0);
  fighter.hp = 1;
  fighter.hand = [];
  queueFrames(state, { kind: "hit", hit: { target: 0, amount: 2 } });

  const resolved = await send(state, { kind: "draw", count: 0 });
  expect(fighterAt(resolved.fighters, 0).hp).toBe(1);
  expect(fighterAt(resolved.fighters, 0).piles.尸).toHaveLength(1);
  expect(resolved.decision).toBeUndefined();
});
