import { statuses } from "@gec/content/testing";
import { 定义手牌 } from "@gec/dsl";
import * as lang from "@gec/dsl/language";
import {
  characterId,
  convertedCard,
  placeInPile,
  queueDamage,
  queueSkillTriggers,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  bloom,
  createEngine,
  delayed,
  exchange,
  hunt,
  protect,
  rescueCard,
  rules,
  sampleCard,
  takeCard,
  twoCards,
} from "./fixture";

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
          for (const card of takeCards(game, 2))
            placeInPile(game, 0, "樱", card);
          queueDamage(game, { source: 0, target: 1, amount: 3 });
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
          const [first, second] = twoCards(takeCards(game, 2));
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
          placeInPile(game, 0, "樱", takeCard(game));
          queueDamage(game, { source: 0, target: 1, amount: 5 });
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
