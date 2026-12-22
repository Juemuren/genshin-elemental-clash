import { statuses } from "@gec/content/testing";
import type { SkillTemplate } from "@gec/dsl";
import { 定义手牌, 定义技能, 花色点数对 } from "@gec/dsl";
import * as lang from "@gec/dsl/language";
import { 从其他角色, 增加, 计算 } from "@gec/dsl/language/query";
import {
  createEngine as buildEngine,
  dealOpening,
  prepareGame,
  settle,
} from "@gec/engine";
import { Resolution } from "@gec/engine/core";
import type { Rulebook } from "@gec/engine/rules";
import {
  attack,
  characterId,
  convertedCard,
  duelFighters,
  modifiedDamageElement,
  pay,
  queueSkillTriggers,
  registerSkills,
} from "@gec/engine/testing";
import { type Card, fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card, equipment, program, skill } from "../../fixtures/templates";

const rescueCard = card("甜甜花酿鸡");
const steal = card("顺手牵羊");
const cocoon = skill("冰蛹");
const chalk = skill("白垩");
const bloom = skill("风花");
const rejudge = skill("改命");
const thirst = skill("渴血");
const dawn = skill("黎明");
const gift = skill("卖萌");
const mirror = skill("水镜");
const burst = skill("无想");
const bird = skill("巡翼");
const cloud = skill("云来");
const protect = skill("樱佑");
const hunt = skill("眼狩");
const oracle = program("占卜");
const zhao = skill("昭理");
const plan = skill("智谋");
const exchange = skill("质变");

type Fixture = Omit<Rulebook, "mode"> & {
  mode: Rulebook["mode"] & { initialize?: (game: Resolution) => void };
};
function fixtureRules(input: Fixture) {
  const {
    mode: { initialize, ...mode },
    ...data
  } = input;
  return { rules: { ...data, mode }, initialize };
}
function createEngine(input: Fixture, templates: SkillTemplate[] = []) {
  const { rules, initialize } = fixtureRules(input);
  const engine = buildEngine(rules, templates);
  if (!initialize) return engine;
  const registered = registerSkills(rules, templates);
  return {
    ...engine,
    async start(characters: readonly string[], seed: number) {
      const game = prepareGame(registered, characters, seed);
      initialize(game);
      return settle(dealOpening(game));
    },
  };
}

const delayed = 定义手牌({
  名称: "测试延时牌",
  类型: "锦囊牌",
  子类型: "延时锦囊牌",
  变体: 花色点数对(["红桃", "红桃"], ["A"]),
  费用: 1,
  使用: {
    描述: "判定后减少 AP 并跳过摸牌阶段",
    触发: "自己的出牌阶段",
    目标: { 范围: "其它角色", 数量: 1 },
    效果: [
      lang.判定牌.按颜色({
        红色: [
          lang.对每名目标((角色) =>
            lang.顺序(
              lang.减少行动点(2, 角色),
              lang.跳过阶段(角色, "摸牌阶段"),
            ),
          ),
        ],
        黑色: [],
      }),
    ],
  },
});

const rules = {
  cards: { [delayed.名称]: { cost: 1, template: delayed } },
  characters: { a: { hp: 4, ap: 3, element: "pyro", skills: [] } },
  skills: {},
  statuses: {},
  points: {},
  rescueStatus: "濒死状态",

  reactions: {},
  deck: delayed.变体.map((_, index) => ({
    id: index + 1,
    instanceId: `${delayed.名称}-${index + 1}`,
    kind: delayed.名称,
    suit: "heart",
    rank: 1,
  })),
  mode: {
    initialHand: [1, 0],
    defeat: ["defeat", "victory"],
    surrenderRound: 3,
  },
} satisfies Rulebook;

const sampleCard = requireAt(rules.deck, 0, "测试牌堆");
function takeCard(game: Resolution) {
  return requireAt(game.take(1), 0, "测试摸牌");
}
function twoCards(cards: readonly Card[]) {
  return [
    requireAt(cards, 0, "测试卡牌"),
    requireAt(cards, 1, "测试卡牌"),
  ] as const;
}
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
        fighterAt(game.state.fighters, 1).hand.push(...game.take(2));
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
    { 自己: ["受到有来源伤害后", "请求打出手牌"] as const },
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
  expect(game.distance(0, 1)).toBe(2);
  expect(game.distance(0, 2)).toBe(3);
  expect(game.distance(0, 3)).toBe(2);
  fighterAt(state.fighters, 1).dead = true;
  expect(game.distance(0, 2)).toBe(2);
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

test("樱佑分支从同一快照独立恢复，移牌触发嵌套询问后继续原伤害", async () => {
  const nested = lang.定义技能({
    名称: "移牌响应",
    类型: "普通技",
    描述: "一次获得两张牌后可摸牌",
    时机: "获得手牌后",
    条件: () => lang.本次移牌张数为(2),
    发动: lang.可选({}),
    效果: () => lang.摸牌(1),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [nested.名称] },
        b: { ...rules.characters.a, skills: [protect.名称] },
      },
      deck: Array.from({ length: 12 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          for (const card of game.take(2)) game.placeInPile(0, "樱", card);
          game.damage({ source: 0, target: 1, amount: 3 });
        },
      },
    },
    [protect, nested],
  );
  const { state } = await engine.start(["a", "b"], 12);
  const cards = fighterAt(state.fighters, 0).piles.樱?.map((c) => c.id);
  const pass = await engine.dispatch(
    state,
    { kind: "answer", option: "pass", cards: [] },
    1,
  );
  expect(fighterAt(pass.state.fighters, 1).hp).toBe(1);
  const option = state.decision?.options.find(
    (o) => o.selection?.count === 2,
  )?.id;
  const pick = { kind: "answer", option, cards };
  const moved = await engine.dispatch(state, pick, 1);
  expect(moved.ok).toBe(true);
  expect(moved.state.decision?.activationSkill).toBe(nested.名称);
  expect(fighterAt(moved.state.fighters, 1).hp).toBe(4);
  expect(
    moved.state.stack.find((frame) => frame.kind === "defend"),
  ).toMatchObject({ hit: { amount: 1 } });
  expect(fighterAt(moved.state.fighters, 0).hand.map((c) => c.id)).toEqual(
    cards,
  );
  const answer = { kind: "answer", option: "activate", cards: [] };
  const result = await engine.dispatch(moved.state, answer);
  expect(fighterAt(result.state.fighters, 1).hp).toBe(3);
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(moved.state)), answer),
  ).toEqual(result);
});

