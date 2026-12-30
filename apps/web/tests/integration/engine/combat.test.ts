import { createModeMatch } from "@gec/content/mode-match";
import { fighterAt, isKnownCard } from "@gec/engine/types";
import { describe, expect, test } from "vitest";
import { createExecution } from "../../../src/application/match/execution";
import { createMatch } from "../../../src/application/match/session";
import { view } from "../../../src/application/match/view";
import { queueFrames } from "../../fixtures/frames";
import { card, playing, send } from "../../fixtures/training";
import {
  dispatch,
  legalActions,
  startTraining,
} from "../../fixtures/training-session";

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

test("识别旧存档中的暗牌和放置者可见的背面牌", () => {
  const legacy = { id: 1, faceDown: true, kind: "", suit: "", rank: 0 };
  expect(isKnownCard(legacy)).toBe(false);
  expect(isKnownCard({ ...card("普通攻击"), faceDown: true })).toBe(true);
});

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
