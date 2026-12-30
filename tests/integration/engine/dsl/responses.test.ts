import * as lang from "@gec/dsl/language";
import {
  attack,
  characterId,
  placeInPile,
  queueDamage,
  queueSkillTriggers,
  takeCards,
} from "@gec/engine/testing";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import {
  bird,
  burst,
  chalk,
  cloud,
  cocoon,
  createEngine,
  delayed,
  gift,
  mirror,
  rescueCard,
  rules,
  sampleCard,
  takeCard,
  thirst,
  twoCards,
  zhao,
} from "./fixture";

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
          queueDamage(game, {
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
            queueDamage(game, {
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
          const [first, second] = twoCards(takeCards(game, 2));
          placeInPile(game, 1, "鸟", { ...first, placedBy: own ? 0 : 1 });
          placeInPile(game, 1, "鸟", { ...second, placedBy: 1 });
          queueDamage(game, { source: 1, target: 0, amount: 1 });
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
            placeInPile(game, 0, "华", takeCard(game));
            queueDamage(game, {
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