test("风花忽略首张牌，根据已经离开原区域的上一张牌面触发", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [bloom.名称] } },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          game.state.phase = "play";
          const [first, second] = twoCards(game.take(2));
          const virtual = convertedCard(game, [second], delayed.名称);
          game.state.previous = virtual;
          game.state.penultimate = first;
          const event = {
            种类: "使用手牌后",
            角色: characterId(game, 0),
            卡牌: virtual.instanceId ?? "",
          } as const;
          queueSkillTriggers(
            game,
            { ...event, 上一张牌: first.instanceId },
            [0],
          );
          queueSkillTriggers(game, event, [0]);
        },
      },
    },
    [bloom],
  );
  const { state } = await engine.start(["a", "a"], 12);
  expect(state.decision?.activationSkill).toBe(bloom.名称);
  const result = await engine.dispatch(state, {
    kind: "answer",
    option: "pass",
    cards: [],
  });
  expect(result.state.decision?.activationSkill).not.toBe(bloom.名称);
});

test("退还的牌能在原伤害造成濒死后用于救援，读档不重复移动", async () => {
  const engine = createEngine(
    {
      ...rules,
      cards: {
        [delayed.名称]: {
          ...rules.cards[delayed.名称],
          template: { ...rescueCard, 名称: delayed.名称 },
        },
      },
      characters: {
        a: rules.characters.a,
        b: { ...rules.characters.a, skills: [protect.名称] },
      },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          game.placeInPile(0, "樱", takeCard(game));
          game.damage({ source: 0, target: 1, amount: 5 });
        },
      },
    },
    [protect],
  );
  const { state } = await engine.start(["a", "b"], 12);
  const id = requireAt(fighterAt(state.fighters, 0).piles.樱 ?? [], 0, "樱").id;
  const pick = { kind: "answer", option: "activate", cards: [id] };
  const rescue = await engine.dispatch(state, pick, 1);
  expect(rescue.ok).toBe(true);
  expect(rescue.state.decision?.title.kind).toBe("rescuePrompt");
  expect(fighterAt(rescue.state.fighters, 1).hp).toBe(0);
  const action = { kind: "answer", option: String(id), cards: [] };
  const saved = await engine.dispatch(rescue.state, action, 0);
  expect(saved.ok).toBe(true);
  expect(fighterAt(saved.state.fighters, 1).hp).toBe(1);
  expect(fighterAt(saved.state.fighters, 0).hand).toHaveLength(0);
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(rescue.state)), action, 0),
  ).toEqual(saved);
});

test("试炼的选择者独立于发动者，弃牌与伤害分支读档后只执行所选效果", async () => {
  const skill = lang.定义技能({
    名称: "试炼",
    描述: "目标选择弃牌或受伤",
    类型: "普通技",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({ 目标: lang.选择角色(lang.其它角色, 1) }),
    效果: ({ 目标 }) =>
      lang
        .令(目标)
        .选择其一(
          lang.选项("弃置两张手牌", lang.摸牌(1), { 弃置手牌: 2 }),
          lang.选项(
            "受到火元素伤害",
            lang.造成伤害({ 目标, 元素: "火", 点数: 1 }),
          ),
        ),
  });
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [skill.名称] } },
      deck: Array.from({ length: 8 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: { ...rules.mode, initialHand: [0, 2] },
    },
    [skill],
  );
  const initial = await engine.start(["a", "a"], 12);
  const play = await engine.dispatch(initial.state, { kind: "draw", count: 0 });
  const wait = await engine.dispatch(play.state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  expect(wait.state.decision?.seat).toBe(1);
  const choice = { kind: "answer", option: "0", cards: [] };
  expect((await engine.dispatch(wait.state, choice, 0)).ok).toBe(false);
  const cost = await engine.dispatch(wait.state, choice, 1);
  expect(cost.state.decision?.seat).toBe(1);
  expect(fighterAt(cost.state.fighters, 0).hand).toHaveLength(0);
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(wait.state)), choice, 1),
  ).toEqual(cost);
  const cards = fighterAt(cost.state.fighters, 1).hand.map((c) => c.id);
  const action = { kind: "answer", option: "confirm", cards };
  const discarded = await engine.dispatch(cost.state, action, 1);
  expect(discarded.ok).toBe(true);
  expect(fighterAt(discarded.state.fighters, 1).hand).toHaveLength(0);
  expect(fighterAt(discarded.state.fighters, 0).hand).toHaveLength(1);
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(cost.state)), action, 1),
  ).toEqual(discarded);
  const hurt = await engine.dispatch(wait.state, { ...choice, option: "1" }, 1);
  expect(fighterAt(hurt.state.fighters, 1).hp).toBe(3);
  expect(fighterAt(hurt.state.fighters, 1).hand).toHaveLength(2);
  expect(fighterAt(hurt.state.fighters, 0).hand).toHaveLength(0);
  const again = await engine.dispatch(discarded.state, {
    kind: "skill",
    skill: skill.名称,
    cards: [],
  });
  expect(again.state.decision?.options.map((o) => o.label)).toEqual([
    { kind: "effectOption", option: "受到火元素伤害" },
  ]);
});

test("弃牌费用受生命上限约束，无效提交不支付，按实际支付张数补牌且限次", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [exchange.名称] } },
      deck: Array.from({ length: 10 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: {
        ...rules.mode,
        initialHand: [3, 0],
        initialize(game) {
          fighterAt(game.state.fighters, 0).hp = 2;
        },
      },
    },
    [exchange],
  );
  const start = await engine.start(["a", "a"], 12);
  const { state } = await engine.dispatch(start.state, {
    kind: "draw",
    count: 0,
  });
  const ids = fighterAt(state.fighters, 0).hand.map((c) => c.id);
  const snapshot = structuredClone(state);
  const submit = (cards: number[]) =>
    engine.dispatch(state, { kind: "skill", skill: exchange.名称, cards });
  const firstId = requireAt(ids, 0, "手牌");
  for (const invalid of [[], ids, [firstId, firstId]])
    expect((await submit(invalid)).ok).toBe(false);
  expect(state).toEqual(snapshot);
  const used = await submit(ids.slice(0, 2));
  expect(used.ok).toBe(true);
  expect(used.state.discard.map((c) => c.id)).toEqual(ids.slice(0, 2));
  expect(fighterAt(used.state.fighters, 0).hand).toHaveLength(3);
  expect(
    engine
      .legalActions(used.state, 0)
      .some(
        ({ action }) =>
          action.kind === "skill" && action.skill === exchange.名称,
      ),
  ).toBe(false);
});

