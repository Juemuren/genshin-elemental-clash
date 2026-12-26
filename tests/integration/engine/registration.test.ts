import * as lang from "@gec/dsl/language";
import { createEngine } from "@gec/engine";
import type { Rulebook } from "@gec/engine/rules";
import type { State } from "@gec/engine/types";
import { fighterAt, requireAt } from "@gec/engine/types";
import { expect, test } from "vitest";
import { card } from "../../fixtures/templates";

const attack = card("普通攻击");

function registeredRules() {
  if (!("使用" in attack) || !attack.使用) throw new Error("缺少攻击");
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

test("固定种子开局和恢复时查询双方行动不改变局面", async () => {
  const rules = registeredRules();
  rules.deck = Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    kind: "pulse",
    rank: 1,
    suit: "synthetic",
  }));
  const engine = createEngine(rules);
  const open = () => engine.start(["sender", "receiver"], 12);
  const start = await open();
  expect(await open()).toEqual(start);
  expect(start.state.decision?.seat).toBe(0);
  const snapshot = structuredClone(start.state);
  const restored: State = JSON.parse(JSON.stringify(snapshot));
  for (const seat of [0, 1]) {
    expect(engine.actionsAt(restored, seat)).toEqual(
      engine.actionsAt(start.state, seat),
    );
  }
  expect(start.state).toEqual(snapshot);
  const invalid = await engine.dispatch(
    restored,
    { kind: "answer", option: "unknown", cards: [] },
    0,
  );
  expect(invalid.ok).toBe(false);
  expect(invalid.state).toEqual(snapshot);
  const answer = { kind: "answer", option: "0", cards: [] };
  const direct = await engine.dispatch(start.state, answer);
  expect(direct.ok).toBe(true);
  expect(await engine.dispatch(restored, answer)).toEqual(direct);
  expect(direct.state.phase).toBe("draw");
});

test("引擎可使用外部注册的角色、卡牌和可恢复效果完成对局", async () => {
  const engine = createEngine(registeredRules());
  const { state } = await engine.start(["sender", "receiver"], 12);
  const restored: State = JSON.parse(JSON.stringify(state));
  fighterAt(restored.fighters, 1).aura = "signal";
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
    character: expect.objectContaining({ id: expect.any(String) }),
    reaction: "resonance",
  });
  expect(played.state.result).toBe("victory");
});

test.each([1, 2, 3])(
  "%i 张牌的单轮模型的每条可达路径都能结束，且终局不可离开",
  async (size) => {
    const rules = registeredRules();
    const deck = Array.from({ length: size }, (_, i) => ({
      ...requireAt(rules.deck, 0, "注册牌堆"),
      id: i + 1,
    }));
    const engine = createEngine({
      ...rules,
      deck,
      mode: { ...rules.mode, roundLimit: 1, surrenderRound: 1 },
    });
    const visiting = new Set<string>();
    const complete = new Set<string>();
    const outcomes = new Set<string>();
    let edges = 0,
      depth = 0,
      waits = 0;
    const branches = new Set<string>();
    const path: string[] = [];
    async function explore(state: State): Promise<void> {
      const key = JSON.stringify(state);
      if (complete.has(key)) return;
      expect(visiting.has(key)).toBe(false);
      expect(complete.size + visiting.size).toBeLessThan(1000);
      visiting.add(key);
      depth = Math.max(depth, path.length);
      expect(path.length).toBeLessThanOrEqual(16);
      const cards = [
        ...state.deck,
        ...state.discard,
        ...state.fighters.flatMap((f) => [
          ...f.hand,
          ...Object.values(f.piles).flat(),
        ]),
      ];
      expect(cards.map((c) => c.id).sort()).toEqual(deck.map((c) => c.id));
      if (state.decision) {
        waits++;
        const invalid = await engine.dispatch(
          state,
          { kind: "answer", option: "invalid", cards: [] },
          state.decision.seat,
        );
        expect(invalid.ok).toBe(false);
        expect(invalid.events).toEqual([]);
        expect(invalid.state).toBe(state);
      }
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
        expect(
          moves.some(({ offer }) => offer.action.kind !== "surrender"),
        ).toBe(true);
        for (const { seat, offer } of moves) {
          expect(offer.selection?.count ?? 0).toBe(0);
          edges++;
          branches.add(offer.action.kind);
          path.push(JSON.stringify([seat, offer.action]));
          const next = await engine.dispatch(state, offer.action, seat);
          expect(next.ok).toBe(true);
          const restored: State = JSON.parse(key);
          const replayed = await engine.dispatch(restored, offer.action, seat);
          expect(replayed).toEqual(next);
          expect(JSON.stringify(state)).toBe(key);
          expect(JSON.stringify(restored)).toBe(key);
          await explore(next.state);
          path.pop();
        }
      }
      visiting.delete(key);
      complete.add(key);
    }
    try {
      await explore((await engine.start(["sender", "receiver"], 12)).state);
    } catch (cause) {
      throw new Error(`seed=12, size=${size}, path=${path.join(" -> ")}`, {
        cause,
      });
    }
    expect({ states: complete.size, edges, depth, waits }).toEqual({
      states: [42, 60, 69][size - 1],
      edges: [41, 59, 68][size - 1],
      depth: 6,
      waits: 1,
    });
    expect(branches).toEqual(
      new Set(["surrender", "answer", "draw", "end", "play"]),
    );
    // 只有摸牌时耗尽牌堆才会平局，三张牌足够完成这一轮。
    expect(outcomes).toEqual(
      new Set(size < 3 ? ["victory", "defeat", "draw"] : ["victory", "defeat"]),
    );
  },
);

test("运行时规则表拒绝嵌套回调，牌堆和规则不共享可变引用", async () => {
  const rules = registeredRules();
  const invalid = { ...rules, mode: { ...rules.mode, initialize: () => {} } };
  expect(() => createEngine(invalid)).toThrow();
  const engine = createEngine(rules);
  requireAt(rules.deck, 0, "注册牌堆").id = 123;
  const first = await engine.start(["sender", "receiver"], 12);
  expect(
    requireAt(fighterAt(first.state.fighters, 0).hand, 0, "起手牌").id,
  ).toBe(1);
  requireAt(fighterAt(first.state.fighters, 0).hand, 0, "起手牌").id = 999;
  expect(
    requireAt(
      fighterAt(
        (await engine.start(["sender", "receiver"], 12)).state.fighters,
        0,
      ).hand,
      0,
      "起手牌",
    ).id,
  ).toBe(1);
});

test("持续技能的转化牌在注册时必须存在", () => {
  const template = {
    名称: "转化",
    类型: "锁定技" as const,
    描述: "",
    当作手牌: [{ 方式: "使用" as const, 当作: "缺失", 数量: 1 }],
  };
  expect(() => createEngine(registeredRules(), [template])).toThrow(
    /未知的转化牌/,
  );
});

test("注册检查伤害来源两侧分支的具名引用并报告指令路径", () => {
  const skill = lang.定义技能({
    名称: "来源测试",
    类型: "锁定技",
    描述: "",
    时机: "任意角色受到伤害前",
    发动: lang.自动,
    效果: (_, { 若有来源 }) =>
      若有来源(() => lang.无操作, lang.获得积分("未定义积分", 1)),
  });
  expect(() => createEngine(registeredRules(), [skill])).toThrow(
    /来源测试.*效果.otherwise.*未定义积分/,
  );
});
