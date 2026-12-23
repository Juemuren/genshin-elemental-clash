import * as lang from "@gec/dsl/language";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  createEngine,
  dawn,
  delayed,
  plan,
  rules,
  sampleCard,
} from "./fixture";

test("按颜色分配时单色牌全部获得，无需选择收牌角色", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [plan.名称] } },
      mode: { ...rules.mode, initialHand: [0, 0] },
    },
    [plan],
  );
  const { state } = await engine.start(["a", "a"], 12);
  const result = await engine.dispatch(state, {
    kind: "skill",
    skill: plan.名称,
    cards: [],
    count: 1,
  });
  expect(result.ok).toBe(true);
  expect(result.state.decision).toMatchObject({
    title: { kind: "orderCards" },
    preview: [{ kind: delayed.名称 }, { kind: delayed.名称 }],
    options: [
      {
        selection: {
          distribution: {
            source: "shown",
            groupBy: "颜色",
            lanes: [
              { owner: 0, count: 2 },
              { owner: "other", count: 0 },
            ],
          },
        },
      },
    ],
  });
  const done = await engine.dispatch(result.state, {
    kind: "answer",
    option: "confirm",
    cards: result.state.decision?.preview?.map((c) => c.id),
  });
  expect(done.ok).toBe(true);
  expect(fighterAt(done.state.fighters, 0).hand).toHaveLength(2);
  expect(done.state.phase).toBe("play");
});

test("黎明恢复后按选取顺序分配牌，发动代价只支付一次", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [dawn.名称] } },
      mode: { ...rules.mode, initialHand: [0, 0] },
      deck: Array.from({ length: 6 }, (_, index) => ({
        id: index + 1,
        instanceId: `牌-${index + 1}`,
        kind: delayed.名称,
        suit: "heart",
        rank: 1,
      })),
    },
    [dawn],
  );
  const { state } = await engine.start(["a", "a"], 12);
  const [first, second, third, fourth, ...rest] = state.deck.map(
    ({ id }) => id,
  );
  const preview = await engine.dispatch(state, {
    kind: "skill",
    skill: dawn.名称,
    cards: [],
    count: 2,
  });
  expect(preview.ok).toBe(true);
  expect(preview.state.decision?.title).toEqual({
    kind: "orderCards",
    skill: dawn.名称,
    count: 4,
  });
  expect(
    preview.state.decision?.options[0].selection?.distribution,
  ).toMatchObject({
    source: "top",
    lanes: [
      { zone: "手牌区", owner: 0, count: 2 },
      { zone: "牌堆", order: "bottom", count: 2 },
    ],
  });
  expect(fighterAt(preview.state.fighters, 0).ap).toBe(1);
  expect(preview.state.deck.map(({ id }) => id)).toEqual([
    first,
    second,
    third,
    fourth,
    ...rest,
  ]);
  const settled = await engine.dispatch(
    JSON.parse(JSON.stringify(preview.state)),
    {
      kind: "answer",
      option: "confirm",
      cards: [third, first, fourth, second],
    },
  );
  expect(settled.ok).toBe(true);
  const gain = settled.events.find(
    (e) => e.message.kind === "skillCardsGained",
  );
  expect(gain?.message).toMatchObject({ count: 2 });
  expect(gain?.message).not.toHaveProperty("materials");
  expect(settled.state.phase).toBe("play");
  expect(fighterAt(settled.state.fighters, 0).ap).toBe(1);
  expect(fighterAt(settled.state.fighters, 0).hand.map(({ id }) => id)).toEqual(
    [third, first],
  );
  expect(settled.state.deck.map(({ id }) => id)).toEqual([
    ...rest,
    fourth,
    second,
  ]);
});