test("石化按解除前的同状态角色数造成伤害，恢复回合时不重复结算", async () => {
  const engine = createEngine({
    ...rules,
    statuses: JSON.parse(JSON.stringify(statuses)),
    mode: {
      ...rules.mode,
      initialize(game) {
        for (const f of game.state.fighters) f.statuses = ["石化状态"];
      },
    },
  });
  const { state } = await engine.start(["a", "a"], 12);
  expect(state.fighters[0]).toMatchObject({ hp: 2, statuses: [] });
  expect(state.fighters[1]).toMatchObject({ hp: 4, statuses: ["石化状态"] });
  const drawn = await engine.dispatch(JSON.parse(JSON.stringify(state)), {
    kind: "draw",
    count: 0,
  });
  expect(drawn.ok).toBe(true);
  expect(fighterAt(drawn.state.fighters, 0).hp).toBe(2);
});

test("目标遍历次数独立于效果是否引用目标，支付与读档后仍按实际人数执行", async () => {
  const template = 定义手牌({
    名称: "逐人补牌",
    类型: "锦囊牌",
    子类型: "即时锦囊牌",
    费用: 1,
    变体: [{ 花色: "梅花", 点数: "A" }],
    使用: {
      描述: "每名角色令自己摸一张牌",
      触发: "自己的出牌阶段",
      目标: { 范围: "存活角色", 数量: "全部" },
      效果: [lang.对每名目标(() => lang.摸牌(1))],
    },
  });
  const engine = createEngine({
    ...rules,
    cards: {
      [template.名称]: { template: JSON.parse(JSON.stringify(template)) },
    },
    deck: Array.from({ length: 6 }, (_, i) => ({
      ...sampleCard,
      kind: template.名称,
      id: i + 1,
      instanceId: String(i + 1),
    })),
  });
  const start = await engine.start(["a", "a"], 12);
  const { state } = await engine.dispatch(start.state, {
    kind: "draw",
    count: 0,
  });
  const play = engine
    .legalActions(state, 0)
    .find((o) => o.action.kind === "play");
  if (!play) throw new Error("缺少用牌候选");
  const used = await engine.dispatch(
    JSON.parse(JSON.stringify(state)),
    play.action,
  );
  expect(used.ok).toBe(true);
  expect(fighterAt(used.state.fighters, 0).hand).toHaveLength(2);
  expect(fighterAt(used.state.fighters, 1).hand).toHaveLength(0);
});
test("主动用牌不可越过响应窗口操作伤害、取消目标或读取事件角色", () => {
  for (const effect of [
    lang.抵消本次伤害(1),
    lang.移除所选目标,
    lang.移除自己这个目标,
    lang.对事件角色((角色) => lang.回复生命(1, 角色)),
  ]) {
    expect(() =>
      定义手牌({
        名称: "越界响应",
        类型: "基本牌",
        子类型: "防御牌",
        费用: 1,
        变体: [{ 花色: "梅花", 点数: "A" }],
        使用: {
          描述: "",
          触发: "自己的出牌阶段",
          目标: { 范围: "自己", 数量: 1 },
          效果: [effect],
        },
      }),
    ).toThrow(/当前时机/);
  }
});

test("开始阶段先执行锁定技，再给出普通技选择，暗将可放弃或确认亮将", async () => {
  const shield = lang.定义技能({
    名称: "盾",
    类型: "锁定技",
    描述: "",
    时机: lang.自己的.进入开始阶段,
    发动: lang.自动,
    效果: () => lang.顺序(lang.增加护盾(1), lang.附着元素(lang.自己, "水")),
  });
  const bonus = lang.定义技能({
    名称: "补给",
    类型: "普通技",
    描述: "",
    时机: lang.自己的.进入开始阶段,
    发动: lang.可选({}),
    效果: () => lang.摸牌(1),
  });
  for (const required of [true, false]) {
    const engine = createEngine(
      {
        ...rules,
        characters: {
          a: { ...rules.characters.a, skills: [bonus.名称, shield.名称] },
        },
        mode: { ...rules.mode, optionalLocked: !required },
      },
      [bonus, shield],
    );
    const { state } = await engine.start(["a", "a"], 12);
    const check = (s: typeof state) => {
      expect(s.decision?.activationSkill).toBe(bonus.名称);
      expect(s.fighters[0]).toMatchObject({ sp: 1, aura: "hydro" });
      expect(
        s.activations?.filter((a) => a.skill === shield.名称),
      ).toHaveLength(1);
    };
    if (required) {
      check(state);
      continue;
    }
    expect(state.decision?.activationSkill).toBe(shield.名称);
    const pass = await engine.dispatch(state, {
      kind: "answer",
      option: "pass",
      cards: [],
    });
    expect(fighterAt(pass.state.fighters, 0).sp).toBe(0);
    expect(pass.state.decision?.activationSkill).toBe(bonus.名称);
    const confirmed = await engine.dispatch(JSON.parse(JSON.stringify(state)), {
      kind: "answer",
      option: "activate",
      cards: [],
    });
    if (!confirmed.ok) throw new Error("未能确认锁定技");
    check(confirmed.state);
  }
});

test("判定牌分支须穷尽牌面并且只在延时结算时可用", () => {
  const select = lang.判定牌.按颜色({ 红色: [], 黑色: [] });
  const make = (子类型: "即时锦囊牌" | "延时锦囊牌", 效果: (typeof select)[]) =>
    定义手牌({
      名称: "判定分支",
      类型: "锦囊牌",
      子类型,
      费用: 1,
      变体: delayed.变体,
      使用: {
        描述: "",
        触发: "自己的出牌阶段",
        目标: { 范围: "自己", 数量: 1 },
        效果,
      },
    });
  expect(() => make("即时锦囊牌", [select])).toThrow(/没有判定牌绑定/);
  const incomplete = JSON.parse(JSON.stringify(select));
  delete incomplete.cases.黑色;
  expect(() => make("延时锦囊牌", [incomplete])).toThrow();
  // @ts-expect-error 每一种花色都必须有分支
  const invalid = () => lang.判定牌.按花色({ 红桃: [], 方片: [], 黑桃: [] });
  void invalid;
});

test("拼点技能在任一方手牌耗尽时同时撤销候选与提交权限", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: { a: { ...rules.characters.a, skills: [hunt.名称] } },
      mode: { ...rules.mode, initialHand: [1, 1] },
    },
    [hunt],
  );
  const { state } = await engine.start(["a", "a"], 12);
  const ready = await engine.dispatch(state, { kind: "draw", count: 0 });
  const find = (s: typeof ready.state) =>
    engine
      .legalActions(s, 0)
      .find((o) => o.action.kind === "skill" && o.action.skill === hunt.名称);
  const offer = find(ready.state);
  if (!offer) throw new Error("双方有手牌时应能拼点");
  for (const seat of [0, 1]) {
    const changed = structuredClone(ready.state);
    changed.discard.push(...fighterAt(changed.fighters, seat).hand.splice(0));
    expect(find(changed)).toBeUndefined();
    expect((await engine.dispatch(changed, offer.action)).ok).toBe(false);
  }
});

