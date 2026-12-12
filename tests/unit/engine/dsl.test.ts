import { expect, test } from "vitest";
import {
  减少行动点数,
  可主动出牌,
  增加生命点数,
  定义手牌,
  定义技能,
  花色点数对,
} from "../../../data/dsl";
import dawn from "../../../data/templates/skills/l/黎明";
import oracle from "../../../data/templates/skills/z/占卜";
import plan from "../../../data/templates/skills/z/智谋";
import { createEngine } from "../../../src/engine";
import { Resolution } from "../../../src/engine/core";
import { effectContext } from "../../../src/engine/dsl";
import { queueSkillTriggers } from "../../../src/engine/dsl-skills";
import type { Rulebook } from "../../../src/engine/rules";

const delayed = 定义手牌({
  名称: "测试延时牌",
  类型: "锦囊牌",
  子类型: "延时锦囊牌",
  变体: 花色点数对(["红桃", "红桃"], ["A"]),
  费用: 1,
  使用: {
    描述: "判定后减少 AP 并跳过摸牌阶段",
    触发: 可主动出牌,
    目标: ({ 自己, 存活角色 }) => ({
      候选: 存活角色.filter((id) => id !== 自己),
      数量: 1,
    }),
    效果: async ({ 修改点数, 事件, 获取卡牌信息, 跳过阶段 }) => {
      if (
        事件.种类 !== "判定结果生效后" ||
        获取卡牌信息(事件.判定牌).颜色 !== "红色"
      )
        return;
      await 修改点数(减少行动点数(事件.角色, 2));
      await 跳过阶段(事件.角色, "摸牌阶段");
    },
  },
});

const rules = {
  cards: { [delayed.名称]: { cost: 1, template: delayed } },
  characters: { a: { hp: 4, ap: 3, element: "pyro", skills: [] } },
  skills: {},
  statuses: {},
  effects: {},
  reaction: () => undefined,
  makeDeck: () =>
    delayed.变体.map((_, index) => ({
      id: index + 1,
      instanceId: `${delayed.名称}-${index + 1}`,
      kind: delayed.名称,
      suit: "heart",
      rank: 1,
    })),
  mode: {
    automatic: [false, false],
    initialHand: [1, 0],
    defeat: ["defeat", "victory"],
    surrenderRound: 3,
  },
} satisfies Rulebook;

test("同一事件先结算锁定技，同优先级从事件发起者按座次结算", () => {
  const mandatory = 定义技能({
    名称: "测试锁定",
    类型: "锁定技",
    描述: "锁定技，判定前触发",
    效果: () => {},
  });
  const { state } = createEngine(rules).start(["a", "a"], 12);
  const game = new Resolution(state, {
    ...rules,
    characters: {
      a: { ...rules.characters.a, skills: [oracle.名称, mandatory.名称] },
    },
    skills: {
      [oracle.名称]: { template: oracle },
      [mandatory.名称]: { template: mandatory },
    },
  });
  queueSkillTriggers(
    game,
    { 种类: "判定结果生效前", 角色: "a-2", 判定牌: "1" },
    game.seatsFrom(1),
  );
  expect(
    state.stack
      .slice()
      .reverse()
      .flatMap((frame) =>
        frame.kind === "skillTrigger" ? [[frame.skill, frame.seat]] : [],
      ),
  ).toEqual([
    [mandatory.名称, 1],
    [mandatory.名称, 0],
    [oracle.名称, 1],
    [oracle.名称, 0],
  ]);
});

test("环形距离跳过阵亡角色，全场技能只修正一次", () => {
  const skill = 定义技能({
    名称: "测试距离",
    类型: "锁定技",
    描述: "其它角色与其目标的距离加 1",
    效果: {
      计算距离: {
        范围: "全场",
        执行: ({ 自己, 事件 }) => (事件.从 !== 自己 ? { 增减: 1 } : undefined),
      },
    },
  });
  const book = {
    ...rules,
    characters: {
      ...rules.characters,
      b: { ...rules.characters.a, skills: [skill.名称] },
    },
    mode: {
      ...rules.mode,
      automatic: [false, false, false, false],
      initialHand: [1, 0, 0, 0],
    },
  };
  const engine = createEngine(book, [skill]);
  const { state } = engine.start(["a", "a", "b", "a"], 12);
  const game = new Resolution(state, {
    ...book,
    skills: {
      [skill.名称]: { template: skill },
    },
  });
  expect(game.distance(0, 1)).toBe(2);
  expect(game.distance(0, 2)).toBe(3);
  expect(game.distance(0, 3)).toBe(2);
  state.fighters[1].dead = true;
  expect(game.distance(0, 2)).toBe(2);
});

