import { expect, test } from "vitest";
import * as z from "zod";
import * as lang from "../../../data/language";
import { createEngine } from "../../../src/engine";
import {
  cardTargets,
  defineEffect,
  type Rulebook,
} from "../../../src/engine/rules";
import type { State } from "../../../src/engine/types";

function registeredRules() {
  const charge = defineEffect(
    "charge",
    z.number(),
    (game, seat, amount, answer) => {
      if (answer?.option === "charge") game.state.fighters[seat].ap += amount;
    },
  );
  const rules = {
    cards: {
      pulse: {
        cost: 2,
        attack: true,
        use: {
          play: {
            canTarget: cardTargets.opponentInRange,
            resolve(game, seat, target) {
              game.damage({
                source: seat,
                target,
                amount: 1,
                element: "pulse",
              });
            },
          },
        },
      },
    },
    characters: {
      sender: {
        hp: 3,
        ap: 1,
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
    skills: {
      charge: {
        onStart(game, seat) {
          game.state.decision = {
            seat,
            title: { kind: "skill", skill: "charge" },
            options: [
              { id: "charge", label: { kind: "skill", skill: "charge" } },
            ],
            handler: charge.frame(seat, 1),
          };
        },
      },
    },
    statuses: {},
    points: {},
    rescueStatus: "濒死状态",
    effects: { charge },
    reaction: (previous, incoming) =>
      previous === "signal" && incoming === "pulse"
        ? { name: "resonance", bonus: { pulse: 1 } }
        : undefined,
    makeDeck: () => [{ id: 1, kind: "pulse", rank: 1, suit: "synthetic" }],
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
    option: "charge",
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