test.each([mirror, gift])("伤害响应 $名称", async (skill) => {
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: rules.characters.a,
        b: { ...rules.characters.a, skills: [skill.名称] },
      },
      deck: Array.from({ length: 14 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: {
        ...rules.mode,
        initialHand: [2, 3],
        initialize(game) {
          game.damage({
            source: skill === gift ? 0 : undefined,
            target: 1,
            amount: 2,
          });
        },
      },
    },
    [skill],
  );
  const start = await engine.start(["a", "b"], 12);
  const { state } = start;
  const actor = skill === gift ? 0 : 1;
  const option = state.decision?.options.find((o) => o.selection);
  expect(option?.selection?.count).toBe(skill === gift ? 1 : 3);
  if (!option?.selection) throw Error();
  expect(state.activations).toBeUndefined();
  for (const pass of [true, false]) {
    const action = {
      kind: "answer",
      option: pass ? "pass" : option.id,
      cards: pass
        ? []
        : fighterAt(state.fighters, actor)
            .hand.slice(0, option.selection.count)
            .map((c) => c.id),
    };
    const result = await engine.dispatch(state, action, actor);
    expect(result.ok).toBe(true);
    expect(
      await engine.dispatch(JSON.parse(JSON.stringify(state)), action, actor),
    ).toEqual(result);
    expect(
      result.state.activations?.filter((a) => a.skill === skill.名称) ?? [],
    ).toHaveLength(pass && skill === mirror ? 0 : 1);
    const outcomes =
      skill === gift ? { pass: 3, fail: 2 } : { pass: 2, fail: 4 };
    expect(fighterAt(result.state.fighters, 1).hp).toBe(
      pass ? outcomes.pass : outcomes.fail,
    );
  }
});
test("攻击牌伤害来源按回合计次", async () => {
  const skill = thirst;
  const engine = createEngine(
    {
      ...rules,
      cards: { ...rules.cards, attack: { attack: true } },
      characters: {
        a: { ...rules.characters.a, skills: [skill.名称] },
        b: rules.characters.a,
      },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          fighterAt(game.state.fighters, 0).hp = 2;
          for (let i = 0; i < 2; i++)
            game.damage({
              source: 0,
              target: 1,
              amount: 1,
              card: { ...sampleCard, kind: "attack" },
            });
        },
      },
    },
    [skill],
  );
  const start = await engine.start(["a", "b"], 12);
  expect(start.state.decision?.activationSkill).toBe(skill.名称);
  const action = { kind: "answer", option: "activate", cards: [] };
  const result = await engine.dispatch(start.state, action, 0);
  expect(result.ok).toBe(true);
  expect(fighterAt(result.state.fighters, 0).hp).toBe(3);
  expect(result.state.decision).toBeUndefined();
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(start.state)), action, 0),
  ).toEqual(result);
});

test("攻击指定目标后先完成摸弃，再响应获得牌，读档不重复摸牌", async () => {
  const listener = lang.定义技能({
    名称: "获得牌响应",
    类型: "普通技",
    描述: "获得牌后可摸牌",
    时机: "获得手牌后",
    发动: lang.可选({}),
    效果: () => lang.摸牌(1),
  });
  const engine = createEngine(
    {
      ...rules,
      cards: { ...rules.cards, 普通攻击: { attack: true } },
      characters: {
        a: { ...rules.characters.a, skills: [zhao.名称, listener.名称] },
        b: rules.characters.a,
      },
      deck: Array.from({ length: 8 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          const card = { ...takeCard(game), kind: "普通攻击" };
          game.state.discard.push(card);
          attack(game, { source: 0, target: 1, card, amount: 1 });
        },
      },
    },
    [zhao, listener],
  );
  const start = await engine.start(["a", "b"], 12);
  expect(start.state.decision?.activationSkill).toBe(zhao.名称);
  const { state } = await engine.dispatch(
    start.state,
    { kind: "answer", option: "activate", cards: [] },
    0,
  );
  expect(fighterAt(state.fighters, 0).hand).toHaveLength(1);
  const action = {
    kind: "answer",
    option: "confirm",
    cards: [requireAt(fighterAt(state.fighters, 0).hand, 0, "测试手牌").id],
  };
  const result = await engine.dispatch(state, action, 0);
  expect(result.ok).toBe(true);
  expect(
    await engine.dispatch(JSON.parse(JSON.stringify(state)), action, 0),
  ).toEqual(result);
  expect(fighterAt(result.state.fighters, 0).hand).toHaveLength(0);
  expect(result.state.decision?.activationSkill).toBe(listener.名称);
});

test.each([true, false])("仅绑定响应者放置的牌，空集不发动 %s", async (own) => {
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [bird.名称] },
        b: rules.characters.a,
      },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          const [first, second] = twoCards(game.take(2));
          game.placeInPile(1, "鸟", { ...first, placedBy: own ? 0 : 1 });
          game.placeInPile(1, "鸟", { ...second, placedBy: 1 });
          game.damage({ source: 1, target: 0, amount: 1 });
        },
      },
    },
    [bird],
  );
  const { state } = await engine.start(["a", "b"], 12);
  expect(fighterAt(state.fighters, 0).hp).toBe(own ? 4 : 3);
  expect(fighterAt(state.fighters, 1).piles.鸟?.map((c) => c.placedBy)).toEqual(
    own ? [1] : [1, 1],
  );
  expect(state.discard).toHaveLength(own ? 1 : 0);
});

