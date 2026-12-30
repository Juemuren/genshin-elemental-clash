import { createModeMatch } from "@gec/content/mode-match";
import { fighterAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { createExecution } from "../../../src/application/match/execution";
import { createMatch } from "../../../src/application/match/session";
import { view } from "../../../src/application/match/view";
import { card, playing } from "../../fixtures/training";

test("拼点允许对手先确认，只向本人展示选牌，双方确认后按发起顺序公开", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [
    card("蔓生飞叶"),
    card("普通攻击", 1001),
  ];
  fighterAt(state.fighters, 1).hand = [card("闪避", 1002, "heart", 8)];
  const { engine: match } = createExecution("训练模式", {
    座位: state.fighters.map(({ character }, i) => ({
      character,
      local: i === 0,
    })),
  });
  const { state: first } = await match.dispatch(state, {
    kind: "play",
    card: 1000,
    target: 1,
  });
  const read = (s: typeof first, seat: number) =>
    view("训练模式", match, s, { kind: "private", seat });
  for (const seat of [0, 1]) {
    const game = read(first, seat);
    expect(game.duel).toEqual([{ seat: 0 }, { seat: 1 }]);
    expect(
      game.offers.find((o) => o.key === "confirm")?.selection?.cards,
    ).toEqual([1001 + seat]);
  }
  const answer = (id: number) => ({
    kind: "answer" as const,
    option: "confirm",
    cards: [id],
  });
  expect((await match.dispatch(first, answer(1001), 1)).ok).toBe(false);
  const second = await match.dispatch(first, answer(1002), 1);
  expect(second.ok).toBe(true);
  expect(read(second.state, 0).duel?.[1]?.card).toEqual({
    faceDown: true,
    id: -1,
  });
  expect(read(second.state, 1).duel?.[1]?.card).toEqual(
    card("闪避", 1002, "heart", 8),
  );
  expect((await match.dispatch(second.state, answer(1002), 1)).ok).toBe(false);
  const result = await match.dispatch(second.state, answer(1001), 0);
  expect(
    result.events.filter(
      (e) => e.message.kind === "duel" || e.message.kind === "discardedCard",
    ),
  ).toHaveLength(1);
  expect(result.events.find((e) => e.message.kind === "duel")).toMatchObject({
    seats: [0, 1],
    message: { first: { id: 1001, rank: 4 }, second: { id: 1002, rank: 8 } },
  });
});

test("人机思考期间玩家可先提交拼点手牌", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [
    card("蔓生飞叶"),
    card("普通攻击", 1001),
  ];
  fighterAt(state.fighters, 1).hand = [card("闪避", 1002)];
  const answer = (id: number) => ({
    kind: "answer" as const,
    option: "confirm",
    cards: [id],
  });
  const bot = Promise.withResolvers<ReturnType<typeof answer>>();
  const match = createMatch(
    "训练模式",
    {
      座位: state.fighters.map(({ character }, i) => ({
        character,
        local: i === 0,
      })),
    },
    { 1: () => bot.promise },
  );
  const order: number[] = [];
  const result = await match.dispatch(
    state,
    { kind: "play", card: 1000, target: 1 },
    0,
    {
      isActive: () => true,
      onDuel: (submit) => submit?.(answer(1001)),
      record: (command) => order.push(command.seat),
      publish: (step) => {
        const wait = step.state.decision?.handler;
        if (wait?.kind === "duel" && wait.chosen?.seat === 0)
          bot.resolve(answer(1002));
      },
    },
  );
  expect(result.ok).toBe(true);
  expect(order).toEqual([0, 0, 1]);
  expect(result.events.some((e) => e.message.kind === "duel")).toBe(true);
});

test("拼点双方分别读档选择，第二次确认后才弃置两张牌", async () => {
  const state = await playing();
  fighterAt(state.fighters, 0).hand = [
    card("蔓生飞叶"),
    card("普通攻击", 1001),
  ];
  fighterAt(state.fighters, 1).hand = [card("普通攻击", 1002)];

  const answer = (id: number) => ({
    kind: "answer" as const,
    option: "confirm",
    cards: [id],
  });
  const match = createModeMatch("训练模式", {
    座位: state.fighters.map(({ character }, i) => ({
      character,
      local: i === 0,
    })),
  });
  const { state: first } = await match.dispatch(state, {
    kind: "play",
    card: 1000,
    target: 1,
  });
  expect(first.decision?.seat).toBe(0);
  const { state: second } = await match.dispatch(
    JSON.parse(JSON.stringify(first)),
    answer(1001),
    0,
  );
  expect(second.decision?.seat).toBe(1);
  expect(second.fighters.map((f) => f.hand.map((c) => c.id))).toEqual([
    [1001],
    [1002],
  ]);
  const { state: result } = await match.dispatch(
    JSON.parse(JSON.stringify(second)),
    answer(1002),
    1,
  );
  expect(result).toEqual((await match.dispatch(second, answer(1002), 1)).state);
  expect(
    result.discard.filter((c) => [1001, 1002].includes(c.id)).map((c) => c.id),
  ).toEqual([1001, 1002]);
  expect(fighterAt(result.fighters, 1).hp).toBe(
    fighterAt(state.fighters, 1).hp,
  );
});