test("延时锦囊经 JSON 恢复后在目标的判定阶段异步结算", async () => {
  const engine = createEngine(rules);
  const { state } = engine.start(["a", "a"], 12);
  expect(state.fighters.map(({ instanceId }) => instanceId)).toEqual([
    "a-1",
    "a-2",
  ]);
  const ready = engine.dispatch(state, { kind: "draw", count: 0 });
  const [{ id }] = ready.state.fighters[0].hand;
  const used = engine.dispatch(ready.state, {
    kind: "play",
    card: id,
    target: 1,
  });
  expect(used.ok).toBe(true);
  expect(used.state.fighters[1].piles.判定区).toHaveLength(1);
  expect(used.state.discard).toHaveLength(0);
  const resumed = await engine.dispatchAsync(
    JSON.parse(JSON.stringify(used.state)),
    { kind: "end" },
  );
  expect(resumed.ok).toBe(true);
  expect(resumed.state.turn).toBe(1);
  expect(resumed.state.phase).toBe("play");
  expect(resumed.state.fighters[1].ap).toBe(1);
  expect(resumed.state.fighters[1].piles.判定区).toHaveLength(0);
  expect(resumed.state.discard).toHaveLength(2);
});

test("组合代价先校验总 AP 与全部卡牌，失败时保留原状态", async () => {
  const { state } = createEngine(rules).start(["a", "a"], 12);
  const game = new Resolution(state, rules);
  const { 自己, 支付代价 } = effectContext(game, 0);
  const [{ instanceId }] = state.fighters[0].hand;
  if (!instanceId) throw new Error("测试手牌缺少实例标识");
  await expect(
    支付代价(
      { 种类: "弃置牌", 牌: [instanceId] },
      { 种类: "减少行动点数", 角色: 自己, 点数: 2 },
      { 种类: "减少行动点数", 角色: 自己, 点数: 2 },
    ),
  ).rejects.toThrow("无法支付效果代价");
  expect(state.fighters[0].ap).toBe(3);
  expect(state.fighters[0].hand).toHaveLength(1);
  expect(state.discard).toHaveLength(0);
  await 支付代价(
    { 种类: "弃置牌", 牌: [instanceId] },
    { 种类: "减少行动点数", 角色: 自己, 点数: 3 },
  );
  expect(state.fighters[0].ap).toBe(0);
  expect(state.fighters[0].hand).toHaveLength(0);
  expect(state.discard).toHaveLength(1);
});

test("效果在判定替换期间存档后恢复，代价只支付一次", async () => {
  const skill = 定义技能({
    名称: "测试判定",
    类型: "普通技",
    描述: "支付一点 AP 后判定，红色回复一点生命。",
    触发: 可主动出牌,
    发动: () => ({ 行动点数: 1 }),
    效果: async ({ 修改点数, 自己, 进行判定, 获取卡牌信息 }) => {
      if (获取卡牌信息(await 进行判定(自己)).颜色 === "红色")
        await 修改点数(增加生命点数(自己, 1));
    },
  });
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [skill.名称] },
        b: { ...rules.characters.a, skills: [oracle.名称] },
      },
      mode: { ...rules.mode, initialHand: [0, 1] },
    },
    [skill, oracle],
  );
  const { state } = engine.start(["a", "b"], 12);
  state.fighters[0].hp = 2;
  state.fighters[1].hand[0].suit = "heart";
  state.deck[0].suit = "club";
  const ready = engine.dispatch(state, { kind: "draw", count: 0 });
  const activation = await engine.dispatchAsync(ready.state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  expect(activation.state.fighters[0].ap).toBe(2);
  expect(activation.state.decision?.activationSkill).toBe("占卜");
  const restored = JSON.parse(JSON.stringify(activation.state));
  const offer = engine
    .legalActions(restored, 1)
    .find(({ responseCard }) => responseCard !== undefined);
  if (!offer) throw new Error("判定替换没有可选手牌");
  const settled = await engine.dispatchAsync(restored, offer.action, 1);
  expect(settled.ok).toBe(true);
  expect(settled.state.decision).toBeUndefined();
  expect(settled.state.fighters[0]).toMatchObject({ ap: 2, hp: 3 });
  expect(settled.state.fighters[1].hand).toHaveLength(0);
  expect(settled.state.discard).toHaveLength(2);
  expect(
    settled.state.activations?.filter((entry) => entry.skill === skill.名称),
  ).toHaveLength(1);
});