test.each([true, false])(
  "全场伤害响应只在有来源时询问分支 %s",
  async (hasSource) => {
    const engine = createEngine(
      {
        ...rules,
        characters: {
          a: { ...rules.characters.a, skills: [chalk.名称] },
          b: rules.characters.a,
        },
        mode: {
          ...rules.mode,
          initialHand: [0, 0],
          initialize(game) {
            game.placeInPile(0, "华", takeCard(game));
            game.damage({
              source: hasSource ? 0 : undefined,
              target: 1,
              amount: 2,
            });
          },
        },
      },
      [chalk],
    );
    const { state } = await engine.start(["a", "b"], 12);
    const activated = await engine.dispatch(
      state,
      {
        kind: "answer",
        option: "activate",
        cards: [
          requireAt(fighterAt(state.fighters, 0).piles.华 ?? [], 0, "华").id,
        ],
      },
      0,
    );
    expect(activated.ok).toBe(true);
    if (!hasSource) {
      expect(activated.state.decision).toBeUndefined();
      expect(fighterAt(activated.state.fighters, 1).hp).toBe(1);
      return;
    }
    expect(activated.state.decision?.options).toHaveLength(2);
    for (const option of ["0", "1"]) {
      const action = { kind: "answer", option, cards: [] };
      const result = await engine.dispatch(activated.state, action, 0);
      expect(result.ok).toBe(true);
      expect(
        await engine.dispatch(
          JSON.parse(JSON.stringify(activated.state)),
          action,
          0,
        ),
      ).toEqual(result);
      expect(fighterAt(result.state.fighters, 1).hp).toBe(
        option === "0" ? 3 : 1,
      );
      expect(
        fighterAt(result.state.fighters, Number(option)).hand,
      ).toHaveLength(1);
    }
  },
);
test("连续判定", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [cloud.名称] },
        b: rules.characters.a,
        c: rules.characters.a,
      },
      deck: Array.from({ length: 24 }, (_, i) => ({
        ...sampleCard,
        id: i + 1,
        instanceId: String(i + 1),
      })),
      mode: { ...rules.mode, initialHand: [3, 2, 2] },
    },
    [cloud],
  );
  const start = await engine.start(["a", "b", "c"], 12);
  const play = await engine.dispatch(start.state, { kind: "draw", count: 0 });
  let state: import("@gec/engine").State = play.state;
  fighterAt(state.fighters, 0).ap = 2;
  state.deck.forEach((card, i) => {
    card.suit = i % 2 === 0 ? "club" : "heart";
  });
  async function submit(action: unknown, seat = 0) {
    const result = await engine.dispatch(state, action, seat);
    expect(result.ok).toBe(true);
    expect(
      await engine.dispatch(JSON.parse(JSON.stringify(state)), action, seat),
    ).toEqual(result);
    state = result.state;
  }
  await submit({
    kind: "skill",
    skill: cloud.名称,
    cards: fighterAt(state.fighters, 0)
      .hand.slice(0, 2)
      .map((c) => c.id),
    targets: [1, 2],
  });
  for (const seat of [1, 2]) {
    expect(state.decision?.seat).toBe(seat);
    await submit(
      {
        kind: "answer",
        option: "confirm",
        cards: [
          requireAt(fighterAt(state.fighters, seat).hand, 0, "测试手牌").id,
        ],
      },
      seat,
    );
  }
  expect(state.decision).toBeUndefined();
  expect(fighterAt(state.fighters, 0).ap).toBe(0);
  expect(state.fighters.slice(1).map((f) => [f.hp, f.hand.length])).toEqual([
    [3, 1],
    [3, 1],
  ]);
});

test("技能登记附着后先完成回复和摸牌，再结算附着", async () => {
  const engine = createEngine(
    {
      ...rules,
      characters: {
        a: { ...rules.characters.a, skills: [cocoon.名称] },
        b: rules.characters.a,
      },
      mode: {
        ...rules.mode,
        initialHand: [0, 0],
        initialize(game) {
          fighterAt(game.state.fighters, 0).hp = 2;
          queueSkillTriggers(
            game,
            { 种类: "进入阶段", 阶段: "结束阶段", 角色: characterId(game, 0) },
            [0],
          );
        },
      },
    },
    [cocoon],
  );
  const { state } = await engine.start(["a", "b"], 12);
  const result = await engine.dispatch(
    state,
    { kind: "answer", option: "activate", cards: [] },
    0,
  );
  expect(
    result.events
      .map((e) => e.message.kind)
      .filter((k) => ["healed", "drew", "skillDraw", "attached"].includes(k)),
  ).toEqual(["healed", "skillDraw", "attached"]);
});

test.each([1, 2])(
  "零 AP 伤害按命中时是否濒死安排奖励，受伤前 HP %i",
  async (hp) => {
    const engine = createEngine(
      {
        ...rules,
        cards: {
          [delayed.名称]: {
            ...rules.cards[delayed.名称],
            template: { ...rescueCard, 名称: delayed.名称 },
          },
        },
        characters: {
          a: { ...rules.characters.a, skills: [burst.名称] },
          b: rules.characters.a,
        },
        mode: { ...rules.mode, initialHand: [0, 1] },
      },
      [burst],
    );
    const start = await engine.start(["a", "b"], 12);
    const { state } = await engine.dispatch(start.state, {
      kind: "draw",
      count: 0,
    });
    fighterAt(state.fighters, 0).ap = 0;
    fighterAt(state.fighters, 1).hp = hp;
    const hit = await engine.dispatch(
      state,
      { kind: "skill", skill: burst.名称, cards: [] },
      0,
    );
    expect(hit.ok).toBe(true);
    if (hp === 2) {
      expect(hit.state.endPhaseEffects).toHaveLength(2);
      return;
    }
    expect(hit.state.decision?.title.kind).toBe("rescuePrompt");
    const action = {
      kind: "answer",
      option: String(
        requireAt(fighterAt(state.fighters, 1).hand, 0, "测试手牌").id,
      ),
      cards: [],
    };
    const saved = await engine.dispatch(hit.state, action, 1);
    expect(saved.ok).toBe(true);
    expect(fighterAt(saved.state.fighters, 1).hp).toBe(1);
    expect(saved.state.endPhaseEffects).toBeUndefined();
    expect(
      await engine.dispatch(JSON.parse(JSON.stringify(hit.state)), action, 1),
    ).toEqual(saved);
  },
);

const sword = equipment("黑剑");
const armor = equipment("雨帘剑");
const shield = skill("盾术");
const swapGear = skill("公英");
const spear = skill("枪术");