test("同一角色可任选同时触发的技能，结算后重新检查其余技能", async () => {
  const skills = ["甲", "乙"].map((名称) =>
    lang.定义技能({
      名称,
      类型: "普通技",
      描述: "开始阶段消耗 1 AP",
      时机: lang.自己的.进入开始阶段,
      发动: lang.可选({ 费用: lang.行动点(1) }),
      效果: () => lang.无操作,
    }),
  );
  const engine = createEngine({
    ...rules,
    characters: {
      a: { ...rules.characters.a, skills: skills.map((skill) => skill.名称) },
    },
    skills: Object.fromEntries(
      skills.map((program) => [program.名称, { program }]),
    ),
  });
  const { state } = await engine.start(["a", "a"], 12);
  const options = engine
    .legalActions(state)
    .filter((offer) => offer.key !== "pass");
  expect(options.map((o) => o.activationSkill)).toEqual(["甲", "乙"]);
  for (const option of options) {
    const next = await engine.dispatch(state, option.action);
    expect(next.state.decision?.activationSkill).toBe(
      option.activationSkill === "甲" ? "乙" : "甲",
    );
    expect(fighterAt(next.state.fighters, 0).ap).toBe(2);
  }
  const skipped = await engine.dispatch(state, {
    kind: "answer",
    option: "pass",
    cards: [],
  });
  expect(skipped.state.phase).toBe("draw");
});

test("按颜色分配时禁止拆组，选定收牌角色后再询问回复目标", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [plan.名称] } },
      mode: { ...rules.mode, initialHand: [0, 0] },
      deck: ["heart", "spade", "club", "diamond"].map((suit, index) => ({
        id: index + 1,
        kind: delayed.名称,
        suit,
        rank: 1,
      })),
    },
    [plan],
  );
  const { state } = await engine.start(["a", "a"], 12);
  state.deck.sort((a, b) => a.id - b.id);
  const result = await engine.dispatch(state, {
    kind: "skill",
    skill: plan.名称,
    cards: [],
    count: 2,
  });
  const choices = result.state.decision?.options;
  expect(choices).toHaveLength(2);
  const option = choices?.find((o) => o.selection?.cards[0] === 1)?.id;
  const answer = { kind: "answer", option, cards: [1, 2, 3] };
  expect(
    (await engine.dispatch(result.state, { ...answer, cards: [2, 1, 3] })).ok,
  ).toBe(false);
  const give = await engine.dispatch(result.state, answer);
  expect(fighterAt(give.state.fighters, 0).hand.map((c) => c.id)).toEqual([1]);
  expect(give.state.decision?.options[0].targets).toEqual([1]);
  const heal = await engine.dispatch(give.state, {
    kind: "answer",
    option: give.state.decision?.options[0].id,
    cards: [],
  });
  expect(fighterAt(heal.state.fighters, 1).hand.map((c) => c.id)).toEqual([
    2, 3,
  ]);
  expect(
    [...give.events, ...heal.events]
      .map((e) => e.message)
      .filter((m) => m.kind === "skillCardsGained"),
  ).toMatchObject([
    { opponent: { seat: 0 }, count: 1, materials: [{ id: 1 }] },
    { opponent: { seat: 1 }, count: 2, materials: [{ id: 2 }, { id: 3 }] },
  ]);
  expect(heal.state.decision?.options.map((o) => o.targets)).toEqual([
    [0],
    [1],
    undefined,
  ]);
});

test("从弃牌堆分配至自己的手牌、其他角色手牌与牌堆顶", async () => {
  const skill = lang.定义技能({
    名称: "分配测试",
    类型: "普通技",
    描述: "分配三张牌",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({ 对方: lang.选择角色(lang.其它角色, 1) }),
    效果: ({ 对方 }) =>
      lang
        .观看(lang.弃牌堆(3))
        .分配为(
          lang.获取(1),
          lang.获取(1, 对方),
          lang.置于牌堆顶(1, lang.任意顺序),
        ),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [skill.名称] } },
    },
    [skill],
  );
  const draw = await engine.start(["a", "a"], 12);
  const { state } = await engine.dispatch(draw.state, {
    kind: "draw",
    count: 0,
  });
  state.discard = [11, 12, 13].map((id) => ({
    id,
    suit: "heart",
    rank: 1,
    kind: delayed.名称,
  }));
  const prompt = await engine.dispatch(state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  expect(
    prompt.state.decision?.options[0].selection?.distribution,
  ).toMatchObject({
    source: { zones: ["弃牌堆"] },
    lanes: [{ owner: 0 }, { owner: 1 }, { order: "top" }],
  });
  const done = await engine.dispatch(prompt.state, {
    kind: "answer",
    option: "confirm",
    cards: [12, 13, 11],
  });
  expect(fighterAt(done.state.fighters, 0).hand.at(-1)?.id).toBe(12);
  expect(
    requireAt(fighterAt(done.state.fighters, 1).hand, 0, "测试手牌").id,
  ).toBe(13);
  expect(requireAt(done.state.deck, 0, "测试牌堆").id).toBe(11);
  expect(done.state.discard).toEqual([]);
});