test.each(["实体", "转化", "禁令"])(
  "御前决斗读档、支付与停止伤害（%s）",
  async (mode) => {
    const match = createModeMatch("单挑模式", {
      座位: [
        { character: "迪卢克", local: true },
        { character: "琴", local: false },
      ],
    });
    const { state } = await match.dispatch((await match.start(42)).state, {
      kind: "draw",
      count: 0,
    });
    fighterAt(state.fighters, 0).hand = [
      card("御前决斗"),
      card("普通攻击", 1001),
    ];
    fighterAt(state.fighters, 1).hand = [
      card("元素攻击", 1002, "heart", 5),
      card("普通攻击", 1003),
    ];
    fighterAt(state.fighters, 1).piles.装备区 = [card("决斗之枪", 1200)];
    if (mode === "禁令") {
      const target = fighterAt(state.fighters, 1);
      target.hand = [card("普通攻击", 1003)];
      state.restrictions = [
        { 角色: target.instanceId ?? "1", 操作: "打出手牌", 牌名: "普通攻击" },
      ];
    }
    let result = await match.dispatch(
      state,
      { kind: "play", card: 1000, target: 1 },
      0,
    );
    for (
      let i = 0;
      i < 2 && result.state.decision?.title.kind === "useTrickResponse";
      i++
    ) {
      result = await match.dispatch(
        result.state,
        { kind: "answer", option: "pass", cards: [] },
        result.state.decision.seat,
      );
    }
    const ap = result.state.fighters.map((f) => f.ap);
    const options = result.state.decision?.options;
    if (mode === "禁令") expect(options?.map((o) => o.id)).toEqual(["pass"]);
    else
      expect(
        options?.map((o) => o.responseCard ?? o.activationSkill ?? o.id),
      ).toEqual([1002, 1003, "斗士", "pass"]);
    const rounds =
      mode === "禁令"
        ? [[1, 0]]
        : [
            [1, 1002],
            [0, 1001],
            [1, 0],
          ];
    for (const [seat, id] of rounds) {
      const decision = result.state.decision;
      expect(decision?.title.kind).toBe("playResponse");
      expect(decision?.seat).toBe(seat);
      const converted = mode === "转化" && id === 1002;
      const option =
        decision?.options.find((o) =>
          converted ? o.activationSkill === "斗士" : o.responseCard === id,
        )?.id ?? "pass";
      if (id) expect(option).not.toBe("pass");
      const action = {
        kind: "answer" as const,
        option,
        cards: converted ? [id] : [],
      };
      const snapshot = JSON.stringify(result.state);
      const invalid = await match.dispatch(
        JSON.parse(snapshot),
        { ...action, cards: [1000] },
        seat,
      );
      expect(invalid.ok).toBe(false);
      expect(invalid.state).toEqual(result.state);
      const direct = await match.dispatch(result.state, action, seat);
      result = await match.dispatch(
        JSON.parse(JSON.stringify(result.state)),
        action,
        seat,
      );
      expect(result).toEqual(direct);
      expect(result.ok).toBe(true);
      expect(result.state.fighters.map((f) => f.ap)).toEqual(ap);
      if (id)
        expect(
          result.events.find(
            (e) =>
              e.message.kind ===
              (converted ? "convertedResponse" : "playedResponse"),
          )?.seats,
        ).toEqual([seat, 0]);
      if (converted)
        expect(result.events.map((e) => e.message)).toContainEqual(
          expect.objectContaining({
            kind: "convertedResponse",
            skill: "斗士",
            materials: [card("元素攻击", 1002, "heart", 5)],
            face: expect.objectContaining({
              kind: "普通攻击",
              suit: "heart",
              rank: 5,
            }),
          }),
        );
    }
    expect(result.state.decision?.title).toEqual({
      kind: "guardPrompt",
      amount: 2,
    });
    result = await match.dispatch(
      result.state,
      { kind: "answer", option: "pass", cards: [] },
      1,
    );
    expect(
      result.events.find((e) => e.message.kind === "damaged"),
    ).toMatchObject({
      seats: [1, 0],
      message: { amount: 2, damageType: "physical" },
    });
    expect(fighterAt(result.state.fighters, 1).hp).toBe(
      fighterAt(state.fighters, 1).hp - 2,
    );
    expect(result.state.fighters.map((f) => f.hand.map((c) => c.id))).toEqual([
      mode === "禁令" ? [1001] : [],
      [1003],
    ]);
  },
);