test.each([shield, spear, swapGear])(
  "多目标与备选费用按候选支付并结算 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const low of [false, true]) {
      const card = n === "盾术" ? armor : sword;
      const engine = createEngine(
        {
          ...rules,
          cards: { [card.名称]: { template: { ...card, 技能: [] } } },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
          },
          deck: Array.from({ length: 20 }, (_, i) => ({
            ...sampleCard,
            kind: card.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: { ...rules.mode, initialHand: [2, 2, 2] },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c"], 12);
      const play = await engine.dispatch(
        start.state,
        { kind: "draw", count: 0 },
        0,
      );
      if (!play.ok) throw new Error("无法进入出牌阶段");
      const state = play.state;
      fighterAt(state.fighters, 0).hp = 3;
      if (n === "公英")
        fighterAt(state.fighters, 0).piles.装备区 = fighterAt(
          state.fighters,
          0,
        ).hand.splice(0, low ? 0 : 1);
      const offers = engine
        .legalActions(state, 0)
        .filter((o) => o.action.kind === "skill" && o.action.skill === n);
      const offer = low ? offers.at(-1) : offers[0];
      if (!offer) throw new Error("缺少候选");
      const action = {
        ...offer.action,
        cards: offer.selection?.cards.slice(0, offer.selection.count) ?? [],
      };
      const result = await engine.dispatch(state, action, 0);
      expect(result.ok).toBe(true);
      expect(
        await engine.dispatch(JSON.parse(JSON.stringify(state)), action, 0),
      ).toEqual(result);
      const self = fighterAt(result.state.fighters, 0);
      if (n === "公英") {
        expect(self.hp).toBe(low ? 4 : 3);
        expect(self.piles.装备区 ?? []).toHaveLength(0);
      } else if (n === "枪术") {
        expect(self.ap).toBe(low ? 1 : 2);
        expect(result.state.fighters.filter((f) => f.hp < 4)).toHaveLength(
          low ? 3 : 2,
        );
      } else {
        expect(self.ap).toBe(low ? 0 : 3);
        expect(self.hand).toHaveLength(low ? 2 : 1);
      }
    }
  },
);

const thunderbird = skill("雷鸟");
const whip = skill("魔鞭");
const hunting = skill("狩猎");

test.each([hunting, whip, thunderbird])(
  "伤害响应核对来源、装备类型与放置者并可读档 $名称",
  async (skill) => {
    const n = skill.名称;
    const wing = card("雪隐之翼");
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          cards: {
            ...rules.cards,
            [sword.名称]: { template: { ...sword, 技能: [] } },
            [wing.名称]: { template: { ...wing, 技能: [] } },
          },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [3, 3],
            initialize(game) {
              fighterAt(game.state.fighters, 0).hp = 2;
              const self = characterId(game, 0),
                other = characterId(game, 1);
              game.placeInPile(1, "装备区", {
                ...takeCard(game),
                kind: wing.名称,
              });
              game.placeInPile(1, "装备区", {
                ...takeCard(game),
                kind: sword.名称,
              });
              game.placeInPile(1, "鸟", {
                ...takeCard(game),
                placedBy: ok ? 0 : 1,
              });
              queueSkillTriggers(
                game,
                {
                  种类: "伤害结算后",
                  角色: other,
                  来源: ok ? self : other,
                  点数: 1,
                  是攻击牌: ok,
                },
                [0],
              );
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      expect(!!start.state.decision).toBe(ok);
      if (!ok) continue;
      let state:
        | typeof start.state
        | Awaited<ReturnType<typeof engine.dispatch>>["state"] = start.state;
      for (let i = 0; state.decision && i < 4; i++) {
        const opt = state.decision.options[0];
        if (n === "狩猎" && opt.selection)
          expect(opt.selection.cards).toHaveLength(1);
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
        };
        const result = await engine.dispatch(
          state,
          action,
          state.decision.seat,
        );
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            state.decision.seat,
          ),
        ).toEqual(result);
        state = result.state;
      }
      expect(state.decision).toBeUndefined();
      if (n === "雷鸟") expect(fighterAt(state.fighters, 1).hp).toBe(3);
      else expect(fighterAt(state.fighters, 1).piles.装备区).toHaveLength(1);
    }
  },
);

const jadeCost = skill("天权");
const jadeGuard = skill("天玑");

test.each([jadeCost, jadeGuard])(
  "玉的数量、阶段角色 AP 与来源距离边界 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
            d: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [1, 1, 1, 1],
            initialize(game) {
              const source = ok ? 2 : 1;
              fighterAt(game.state.fighters, source).ap = ok ? 1 : 2;
              for (const c of game.take(2)) game.placeInPile(source, "玉", c);
              if (n === "天权")
                queueSkillTriggers(
                  game,
                  {
                    种类: "结束阶段",
                    阶段: "出牌阶段",
                    角色: characterId(game, source),
                  },
                  [0],
                );
              else game.damage({ source, target: 0, amount: 2 });
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c", "d"], 12);
      if (n === "天玑") {
        expect(fighterAt(start.state.fighters, 0).hp).toBe(ok ? 3 : 2);
        continue;
      }
      const offer = start.state.decision?.options[0];
      expect(!!offer).toBe(ok);
      if (!offer) continue;
      const action = { kind: "answer", option: offer.id, cards: [] };
      const result = await engine.dispatch(start.state, action, 0);
      expect(result.ok).toBe(true);
      expect(fighterAt(result.state.fighters, 2).hp).toBe(2);
      expect(fighterAt(result.state.fighters, 2).piles.玉 ?? []).toHaveLength(
        0,
      );
      expect(
        await engine.dispatch(
          JSON.parse(JSON.stringify(start.state)),
          action,
          0,
        ),
      ).toEqual(result);
    }
  },
);

const bull = skill("斗岳");
const boom = skill("轰轰");
const firework = skill("烟花");

test.each([boom, bull, firework])(
  "移牌响应按来源、同花色和技能历史结算 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [0, 0],
            initialize(game) {
              const seat = n === "轰轰" ? 1 : 0;
              if (n === "斗岳")
                game.state.activations = [
                  { skill: "鬼王", seat: 0, turn: 1, phase: "play", round: 1 },
                ];
              const pile = n === "轰轰" ? "蹦" : "牛";
              const 牌 = game.take(3).map((card, i) => {
                const suit = (
                  ["diamond", "heart", ok ? "heart" : "club"] as const
                )[i];
                if (!suit) throw new Error("缺少测试花色");
                return {
                  ...card,
                  placedBy: ok ? 0 : 1,
                  suit,
                };
              });
              if (n === "烟花")
                fighterAt(game.state.fighters, 0).hand.push(
                  ...牌,
                  ...game.take(1),
                );
              else for (const c of 牌) game.placeInPile(seat, pile, c);
              queueSkillTriggers(
                game,
                {
                  种类: "牌移动后",
                  角色: characterId(game, n === "烟花" && !ok ? 1 : seat),
                  区域: n === "烟花" ? "手牌区" : "角色牌上方",
                  名称: n === "烟花" ? undefined : pile,
                  牌: 牌.map((c) => c.instanceId ?? String(c.id)),
                },
                [0],
              );
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      if (n === "烟花") {
        const offer = start.state.decision?.options[0];
        expect(!!offer).toBe(ok);
        if (!offer) continue;
        const picked = await engine.dispatch(
          start.state,
          { kind: "answer", option: offer.id, cards: [] },
          0,
        );
        if (!picked.ok || !picked.state.decision) throw new Error("缺少选牌");
        const opt = picked.state.decision.options[0];
        expect(opt.selection?.cards).toHaveLength(3);
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(1, 2),
        };
        const result = await engine.dispatch(picked.state, action, 0);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(picked.state)),
            action,
            0,
          ),
        ).toEqual(result);
        expect(
          requireAt(fighterAt(result.state.fighters, 0).piles.烟 ?? [], 0, "烟")
            .id,
        ).toBe(opt.selection?.cards[1]);
      } else {
        const f = fighterAt(start.state.fighters, n === "轰轰" ? 1 : 0);
        const success =
          n === "轰轰" ? { hp: 1, cards: 0 } : { hp: 3, cards: 1 };
        expect(f.hp).toBe(ok ? success.hp : 4);
        expect(f.piles[n === "轰轰" ? "蹦" : "牛"] ?? []).toHaveLength(
          ok ? success.cards : 3,
        );
        if (ok && n === "斗岳") expect(f.apLimit).toBe(2);
      }
    }
  },
);