test("从展示牌中选牌使用普通选牌提示", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [plan.名称] } },
      mode: { ...rules.mode, initialHand: [0, 0] },
    },
    [plan],
  );
  const { state } = engine.start(["a", "a"], 12);
  const result = await engine.dispatchAsync(state, {
    kind: "skill",
    skill: plan.名称,
    cards: [],
    count: 1,
  });
  expect(result.ok).toBe(true);
  expect(result.state.decision).toMatchObject({
    title: { kind: "selectCards" },
    preview: [{ kind: delayed.名称 }, { kind: delayed.名称 }],
    options: [{ label: { kind: "confirmCardSelection" } }],
  });
});

test("黎明恢复后按选取顺序分配牌，发动代价只支付一次", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [dawn.名称] } },
      mode: { ...rules.mode, initialHand: [0, 0] },
      makeDeck: () =>
        Array.from({ length: 6 }, (_, index) => ({
          id: index + 1,
          instanceId: `牌-${index + 1}`,
          kind: delayed.名称,
          suit: "heart",
          rank: 1,
        })),
    },
    [dawn],
  );
  const { state } = engine.start(["a", "a"], 12);
  const [first, second, third, fourth, ...rest] = state.deck.map(
    ({ id }) => id,
  );
  const preview = await engine.dispatchAsync(state, {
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
  expect(preview.state.fighters[0].ap).toBe(1);
  expect(preview.state.deck.map(({ id }) => id)).toEqual([
    first,
    second,
    third,
    fourth,
    ...rest,
  ]);
  const settled = await engine.dispatchAsync(
    JSON.parse(JSON.stringify(preview.state)),
    {
      kind: "answer",
      option: "confirm",
      cards: [third, first, fourth, second],
    },
  );
  expect(settled.ok).toBe(true);
  expect(settled.state.phase).toBe("play");
  expect(settled.state.fighters[0].ap).toBe(1);
  expect(settled.state.fighters[0].hand.map(({ id }) => id)).toEqual([
    third,
    first,
  ]);
  expect(settled.state.deck.map(({ id }) => id)).toEqual([
    ...rest,
    fourth,
    second,
  ]);
});

test("同一角色可任选同时触发的技能，结算后重新检查其余技能", async () => {
  const skills = ["甲", "乙"].map((名称) =>
    定义技能({
      名称,
      类型: "普通技",
      描述: "开始阶段消耗 1 AP",
      触发: ({ 事件, 自己 }) =>
        事件.种类 === "进入阶段" &&
        事件.阶段 === "开始阶段" &&
        事件.角色 === 自己,
      发动: () => ({ 行动点数: 1 }),
      效果: () => {},
    }),
  );
  const engine = createEngine({
    ...rules,
    characters: {
      a: { ...rules.characters.a, skills: skills.map((skill) => skill.名称) },
    },
    skills: Object.fromEntries(
      skills.map((template) => [template.名称, { template }]),
    ),
  });
  const { state } = await engine.startAsync(["a", "a"], 12);
  const options = engine
    .legalActions(state)
    .filter((offer) => offer.key !== "pass");
  expect(options.map((o) => o.activationSkill)).toEqual(["甲", "乙"]);
  for (const option of options) {
    const next = await engine.dispatchAsync(state, option.action);
    expect(next.state.decision?.activationSkill).toBe(
      option.activationSkill === "甲" ? "乙" : "甲",
    );
    expect(next.state.fighters[0].ap).toBe(2);
  }
  const skipped = await engine.dispatchAsync(state, {
    kind: "answer",
    option: "pass",
    cards: [],
  });
  expect(skipped.state.phase).toBe("draw");
});
