import { describe, expect, test } from "vitest";
import {
  type Action,
  dispatch,
  dispatchAsync,
  legalActions,
  playerView,
  type State,
  startTraining,
  startTrainingAsync,
} from "../../../src/application/training";
import { playing, send } from "../../fixtures/training";

const playableCards = new Set(["普通攻击", "元素攻击", "北地烟熏鸡"]);

const trainingPolicy = {
  draw(state) {
    const player = state.fighters[0];
    const attacks = player.hand.filter(
      (card) => card.kind === "普通攻击" || card.kind === "元素攻击",
    ).length;
    return {
      kind: "draw",
      count: Math.max(0, player.ap - Math.min(attacks, 2)),
    };
  },
  play(state) {
    const hand = state.fighters[0].hand;
    const playableIds = new Set(
      hand
        .filter((card) => playableCards.has(card.kind))
        .map((card) => card.id),
    );
    const available = legalActions(state).find(
      ({ action }) => action.kind === "play" && playableIds.has(action.card),
    );
    return available?.action ?? { kind: "end" };
  },
  discard(state) {
    const selection = legalActions(state).find(
      ({ action }) => action.kind === "discard",
    )?.selection;
    if (!selection) throw new Error("缺少弃牌决策");
    const priority = state.fighters[0].hand
      .slice()
      .sort(
        (left, right) =>
          Number(playableCards.has(left.kind)) -
          Number(playableCards.has(right.kind)),
      );
    return {
      kind: "discard",
      cards: priority.slice(0, selection.count).map((card) => card.id),
    };
  },
} satisfies Record<string, (state: State) => Action>;

function trainingAction(state: State): Action {
  if (state.decision) return { kind: "answer", option: "pass", cards: [] };
  const { phase } = state;
  if (phase === "draw" || phase === "play" || phase === "discard") {
    return trainingPolicy[phase](state);
  }
  throw new Error(`Unexpected phase: ${phase}`);
}

describe("训练模式", () => {
  test.each(["迪卢克", "琴", "莫娜", "刻晴", "七七"])(
    "%s 从开局打到木桩阵亡",
    async (hero) => {
      let { state } = await startTrainingAsync(hero, 417);
      expect(state.fighters[0].hand).toHaveLength(4);
      expect(state.fighters[1].hand).toHaveLength(0);
      for (let step = 0; step < 2500 && !state.result; step++) {
        const result = await dispatchAsync(state, trainingAction(state));
        expect(result.ok).toBe(true);
        state = result.state;
      }
      expect(state.result).toBe("victory");
      expect(state.fighters[1].dead).toBe(true);
      expect(legalActions(state)).toEqual([]);
    },
  );

  test("同一随机种子复现牌堆和事件，视图隐藏牌堆与对手手牌", () => {
    const start = startTraining("莫娜", 100);
    expect(start).toEqual(startTraining("莫娜", 100));
    const view = playerView(start.state);
    expect(view).not.toHaveProperty("deck");
    expect(view.dummy.hand).toBeUndefined();
  });

  const invalidActions = [
    {
      name: "打出不存在的牌",
      action: { kind: "play", card: 0, target: 1 },
      seat: 0,
    },
    { name: "替木桩操作", action: { kind: "end" }, seat: 1 },
    { name: "首轮投降", action: { kind: "surrender" }, seat: 0 },
  ] as const;

  test.each(invalidActions)("$name 被拒绝且无副作用", ({ action, seat }) => {
    const state = playing();
    const original = structuredClone(state);
    expect(dispatch(state, action, seat)).toMatchObject({
      ok: false,
      error: { kind: "illegalAction" },
      events: [],
    });
    expect(state).toEqual(original);
  });

  test("木桩自动过回合", () => {
    const state = playing();
    const next = send(state, { kind: "end" });
    expect(next).toMatchObject({ round: 2, turn: 0, phase: "draw" });
  });

  test("达到第三轮可投降", () => {
    let state = playing();
    state = send(state, { kind: "end" });
    state = send(state, { kind: "draw", count: 0 });
    state = send(state, { kind: "end" });
    expect(send(state, { kind: "surrender" }).result).toBe("defeat");
  });
});
