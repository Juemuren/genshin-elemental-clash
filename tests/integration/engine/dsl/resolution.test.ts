import { 定义手牌, 定义技能 } from "@gec/dsl";
import * as lang from "@gec/dsl/language";
import { 从其他角色, 增加, 计算 } from "@gec/dsl/language/query";
import { prepareGame } from "@gec/engine";
import { Resolution } from "@gec/engine/core";
import {
  characterId,
  pay,
  queueSkillTriggers,
  seatDistance,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  createEngine,
  delayed,
  fixtureRules,
  oracle,
  rejudge,
  rules,
  sampleCard,
  steal,
  twoCards,
} from "./fixture";

test("对外查询不存在的座位没有操作，内部访问无效座位报告编号", async () => {
  const engine = createEngine(rules);
  const { state } = await engine.start(["a", "a"], 12);
  expect(engine.legalActions(state, 2)).toEqual([]);
  const game = prepareGame(rules, ["a", "a"], 12);
  expect(() => game.character(2)).toThrow("座位不存在：2");
});
test.each(["不存在的牌", "constructor"])(
  "计算费用拒绝未注册的牌 %s，即使本次免费",
  (kind) => {
    const game = prepareGame(rules, ["a", "a"], 1);
    const face = { id: 1, kind, suit: "heart", rank: 1 };
    const message = `计算费用：卡牌未注册「${kind}」`;
    expect(() => game.cost(0, face)).toThrow(message);
    game.state.freeCards = { 0: 1 };
    expect(() => game.cost(0, face)).toThrow(message);
    expect(game.cost(0, { ...face, kind: delayed.名称 })).toBe(0);
  },
);

test("区域选牌隐藏他人手牌，拒绝越界回答且能从快照继续移牌", async () => {
  const engine = createEngine({
    ...rules,
    cards: { [steal.名称]: { template: JSON.parse(JSON.stringify(steal)) } },
    deck: Array.from({ length: 8 }, (_, i) => ({
      ...sampleCard,
      kind: steal.名称,
      id: i + 1,
      instanceId: String(i + 1),
    })),
    mode: {
      ...rules.mode,
      initialize(game) {
        fighterAt(game.state.fighters, 1).hand.push(...takeCards(game, 2));
      },
    },
  });
  const { state } = await engine.start(["a", "a"], 12);
  const ready = await engine.dispatch(state, { kind: "draw", count: 0 });
  const card = requireAt(
    fighterAt(ready.state.fighters, 0).hand,
    0,
    "测试手牌",
  ).id;
  const waiting = await engine.dispatch(ready.state, {
    kind: "play",
    card,
    target: 1,
  });
  const snapshot = JSON.stringify(waiting.state);
  const broken = JSON.parse(snapshot);
  broken.decision.options = [];
  expect(() => engine.legalActions(broken, 0)).toThrow("决策缺少选项");
  const [first, second] = twoCards(fighterAt(waiting.state.fighters, 1).hand);
  expect(waiting.state.decision?.preview).toEqual(
    [first, second].map(({ id }) => ({
      id,
      faceDown: true,
    })),
  );
  expect(engine.legalActions(waiting.state, 1)).toEqual([]);
  const answer = (id: number) => ({
    kind: "answer" as const,
    option: "confirm",
    cards: [id],
  });
  expect((await engine.dispatch(waiting.state, answer(card))).ok).toBe(false);
  const result = await engine.dispatch(waiting.state, answer(second.id));
  expect(result.ok).toBe(true);
  expect(result.state.fighters.map((f) => f.hand.map((c) => c.id))).toEqual([
    [second.id],
    [first.id],
  ]);
  expect(
    await engine.dispatch(JSON.parse(snapshot), answer(second.id)),
  ).toEqual(result);
  expect(JSON.stringify(waiting.state)).toBe(snapshot);
});

test("卡牌注册拒绝在无来源或混合时机选取伤害来源", () => {
  for (const 触发 of [
    "自己的出牌阶段" as const,
    { 自己: ["受到有来源伤害后", "附着元素后"] as const },
  ]) {
    expect(() =>
      定义手牌({
        名称: "跨事件目标",
        类型: "基本牌",
        子类型: "防御牌",
        变体: delayed.变体,
        费用: 1,
        使用: {
          描述: "",
          触发: typeof 触发 === "string" ? 触发 : { 自己: [...触发.自己] },
          目标: { 范围: "伤害来源", 数量: 1 },
          效果: [],
        },
      }),
    ).toThrow(/伤害来源/);
  }
});

test("混合时机不能移除攻击目标", () => {
  expect(() =>
    定义手牌({
      名称: "跨事件打出",
      类型: "基本牌",
      子类型: "防御牌",
      变体: delayed.变体,
      费用: 1,
      打出: {
        描述: "",
        触发: { 自己: ["成为攻击牌目标后", "附着元素后"] },
        效果: [lang.移除自己这个目标],
      },
    }),
  ).toThrow(/不能移除攻击目标/);
});