const bomb = skill("蹦蹦");
const oni = skill("鬼王");
const grudge = skill("记仇");

test.each([oni, grudge, bomb])(
  "混合技能分别结算效果和修正 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const config: Fixture = {
        ...rules,
        cards: {
          ...rules.cards,
          [sword.名称]: { template: { ...sword, 技能: [] } },
        },
        characters: {
          a: { ...rules.characters.a, skills: [n] },
          b: rules.characters.a,
        },
        deck: Array.from({ length: 18 }, (_, i) => ({
          ...sampleCard,
          kind: sword.名称,
          id: i + 1,
          instanceId: String(i + 1),
        })),
        mode: {
          ...rules.mode,
          initialHand: [3, 3],
          initialize(game) {
            if (n === "记仇")
              queueSkillTriggers(
                game,
                {
                  种类: "伤害结算后",
                  角色: characterId(game, 0),
                  来源: characterId(game, 1),
                  是攻击牌: false,
                  点数: ok ? 2 : 1,
                },
                [0],
              );
            if (n === "鬼王" && ok)
              for (const c of game.take(2)) game.placeInPile(0, "牛", c);
            if (n === "蹦蹦")
              game.placeInPile(1, "蹦", {
                ...takeCard(game),
                placedBy: ok ? 0 : 1,
              });
          },
        },
      };
      const engine = createEngine(config, [skill]);
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown, seat = 0) {
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        state = result.state;
      }
      if (n !== "记仇") {
        await submit({ kind: "draw", count: 0 });
        const offer = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "skill" && o.action.skill === n);
        if (!offer?.selection) throw new Error("缺少费用候选");
        await submit({
          ...offer.action,
          cards: offer.selection.cards.slice(0, 1),
        });
      }
      for (let i = 0; state.decision && i < 6; i++) {
        const opt =
          state.decision.options.find((o) => o.selection?.count === 2) ??
          state.decision.options[0];
        await submit(
          {
            kind: "answer",
            option: opt.id,
            cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
          },
          state.decision.seat,
        );
      }
      expect(state.decision).toBeUndefined();

      const game = new Resolution(
        state,
        registerSkills(fixtureRules(config).rules, [skill]),
      );
      if (n === "鬼王") {
        expect(state.freeCards?.[0]).toBe(ok ? 2 : 0);
        expect(state.extraRanges?.[0]).toBe(ok ? 2 : 0);
        expect(modifiedDamageElement(game, 0, 1)).toBe("geo");
      } else if (n === "蹦蹦") expect(game.range(1)).toBe(ok ? 3 : 2);
      else
        expect(fighterAt(state.fighters, 0).piles.仇).toHaveLength(ok ? 2 : 1);
    }
  },
);

const smoked = card("北地烟熏鸡");
const windMask = skill("靖妖");
const evilEye = skill("邪眼");
const karma = skill("业障");

test.each([windMask, evilEye, karma])(
  "限定技响应只在发动后生效 $名称",
  async (skill) => {
    const n = skill.名称;
    const basic = card("普通攻击");
    const { pointTemplates } = await import("@gec/data/templates/points");
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          points: { 磨损积分: pointTemplates.磨损积分 },
          cards: {
            ...rules.cards,
            [basic.名称]: { template: basic },
            [smoked.名称]: { template: smoked },
          },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            kind: basic.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [3, 3],
            initialize(game) {
              if (n === "业障") {
                if (ok)
                  game.state.activations = [
                    {
                      skill: "靖妖",
                      turn: 1,
                      seat: 0,
                      phase: "play",
                      round: 1,
                    },
                  ];
                queueSkillTriggers(
                  game,
                  {
                    种类: "失去积分",
                    名称: "磨损积分",
                    角色: characterId(game, 0),
                    数量: 2,
                  },
                  [0],
                );
              }
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown) {
        const result = await engine.dispatch(state, action, 0);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(JSON.parse(JSON.stringify(state)), action, 0),
        ).toEqual(result);
        state = result.state;
      }
      if (n === "业障") {
        expect(fighterAt(state.fighters, 0).hpLimit ?? 4).toBe(ok ? 2 : 4);
        continue;
      }
      if (n === "靖妖") await submit({ kind: "draw", count: 0 });
      if (state.decision?.activationSkill !== n)
        throw new Error("缺少限定技候选");
      await submit({
        kind: "answer",
        option: ok ? state.decision.options[0].id : "pass",
        cards: [],
      });
      if (n === "靖妖") {
        const act = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "play");
        if (!act) throw new Error("缺少攻击候选");
        await submit(act.action);
        expect(fighterAt(state.fighters, 0).points?.磨损积分).toBe(ok ? 1 : 0);
        expect(fighterAt(state.fighters, 1).aura).toBe(
          ok ? "ameno" : undefined,
        );
      } else {
        expect(fighterAt(state.fighters, 0).points?.磨损积分).toBe(ok ? 3 : 0);
        expect((state.restrictions ?? []).map((r) => r.操作)).toEqual(
          ok ? ["使用手牌", "打出手牌"] : [],
        );
      }
    }
  },
);

const counter = skill("反击");
const maple = skill("枫刃");
const plum = skill("血梅");
const detonate = skill("引爆");