test("等量同色的不同花色按整组分配，组内顺序由玩家决定", async () => {
  const skill = lang.定义技能({
    名称: "按花色整理",
    类型: "普通技",
    描述: "各取一种花色置于牌堆顶与底",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({}),
    效果: () => lang.观看并分置牌堆顶底(4, "花色"),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [skill.名称] } },
    },
    [skill],
  );
  const { state } = await engine.dispatch(
    (await engine.start(["a", "a"], 12)).state,
    { kind: "draw", count: 0 },
  );
  state.deck = ["heart", "diamond", "heart", "diamond", "club"].map(
    (suit, i) => ({ kind: delayed.名称, id: 11 + i, suit, rank: 1 }),
  );
  const prompt = await engine.dispatch(state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  const choices = prompt.state.decision?.options;
  expect(choices?.map((o) => o.selection?.cards)).toEqual([
    [11, 13, 12, 14],
    [12, 14, 11, 13],
    undefined,
  ]);
  const submit = async (option: string, cards: number[]) =>
    await engine.dispatch(prompt.state, { kind: "answer", option, cards });
  expect((await submit("0", [11, 12, 13, 14])).ok).toBe(false);
  expect((await submit("pass", [])).state.deck).toEqual(state.deck);
  const done = await submit("1", [14, 12, 13, 11]);
  expect(done.ok).toBe(true);
  expect(done.state.deck.map((c) => c.id)).toEqual([14, 12, 15, 13, 11]);
});

test("程序连续两次分配，中途读档、拒绝重复牌和重洗均不重做前缀", async () => {
  const skill = lang.定义技能({
    名称: "两次分配",
    类型: "普通技",
    描述: "",
    时机: lang.自己的.摸牌阶段,
    发动: lang.可选({
      x: lang.消耗行动点({ 最少: 1, 最多: lang.可摸牌数.整除(3) }),
    }),
    效果: ({ x }) =>
      lang.顺序(
        lang
          .观看(lang.牌堆顶(x.乘以(3)))
          .分配为(lang.获取(x), lang.置于牌堆底(x.乘以(2), lang.任意顺序)),
        lang
          .观看(lang.牌堆顶(x.乘以(2)))
          .分配为(lang.获取(x), lang.置于牌堆底(x, lang.任意顺序)),
        lang.摸牌(x),
        lang.跳过摸牌阶段(),
      ),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [skill.名称] } },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          game.state.discard.push(...game.state.deck.splice(1));
        },
      },
      deck: Array.from({ length: 6 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
    },
    [JSON.parse(JSON.stringify(skill))],
  );
  const { state } = await engine.start(["a", "a"], 12);
  const before = JSON.stringify(state);
  let current = await engine.dispatch(state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
    count: 1,
  });
  expect(JSON.stringify(state)).toBe(before);
  expect(
    current.events.filter((e) => e.message.kind === "reshuffled"),
  ).toHaveLength(1);
  for (const count of [3, 2]) {
    const waiting = current.state;
    const json = JSON.stringify(waiting);
    const cards = waiting.decision?.preview?.map((c) => c.id).reverse() ?? [];
    expect(cards).toHaveLength(count);
    const action = { kind: "answer", option: "confirm", cards };
    const bad = await engine.dispatch(waiting, {
      ...action,
      cards: cards.map(() => cards[0]),
    });
    expect(bad.ok).toBe(false);
    expect(bad.events).toEqual([]);
    expect(bad.state).toBe(waiting);
    current = await engine.dispatch(waiting, action);
    expect(current.ok).toBe(true);
    expect(await engine.dispatch(JSON.parse(json), action)).toEqual(current);
    expect(JSON.stringify(waiting)).toBe(json);
    expect(fighterAt(current.state.fighters, 0).ap).toBe(2);
    expect(current.events.some((e) => e.message.kind === "reshuffled")).toBe(
      false,
    );
  }
  expect(current.state.phase).toBe("play");
  expect(fighterAt(current.state.fighters, 0).hand.length).toBe(3);
  expect(
    [...current.state.deck, ...fighterAt(current.state.fighters, 0).hand]
      .map((c) => c.id)
      .sort(),
  ).toEqual([1, 2, 3, 4, 5, 6]);
});