test("等待时不能取帧，终局清除决策并拒绝追加工作", async () => {
  const { state } = await createEngine(rules).start(["a", "a"], 12);
  const game = new Resolution(
    structuredClone(state),
    fixtureRules(rules).rules,
  );
  game.push({ kind: "advance" });
  const title = { kind: "confirmCardSelection" } as const;
  game.waitFor({
    seat: 0,
    title,
    options: [{ id: "ok", label: title }],
    handler: { kind: "modeChoice" },
  });
  expect(() => game.takeFrame()).toThrow(/等待/);
  expect(game.state.stack).toHaveLength(1);
  game.finish("draw", { kind: "deckExhausted" });
  expect(game.state.decision).toBeUndefined();
  expect(game.state.stack).toEqual([]);
  expect(() => game.push({ kind: "advance" })).toThrow(/终局/);
});

test("开局结算完成后才交出稳定状态", async () => {
  const engine = createEngine({
    ...rules,
    mode: {
      ...rules.mode,
      initialize(game) {
        fighterAt(game.state.fighters, 0).hp = 3;
      },
    },
  });
  const { state } = await engine.start(["a", "a"], 12);
  expect(fighterAt(state.fighters, 0).hp).toBe(3);
});

test("同一事件先结算锁定技，同优先级从事件发起者按座次结算", async () => {
  const mandatory = lang.定义技能({
    名称: "测试锁定",
    类型: "锁定技",
    描述: "判定前触发",
    时机: "判定结果生效前",
    发动: lang.自动,
    效果: () => lang.无操作,
  });
  const { state } = await createEngine(rules).start(["a", "a"], 12);
  const game = new Resolution(state, {
    ...rules,
    characters: {
      a: { ...rules.characters.a, skills: [oracle.名称, mandatory.名称] },
    },
    skills: {
      [oracle.名称]: { program: oracle },
      [mandatory.名称]: { program: mandatory },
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

test("环形距离跳过阵亡角色，全场技能只修正一次", async () => {
  const skill = 定义技能({
    名称: "测试距离",
    类型: "锁定技",
    描述: "其它角色与其目标的距离加 1",
    修正: [计算("距离", 增加(1), 从其他角色)],
  });
  const book = {
    ...rules,
    characters: {
      ...rules.characters,
      b: { ...rules.characters.a, skills: [skill.名称] },
    },
    mode: {
      ...rules.mode,
      initialHand: [1, 0, 0, 0],
    },
  };
  const engine = createEngine(book, [skill]);
  const { state } = await engine.start(["a", "a", "b", "a"], 12);
  const game = new Resolution(state, {
    ...book,
    skills: {
      [skill.名称]: { template: skill },
    },
  });
  expect(seatDistance(game, 0, 1)).toBe(2);
  expect(seatDistance(game, 0, 2)).toBe(3);
  expect(seatDistance(game, 0, 3)).toBe(2);
  fighterAt(state.fighters, 1).dead = true;
  expect(seatDistance(game, 0, 2)).toBe(2);
});

test("延时锦囊经 JSON 恢复后在目标的判定阶段按最终牌面结算", async () => {
  const engine = createEngine(rules);
  const { state } = await engine.start(["a", "a"], 12);
  expect(state.fighters.map(({ instanceId }) => instanceId)).toEqual([
    "a-1",
    "a-2",
  ]);
  const ready = await engine.dispatch(state, { kind: "draw", count: 0 });
  const { id } = requireAt(
    fighterAt(ready.state.fighters, 0).hand,
    0,
    "初始手牌",
  );
  const used = await engine.dispatch(ready.state, {
    kind: "play",
    card: id,
    target: 1,
  });
  expect(used.ok).toBe(true);
  expect(fighterAt(used.state.fighters, 1).piles.判定区).toHaveLength(1);
  expect(used.state.discard).toHaveLength(0);
  const resumed = await engine.dispatch(
    JSON.parse(JSON.stringify(used.state)),
    { kind: "end" },
  );
  expect(resumed.ok).toBe(true);
  expect(resumed.state.turn).toBe(1);
  expect(resumed.state.phase).toBe("play");
  expect(fighterAt(resumed.state.fighters, 1).ap).toBe(1);
  expect(fighterAt(resumed.state.fighters, 1).piles.判定区).toHaveLength(0);
  expect(resumed.state.discard).toHaveLength(2);
});

test("组合代价先校验总 AP 与全部卡牌，失败时保留原状态", async () => {
  const { state } = await createEngine(rules).start(["a", "a"], 12);
  const game = new Resolution(state, rules);
  const 自己 = characterId(game, 0);
  const { instanceId } = requireAt(
    fighterAt(state.fighters, 0).hand,
    0,
    "初始手牌",
  );
  if (!instanceId) throw new Error("测试手牌缺少实例标识");
  expect(() =>
    pay(
      game,
      0,
      { 种类: "弃置牌", 牌: [instanceId] },
      { 种类: "减少行动点数", 角色: 自己, 点数: 2 },
      { 种类: "减少行动点数", 角色: 自己, 点数: 2 },
    ),
  ).toThrow("无法支付效果代价");
  expect(fighterAt(state.fighters, 0).ap).toBe(3);
  expect(fighterAt(state.fighters, 0).hand).toHaveLength(1);
  expect(state.discard).toHaveLength(0);
  pay(
    game,
    0,
    { 种类: "弃置牌", 牌: [instanceId] },
    { 种类: "减少行动点数", 角色: 自己, 点数: 3 },
  );
  expect(fighterAt(state.fighters, 0).ap).toBe(0);
  expect(fighterAt(state.fighters, 0).hand).toHaveLength(0);
  expect(state.discard).toHaveLength(1);
});

test("等待期间修改构建环境不会重做前缀或改变已绑定的分支", async () => {
  let amount = 1;
  const skill = lang.定义技能({
    名称: "测试续体",
    类型: "普通技",
    描述: "扣除 AP 后选择",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({}),
    效果: () =>
      lang.顺序(
        lang.减少行动点(amount),
        lang
          .令(lang.自己)
          .选择其一(
            lang.选项("甲", lang.增加护盾(amount)),
            lang.选项("乙", lang.无操作),
          ),
      ),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [skill.名称] } },
    },
    [skill],
  );
  const opening = await engine.start(["a", "a"], 12);
  const ready = await engine.dispatch(opening.state, {
    kind: "draw",
    count: 0,
  });
  const { state } = await engine.dispatch(ready.state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  const answer = engine
    .legalActions(state)
    .find((o) => o.action.kind === "answer")?.action;
  expect(answer).toBeDefined();
  const original = structuredClone(state);
  for (amount of [2, 0]) {
    const restored = await engine.dispatch(
      JSON.parse(JSON.stringify(state)),
      answer,
    );
    expect(restored.state.fighters[0]).toMatchObject({ ap: 2, sp: 1 });
    expect(state).toEqual(original);
  }
  const done = await engine.dispatch(state, answer);
  expect(done.ok).toBe(true);
  expect(done.state.decision).toBeUndefined();
  expect(fighterAt(done.state.fighters, 0).ap).toBe(2);
});

test.each([oracle, rejudge])("判定响应 $名称", async (response) => {
  const skill = lang.定义技能({
    名称: "测试判定",
    类型: "普通技",
    描述: "支付一点 AP 后判定，红色回复一点生命。",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({ 消耗: lang.行动点(1) }),
    效果: () =>
      lang
        .进行判定(lang.自己)
        .按颜色({ 红色: lang.回复生命(1), 黑色: lang.无操作 }),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [skill.名称] },
        b: { ...rules.characters.a, skills: [response.名称] },
      },
      mode: { ...rules.mode, initialHand: [0, response === oracle ? 1 : 0] },
    },
    [skill, response],
  );
  const { state } = await engine.start(["a", "b"], 12);
  fighterAt(state.fighters, 0).hp = 2;
  if (response === oracle)
    requireAt(fighterAt(state.fighters, 1).hand, 0, "测试手牌").suit = "heart";
  else requireAt(state.deck, 1, "测试牌堆").suit = "heart";
  requireAt(state.deck, 0, "测试牌堆").suit = "club";
  const ready = await engine.dispatch(state, { kind: "draw", count: 0 });
  const activation = await engine.dispatch(ready.state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  expect(fighterAt(activation.state.fighters, 0).ap).toBe(2);
  expect(activation.state.decision?.activationSkill).toBe(response.名称);
  const restored = JSON.parse(JSON.stringify(activation.state));
  const offer = engine
    .legalActions(restored, 1)
    .find(
      ({ responseCard, action }) =>
        responseCard !== undefined ||
        (action.kind === "answer" && action.option === "activate"),
    );
  if (!offer) throw new Error("判定替换没有可选手牌");
  const settled = await engine.dispatch(restored, offer.action, 1);
  expect(await engine.dispatch(activation.state, offer.action, 1)).toEqual(
    settled,
  );
  expect(settled.ok).toBe(true);
  expect(settled.state.decision).toBeUndefined();
  expect(settled.state.fighters[0]).toMatchObject({ ap: 2, hp: 3 });
  expect(fighterAt(settled.state.fighters, 1).hand).toHaveLength(0);
  expect(settled.state.discard).toHaveLength(2);
  expect(
    settled.state.activations?.filter((entry) => entry.skill === skill.名称),
  ).toHaveLength(1);
});