test.each([plum, detonate, maple, counter])(
  "多时机响应与拼点逐步读档后维持牌数及伤害 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [3, 3],
            initialize(game) {
              const self = characterId(game, 0),
                other = characterId(game, 1);
              let pile = "烟";
              switch (n) {
                case "血梅":
                  pile = "梅";
                  break;
                case "枫刃":
                  pile = "枫";
                  break;
              }
              for (const card of game.take(2))
                game.placeInPile(1, pile, { ...card, placedBy: 0 });
              if (n === "血梅" || (n === "引爆" && ok))
                queueSkillTriggers(
                  game,
                  {
                    种类: "进入阶段",
                    阶段: n === "血梅" ? "开始阶段" : "结束阶段",
                    角色: other,
                  },
                  [0],
                );
              if (n === "枫刃") {
                const card = takeCard(game);
                attack(game, { source: 1, target: 0, card, amount: 1 });
              }
              if (n === "反击" || (n === "引爆" && !ok))
                queueSkillTriggers(
                  game,
                  {
                    种类: "使用手牌后",
                    角色: n === "反击" ? self : other,
                    卡牌:
                      fighterAt(game.state.fighters, 0).hand[0]?.instanceId ??
                      "1",
                    名称: "格挡",
                    响应来源: other,
                  },
                  [0],
                );
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      for (let i = 0; state.decision && i < 6; i++) {
        const { seat, options } = state.decision;
        const opt =
          (ok ? undefined : options.find((o) => o.id === "pass")) ?? options[0];
        const action = {
          kind: "answer",
          option: opt.id,
          cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
        };
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        state = result.state;
      }
      expect(state.decision).toBeUndefined();
      const [self, other] = duelFighters(state);
      if (n === "血梅") {
        expect(other.hp).toBe(ok ? 4 : 2);
        expect(other.hand).toHaveLength(ok ? 1 : 5);
      } else if (n === "引爆")
        expect([self.hp, other.hp]).toEqual(ok ? [3, 4] : [4, 3]);
      else if (n === "枫刃") {
        expect(self.hp).toBe(ok ? 2 : 3);
        expect(self.hand).toHaveLength(ok ? 4 : 3);
      } else
        expect([self.hand.length, other.hand.length]).toEqual(
          ok ? [2, 2] : [3, 3],
        );
    }
  },
);

const stargaze = skill("观星");
const undead = skill("僵尸");
const strategy = skill("智谋");

test.each([stargaze, strategy, undead])(
  "牌堆分配、放弃和重复点数的结果可恢复 $名称",
  async (skill) => {
    const n = skill.名称;
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            suit: i % 3 === 0 ? "heart" : "club",
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [0, 0],
            initialize(game) {
              game.state.deck.sort((a, b) => a.id - b.id);
              if (n === "僵尸") {
                fighterAt(game.state.fighters, 0).hp = 0;
                if (!ok) game.placeInPile(0, "尸", takeCard(game));
                queueSkillTriggers(
                  game,
                  {
                    种类: "进入状态",
                    角色: characterId(game, 0),
                    状态: "濒死状态",
                  },
                  [0],
                );
              }
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown, seat = 0) {
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        state = result.state;
      }

      if (n === "智谋")
        await submit({ kind: "skill", skill: n, count: 2, cards: [] });
      for (let i = 0; state.decision && i < 6; i++) {
        let index = 0;
        if (n === "观星" && !ok && i === 1) index = -1;
        else if (n === "智谋" && !ok && i === 0) index = 1;
        const opt = state.decision.options.at(index);
        if (!opt) throw new Error("缺少候选");
        await submit(
          {
            kind: "answer",
            option: opt.id,
            cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
          },
          state.decision.seat,
        );
      }
      expect(state.decision).toBeUndefined();
      if (n === "智谋") {
        expect(state.fighters.map((f) => f.hand.length)).toEqual(
          ok ? [1, 2] : [2, 1],
        );
        expect(state.phase).toBe("play");
      } else if (n === "观星")
        expect(requireAt(state.deck, 0, "测试牌堆").id).toBe(ok ? 3 : 1);
      else expect(fighterAt(state.fighters, 0).dead).toBe(!ok);
    }
  },
);

const dice = skill("络命");
const vortex = skill("旋流");
const whale = skill("游鲸");

test.each([whale, vortex, dice])(
  "多人打出、弃牌及逐次选项可恢复 $名称",
  async (skill) => {
    const n = skill.名称;
    const dodge = card("闪避");
    for (const ok of [true, false]) {
      const engine = createEngine(
        {
          ...rules,
          cards: { ...rules.cards, [dodge.名称]: { template: dodge } },
          characters: {
            a: { ...rules.characters.a, skills: [n] },
            b: rules.characters.a,
            c: rules.characters.a,
          },
          deck: Array.from({ length: 18 }, (_, i) => ({
            ...sampleCard,
            kind: n === "游鲸" && ok ? dodge.名称 : delayed.名称,
            id: i + 1,
            instanceId: String(i + 1),
          })),
          mode: {
            ...rules.mode,
            initialHand: [4, 5, 5],
            initialize(game) {
              if (n === "络命") {
                for (const c of game.take(2)) game.placeInPile(0, "骰", c);
                if (ok) fighterAt(game.state.fighters, 1).aura = "hydro";
              }
            },
          },
        },
        [skill],
      );
      const start = await engine.start(["a", "b", "c"], 12);
      let state: import("@gec/engine/types").State = start.state;
      async function submit(action: unknown, seat = 0) {
        const result = await engine.dispatch(state, action, seat);
        expect(result.ok).toBe(true);
        expect(
          await engine.dispatch(
            JSON.parse(JSON.stringify(state)),
            action,
            seat,
          ),
        ).toEqual(result);
        state = result.state;
      }

      if (n !== "络命") {
        await submit({ kind: "draw", count: 0 });
        const offer = engine
          .legalActions(state, 0)
          .find((o) => o.action.kind === "skill" && o.action.skill === n);
        if (!offer?.selection) throw new Error("缺少技能费用");
        await submit({
          ...offer.action,
          cards: offer.selection.cards.slice(0, offer.selection.count),
        });
      }
      for (let i = 0; state.decision && i < 12; i++) {
        const opt =
          (ok
            ? undefined
            : state.decision.options.find((o) => o.id === "pass")) ??
          state.decision.options[0];
        await submit(
          {
            kind: "answer",
            option: opt.id,
            cards: opt.selection?.cards.slice(0, opt.selection.count) ?? [],
          },
          state.decision.seat,
        );
      }
      expect(state.decision).toBeUndefined();
      const [self, b, c] = state.fighters;
      if (!self || !b || !c) throw new Error("需要三个座位");
      if (n === "旋流") {
        expect([self.hand.length, b.hp, c.hand.length, c.hp]).toEqual(
          ok ? [0, 2, 3, 4] : [3, 2, 5, 2],
        );
      } else if (n === "游鲸") {
        expect([self.hp, b.hp, c.hp, c.hand.length]).toEqual(
          ok ? [4, 4, 4, 4] : [3, 4, 3, 5],
        );
      } else expect(b.hp).toBe(ok ? 2 : 4);
    }
  },
);
