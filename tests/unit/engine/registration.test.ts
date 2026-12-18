import { expect, test } from "vitest";
import * as lang from "../../../data/language";
import attack from "../../../data/templates/cards/基本牌/攻击牌/普通攻击";
import { createEngine } from "../../../src/engine";
import type { Rulebook } from "../../../src/engine/rules";
import type { State } from "../../../src/engine/types";

function registeredRules() {
  if (!attack.使用) throw new Error("缺少攻击");
  const charge = lang.定义技能({
    名称: "charge",
    类型: "锁定技",
    描述: "开始时可充能",
    时机: lang.自己的.进入开始阶段,
    发动: lang.自动,
    效果: () =>
      lang.顺序(
        lang.减少行动点(1),
        lang
          .令(lang.自己)
          .选择其一(
            lang.选项("充能", lang.回复行动点(1)),
            lang.选项("放弃", lang.无操作),
          ),
      ),
  });
  const rules = {
    cards: {
      pulse: {
        cost: 2,
        template: {
          ...attack,
          名称: "pulse",
          费用: 2,
          使用: {
            ...attack.使用,
            效果: [
              lang.对每名目标((目标) =>
                lang.造成伤害({ 目标, 点数: 1, 元素: "火" }),
              ),
            ],
          },
        },
      },
    },
    characters: {
      sender: {
        hp: 3,
        ap: 2,
        element: "pulse",
        skills: ["charge"],
      },
      receiver: {
        hp: 2,
        ap: 0,
        element: "signal",
        skills: [],
      },
    },
    skills: { charge: { program: charge } },
    statuses: {},
    points: {},
    rescueStatus: "濒死状态",

    reactions: {
      signal: { pyro: { name: "resonance", bonus: { pyro: 1 } } },
    },
    deck: [{ id: 1, kind: "pulse", rank: 1, suit: "synthetic" }],
    mode: {
      initialHand: [1, 0],
      defeat: ["defeat", "victory"],
      surrenderRound: 3,
    },
  } satisfies Rulebook;
  return rules;
}

test("未执行的选项也要在注册时检查积分引用", () => {
  const skill = lang.定义技能({
    名称: "奖励",
    类型: "普通技",
    描述: "",
    时机: lang.自己的.出牌阶段,
    发动: lang.可选({}),
    效果: () =>
      lang
        .令(lang.自己)
        .选择其一(
          lang.选项("摸牌", lang.摸牌(1)),
          lang.选项("积分", lang.获得积分("未定义积分", 1)),
        ),
  });
  expect(() => createEngine(registeredRules(), [skill])).toThrow(/未知积分/);
});

test("引擎可使用外部注册的角色、卡牌和可恢复效果完成对局", async () => {
  const engine = createEngine(registeredRules());
  const { state } = await engine.start(["sender", "receiver"], 12);
  const restored: State = JSON.parse(JSON.stringify(state));
  restored.fighters[1].aura = "signal";
  const charged = await engine.dispatch(restored, {
    kind: "answer",
    option: "0",
    cards: [],
  });
  expect(charged.ok).toBe(true);
  const ready = await engine.dispatch(charged.state, {
    kind: "draw",
    count: 0,
  });
  expect(ready.ok).toBe(true);
  const played = await engine.dispatch(ready.state, {
    kind: "play",
    card: 1,
    target: 1,
  });
  expect(played.ok).toBe(true);
  expect(played.events.map((event) => event.message)).toContainEqual({
    kind: "reacted",
    reaction: "resonance",
  });
  expect(played.state.result).toBe("victory");
});

test("单轮模型的每条可达路径都能结束，且终局不可离开", async () => {
  const rules = registeredRules();
  const engine = createEngine({
    ...rules,
    mode: { ...rules.mode, roundLimit: 1, surrenderRound: 1 },
  });
  const visiting = new Set<string>();
  const complete = new Set<string>();
  const outcomes = new Set<string>();
  async function explore(state: State): Promise<void> {
    const key = JSON.stringify(state);
    if (complete.has(key)) return;
    expect(visiting.has(key)).toBe(false);
    expect(complete.size + visiting.size).toBeLessThan(1000);
    visiting.add(key);
    const moves = [0, 1].flatMap((seat) =>
      engine.legalActions(state, seat).map((offer) => ({ seat, offer })),
    );
    if (state.result) {
      outcomes.add(state.result);
      expect(moves).toEqual([]);
      expect(state.stack).toEqual([]);
      expect(state.decision).toBeUndefined();
      expect((await engine.dispatch(state, { kind: "surrender" })).ok).toBe(
        false,
      );
    } else {
      expect(moves.some(({ offer }) => offer.action.kind !== "surrender")).toBe(
        true,
      );
      for (const { seat, offer } of moves) {
        expect(offer.selection?.count ?? 0).toBe(0);
        const next = await engine.dispatch(state, offer.action, seat);
        expect(next.ok).toBe(true);
        await explore(next.state);
      }
    }
    visiting.delete(key);
    complete.add(key);
  }
  await explore((await engine.start(["sender", "receiver"], 12)).state);
  expect(outcomes).toEqual(new Set(["victory", "defeat", "draw"]));
});

test("运行时规则表拒绝嵌套回调，牌堆和规则不共享可变引用", async () => {
  const rules = registeredRules();
  const invalid = { ...rules, mode: { ...rules.mode, initialize: () => {} } };
  expect(() => createEngine(invalid)).toThrow();
  const engine = createEngine(rules);
  rules.deck[0].id = 123;
  const first = await engine.start(["sender", "receiver"], 12);
  expect(first.state.fighters[0].hand[0].id).toBe(1);
  first.state.fighters[0].hand[0].id = 999;
  expect(
    (await engine.start(["sender", "receiver"], 12)).state.fighters[0].hand[0]
      .id,
  ).toBe(1);
});
